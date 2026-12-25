#!/usr/bin/env bash
# Puts Travel Scanner online, in a Firebase project of its own. Run it in Google's Cloud Shell, signed in as the owner of the project:
#   rm -rf ts && git clone -q --depth 1 -b travel-scan https://github.com/Inthemightyjungle/sodrama-ai-dashboard ts && bash ts/tools/go-live.sh
# Safe to run again: it carries on where it stopped, and brings a newer version online. It asks for no password and stores no email address.
#   NEWKEY=1 bash ts/tools/go-live.sh    HR has lost its key: this makes a new start link
#   GITHUB=1 bash ts/tools/go-live.sh    also lets the travel-scan branch on GitHub publish by itself, once cloud.json is added there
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
make() { # ask Google to make something, and again when it is not ready yet, until it shows up: make <where to look> <what to find> <where to ask> <with>
  local i m; for i in $(seq 1 12); do [ -n "$(ask "$1" "$2")" ] && return 0; m=$(api POST "$3" "$4" | jq -r '.error.message // empty' 2>/dev/null); [ -z "$m" ] || echo "Google says: $m"; sleep 10; done; [ -n "$(ask "$1" "$2")" ]
}
fb() { $FB "$@" --config live.json --project "$ID" --non-interactive; }

[ -n "$(gcloud config get-value account 2>/dev/null)" ] || stop "Nobody is signed in. Press Authorize when Cloud Shell asks, then run this again."

step "1 of 6. The project"
ID=${PROJECT:-$(gcloud projects list --filter='labels.app=travel-scanner AND lifecycleState=ACTIVE' --format='value(projectId)' 2>/dev/null | head -1)}
if [ -z "$ID" ]; then
  ID="travel-scanner-$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n' | cut -c1-5)"
  gcloud projects create "$ID" --name='Travel Scanner' --labels=app=travel-scanner || stop "Google did not make the project. The lines above say why."
fi
gcloud config set project "$ID" >/dev/null 2>&1; export GOOGLE_CLOUD_PROJECT="$ID"; NUM=$(gcloud projects describe "$ID" --format='value(projectNumber)'); [ -n "$NUM" ] || stop "The project does not answer."
echo "$ID"

step "2 of 6. Firebase"
try gcloud services enable firebase.googleapis.com firestore.googleapis.com firebaserules.googleapis.com firebasehosting.googleapis.com identitytoolkit.googleapis.com cloudresourcemanager.googleapis.com || stop "The services did not switch on."
FB="npx -y firebase-tools@15"; $FB projects:list >/dev/null 2>&1 || FB=firebase; $FB projects:list >/dev/null 2>&1 || stop "The Firebase tool is not signed in. Type: firebase login --no-localhost, follow it, then run this again."
FIRE="https://firebase.googleapis.com/v1beta1/projects/$ID"
make "$FIRE" .projectId "$FIRE:addFirebase" '{}' || $FB projects:addfirebase "$ID" || stop "Firebase was not added. Open https://console.firebase.google.com, choose Add project, pick $ID, then run this again."
make "$FIRE/webApps" '.apps[0].appId' "$FIRE/webApps" '{"displayName":"Travel Scanner"}' || stop "The web app was not made."
api GET "$FIRE/webApps/$(ask "$FIRE/webApps" '.apps[0].appId')/config" > "$TMP/conf.json"; jq -e .apiKey "$TMP/conf.json" >/dev/null || stop "The app's settings did not come."
jq --arg s "$ID" '.hosting.site = $s' firebase.json > live.json; echo "ready"

step "3 of 6. The database, in Singapore"
gcloud firestore databases describe --database='(default)' --format='value(locationId)' 2>/dev/null || try gcloud firestore databases create --database='(default)' --location="$REGION" --type=firestore-native --delete-protection --quiet \
  || stop "The database was not made. In the Firebase console open Firestore, choose Create database, $REGION, production mode, then run this again."

step "4 of 6. A random number for each device, so nobody has to sign in"
try fb deploy --only auth || true
if [ "$(ask "https://identitytoolkit.googleapis.com/admin/v2/projects/$ID/config" .signIn.anonymous.enabled)" = true ]; then echo "on"
else later "Firebase console, Authentication, Get started, Anonymous, Enable, Save. Until then nobody can open the app."; fi

step "5 of 6. The website and the database rules"
node tools/site.js "$TMP/conf.json" || stop "The website's folder was not made."
HOST="https://firebasehosting.googleapis.com/v1beta1/projects/$ID/sites"; make "$HOST/$ID" .name "$HOST?siteId=$ID" '{}' || true
try fb deploy --only hosting,firestore:rules || stop "It did not go online."
curl -fsS "https://$ID.web.app/js/where.js" | grep -q "\"$ID\"" && echo "online" || later "Check https://$ID.web.app"

step "6 of 6. The link that makes the HR key"
DOCS="https://firestore.googleapis.com/v1/projects/$ID/databases/(default)/documents"; CODE=""
doors() { api POST "$DOCS:runQuery" '{"structuredQuery":{"from":[{"collectionId":"doors"}],"where":{"fieldFilter":{"field":{"fieldPath":"kind"},"op":"EQUAL","value":{"stringValue":"'"$1"'"}}},"limit":1}}' | jq -er 'if type == "array" then [.[] | .document.name // empty | split("/") | last] | first // "none" else empty end'; }
# app/keys holds the number of the HR key that counts. It is only made when it is not there yet
if ! make "$DOCS/app/keys" .fields.hr.integerValue "$DOCS/app?documentId=keys" '{"fields":{"at":{"mapValue":{}},"hr":{"integerValue":"0"}}}'; then HAVE=""; else HAVE=$(doors hr); fi
if [ -z "$HAVE" ]; then later "The start link: the database did not answer. Run this again."
elif [ "$HAVE" != none ] && [ -z "${NEWKEY:-}" ]; then echo "HR has its key already. If it is lost, run: NEWKEY=1 bash ts/tools/go-live.sh"
else
  CODE=$(doors start) # a start link that nobody has used yet
  if [ "$CODE" = none ] || [ -z "$CODE" ]; then
    CODE=$(node -e 'globalThis.crypto = globalThis.crypto || require("crypto").webcrypto; process.stdout.write(require("./js/keys.js").make("start"))')
    api PATCH "$DOCS/doors/$CODE" "$(jq -nc --arg t "$(date -u +%Y-%m-%dT%H:%M:%SZ)" '{fields:{kind:{stringValue:"start"},team:{stringValue:""},at:{timestampValue:$t}}}')" | jq -e .fields >/dev/null && echo "made" || { CODE=""; later "The start link. Run this again."; }
  fi
fi

if [ -n "${GITHUB:-}" ]; then
  step "Publishing from GitHub, without a key"
  try gcloud services enable iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com
  SA="publisher@$ID.iam.gserviceaccount.com"; POOL="projects/$NUM/locations/global/workloadIdentityPools/github"
  gcloud iam service-accounts describe "$SA" >/dev/null 2>&1 || gcloud iam service-accounts create publisher --display-name='Publishes Travel Scanner from GitHub' --quiet
  gcloud iam roles describe travelScannerPublisher --project="$ID" >/dev/null 2>&1 || gcloud iam roles create travelScannerPublisher --project="$ID" --title='Travel Scanner publisher' --permissions=datastore.databases.get,datastore.databases.getMetadata,serviceusage.services.get,serviceusage.services.use --quiet >/dev/null
  sleep 5; for r in roles/firebasehosting.admin roles/firebaserules.admin "projects/$ID/roles/travelScannerPublisher"; do try gcloud projects add-iam-policy-binding "$ID" --member="serviceAccount:$SA" --role="$r" --condition=None --quiet >/dev/null || later "Role $r"; done
  gcloud iam workload-identity-pools describe github --location=global >/dev/null 2>&1 || gcloud iam workload-identity-pools create github --location=global --display-name='GitHub' --quiet
  gcloud iam workload-identity-pools providers describe travel-scanner --location=global --workload-identity-pool=github >/dev/null 2>&1 || try gcloud iam workload-identity-pools providers create-oidc travel-scanner --location=global --workload-identity-pool=github \
    --issuer-uri=https://token.actions.githubusercontent.com --attribute-mapping='google.subject=assertion.sub,attribute.repository=assertion.repository' --attribute-condition="assertion.repository=='$REPO' && assertion.ref=='refs/heads/$BRANCH'" --quiet
  if try gcloud iam service-accounts add-iam-policy-binding "$SA" --role=roles/iam.workloadIdentityUser --member="principalSet://iam.googleapis.com/$POOL/attribute.repository/$REPO" --quiet >/dev/null; then
    echo "cloud.json: $(jq -nc --arg p "$ID" --arg v "$POOL/providers/travel-scanner" --arg a "$SA" '{project:$p,provider:$v,account:$a}')"
  else later "Publishing from GitHub. Until then, run this again after a change."; fi
fi

step "Done"
echo "The app:     https://$ID.web.app"
[ -z "$CODE" ] || printf 'Start here:  https://%s.web.app/#start=%s\n             Open this link yourself. It makes the HR key, once, and then it stops working.\n' "$ID" "$CODE"
[ -z "$LEFT" ] || printf 'Still to do:%s\n' "$LEFT"
