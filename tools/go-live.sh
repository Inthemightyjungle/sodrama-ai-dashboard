#!/usr/bin/env bash
# Puts Travel Scanner online, in a Firebase project of its own. Run it in Google's Cloud Shell, signed in as the owner:
#   git clone -q --depth 1 -b travel-scan https://github.com/Inthemightyjungle/sodrama-ai-dashboard ts && bash ts/tools/go-live.sh
# Safe to run again: it carries on where it stopped. It asks for no password and stores no key.
# To give the owner's place to another address than the one signed in here: OWNER=name@company.com bash ts/tools/go-live.sh
set -uo pipefail
cd "$(dirname "$0")/.."
REPO=Inthemightyjungle/sodrama-ai-dashboard; BRANCH=travel-scan; REGION=asia-southeast1; TMP=$(mktemp -d); LEFT=""
step() { printf '\n== %s\n' "$*"; }
stop() { printf '\nSTOPPED. %s\n' "$*"; exit 1; }
later() { LEFT="$LEFT
- $*"; printf 'Not done: %s\n' "$*"; }
try() { local i; for i in 1 2 3 4 5; do "$@" && return 0; sleep $((i * 4)); done; return 1; } # a new project needs a moment before it listens
api() { curl -sS -X "$1" -H "Authorization: Bearer $(gcloud auth print-access-token)" -H "x-goog-user-project: $ID" -H 'Content-Type: application/json' "$2" ${3:+-d "$3"}; }
ask() { api GET "$1" | jq -r "$2 // empty" 2>/dev/null; }
has() { local i; for i in $(seq 1 20); do [ -n "$(ask "$1" "$2")" ] && return 0; sleep 3; done; return 1; } # wait until Google shows it
fb() { $FB "$@" --config live.json --project "$ID" --non-interactive; }

HERE=$(gcloud config get-value account 2>/dev/null); [ -n "$HERE" ] || stop "Nobody is signed in. Press Authorize when Cloud Shell asks, then run this again."
OWNER=$(printf '%s' "${OWNER:-$HERE}" | tr 'A-Z' 'a-z'); echo "Signed in. The owner will be: $OWNER"

step "1 of 8. The project"
ID=${PROJECT:-$(gcloud projects list --filter='labels.app=travel-scanner AND lifecycleState=ACTIVE' --format='value(projectId)' 2>/dev/null | head -1)}
if [ -z "$ID" ]; then
  ID="travel-scanner-$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n' | cut -c1-5)"
  gcloud projects create "$ID" --name='Travel Scanner' --labels=app=travel-scanner || stop "Google did not make the project. The lines above say why."
fi
gcloud config set project "$ID" >/dev/null 2>&1; export GOOGLE_CLOUD_PROJECT="$ID"; NUM=$(gcloud projects describe "$ID" --format='value(projectNumber)'); [ -n "$NUM" ] || stop "The project does not answer."
echo "$ID"

step "2 of 8. Firebase"
try gcloud services enable firebase.googleapis.com firestore.googleapis.com firebaserules.googleapis.com firebasehosting.googleapis.com identitytoolkit.googleapis.com iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com cloudresourcemanager.googleapis.com || stop "The services did not switch on."
FIRE="https://firebase.googleapis.com/v1beta1/projects/$ID"
if [ -z "$(ask "$FIRE" .projectId)" ]; then api POST "$FIRE:addFirebase" '{}' | jq -r '.error.message // empty'; has "$FIRE" .projectId || stop "Firebase was not added. Open https://console.firebase.google.com, choose Add project, pick $ID, then run this again."; fi
if [ -z "$(ask "$FIRE/webApps" '.apps[0].appId')" ]; then api POST "$FIRE/webApps" '{"displayName":"Travel Scanner"}' | jq -r '.error.message // empty'; has "$FIRE/webApps" '.apps[0].appId' || stop "The web app was not made."; fi
api GET "$FIRE/webApps/$(ask "$FIRE/webApps" '.apps[0].appId')/config" > "$TMP/conf.json"; jq -e .apiKey "$TMP/conf.json" >/dev/null || stop "The app's settings did not come."
jq --arg s "$ID" '.hosting.site = $s' firebase.json > live.json
FB="npx -y firebase-tools@15"; $FB projects:list >/dev/null 2>&1 || FB=firebase; $FB projects:list >/dev/null 2>&1 || stop "The Firebase tool is not signed in. Type: firebase login --no-localhost, follow it, then run this again."
echo "ready"

step "3 of 8. The database, in Singapore"
gcloud firestore databases describe --database='(default)' --format='value(locationId)' 2>/dev/null || try gcloud firestore databases create --database='(default)' --location="$REGION" --type=firestore-native --delete-protection --quiet \
  || stop "The database was not made. In the Firebase console open Firestore, choose Create database, $REGION, production mode, then run this again."

step "4 of 8. Signing in with email"
try fb deploy --only auth || true
if [ "$(api GET "https://identitytoolkit.googleapis.com/admin/v2/projects/$ID/config" | jq -r '.signIn.email.enabled // false')" = true ]; then
  echo "on"
  api PATCH "https://identitytoolkit.googleapis.com/admin/v2/projects/$ID/config?updateMask=notification.sendEmail.verifyEmailTemplate.senderDisplayName,notification.sendEmail.verifyEmailTemplate.subject,notification.sendEmail.resetPasswordTemplate.senderDisplayName,notification.sendEmail.resetPasswordTemplate.subject" \
    '{"notification":{"sendEmail":{"verifyEmailTemplate":{"senderDisplayName":"Travel Scanner","subject":"Confirm your email for Travel Scanner"},"resetPasswordTemplate":{"senderDisplayName":"Travel Scanner","subject":"Choose a new password for Travel Scanner"}}}}' | jq -r '.error.message // "emails say Travel Scanner"'
  api PATCH "https://identitytoolkit.googleapis.com/admin/v2/projects/$ID/config?updateMask=passwordPolicyConfig" '{"passwordPolicyConfig":{"passwordPolicyEnforcementState":"ENFORCE","passwordPolicyVersions":[{"customStrengthOptions":{"minPasswordLength":8}}]}}' | jq -r '.error.message // "passwords need 8 characters"'
else later "Switch on email sign-in: Firebase console, Authentication, Get started, Email/Password, Enable, Save."; fi

step "5 of 8. The website and the database rules"
node tools/site.js "$TMP/conf.json" || stop "The website's folder was not made."
HOST="https://firebasehosting.googleapis.com/v1beta1/projects/$ID/sites"; [ -n "$(ask "$HOST/$ID" .name)" ] || api POST "$HOST?siteId=$ID" '{}' | jq -r '.error.message // empty'
try fb deploy --only hosting,firestore:rules || stop "It did not go online."
curl -fsS "https://$ID.web.app/js/where.js" | grep -q "\"$ID\"" && echo "online" || later "Check https://$ID.web.app"

step "6 of 8. The owner's place on the people list"
WHO="https://firestore.googleapis.com/v1/projects/$ID/databases/(default)/documents/people/$(jq -rn --arg e "$OWNER" '$e|@uri')"
if api GET "$WHO" | jq -e .fields >/dev/null 2>&1; then echo "there already"; else
  api PATCH "$WHO" "$(jq -nc --arg e "$OWNER" --arg t "$(date -u +%Y-%m-%dT%H:%M:%SZ)" '{fields:{email:{stringValue:$e},role:{stringValue:"hr"},team:{stringValue:""},owner:{booleanValue:true},added:{timestampValue:$t},addedBy:{stringValue:$e}}}')" | jq -e .fields >/dev/null && echo "added" || later "Add the owner to the people list."
fi

step "7 of 8. Publishing from GitHub, without a key"
SA="publisher@$ID.iam.gserviceaccount.com"; POOL="projects/$NUM/locations/global/workloadIdentityPools/github"
gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 || gcloud iam service-accounts create publisher --display-name='Publishes Travel Scanner from GitHub' --quiet
gcloud iam roles describe travelScannerPublisher --project="$ID" >/dev/null 2>&1 || gcloud iam roles create travelScannerPublisher --project="$ID" --title='Travel Scanner publisher' --permissions=datastore.databases.get,datastore.databases.getMetadata,serviceusage.services.get,serviceusage.services.use --quiet >/dev/null
sleep 5; for r in roles/firebasehosting.admin roles/firebaserules.admin "projects/$ID/roles/travelScannerPublisher"; do try gcloud projects add-iam-policy-binding "$ID" --member="serviceAccount:$SA" --role="$r" --condition=None --quiet >/dev/null || later "Role $r"; done
gcloud iam workload-identity-pools describe github --location=global >/dev/null 2>&1 || gcloud iam workload-identity-pools create github --location=global --display-name='GitHub' --quiet
gcloud iam workload-identity-pools providers describe travel-scanner --location=global --workload-identity-pool=github >/dev/null 2>&1 || try gcloud iam workload-identity-pools providers create-oidc travel-scanner --location=global --workload-identity-pool=github \
  --issuer-uri=https://token.actions.githubusercontent.com --attribute-mapping='google.subject=assertion.sub,attribute.repository=assertion.repository' --attribute-condition="assertion.repository=='$REPO' && assertion.ref=='refs/heads/$BRANCH'" --quiet
if try gcloud iam service-accounts add-iam-policy-binding "$SA" --role=roles/iam.workloadIdentityUser --member="principalSet://iam.googleapis.com/$POOL/attribute.repository/$REPO" --quiet >/dev/null; then echo "ready"; else later "Publishing from GitHub. Until then, run this again after a change."; fi

step "8 of 8. Done"
echo "The app:    https://$ID.web.app"
echo "cloud.json: $(jq -nc --arg p "$ID" --arg v "$POOL/providers/travel-scanner" --arg a "$SA" '{project:$p,provider:$v,account:$a}')"
[ -z "$LEFT" ] || printf 'Still to do:%s\n' "$LEFT"
