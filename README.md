# Travel Scanner

Plan work trips from Singapore. See the events worth going to, what each trip costs, and send it to HR.

This branch holds Travel Scanner and nothing else. It is separate from the dashboard on `main`.

## Who sees what

Everyone signs in with their work email and a password. Only people on the **People** list get in.

| | Their own department | Other departments | HR desk |
| --- | --- | --- | --- |
| **Staff** | One shared list, drafts, requests and answers | Nothing | Nothing |
| **HR** | The same, if they have a department | Only trips that were sent | Every trip that was sent |

HR cannot see what a department is still planning. These rules are in `firestore.rules`, and Google's database checks them on every read and every change, so they hold even if someone changes the page in their own browser.

## For HR

- **People:** on the **Setup** page, paste one or many work emails, choose a department and press **Add**. Then press **Copy the invite** and send it to them. The app does not email people by itself.
- **Requests:** trips land on the **HR desk** by themselves. Approve, hold or decline, and the department sees it at once. **Download Excel** gives the workbook with the budget charts.
- **Someone leaves:** remove them from the list. They are out straight away.
- **A new year, or new teams:** change them on the **Setup** page, or load a new setup file there.

## What is kept, and where

- Everything is in one Firebase database in Singapore. Nothing from it is kept on a device, apart from a few settings such as the last year someone looked at.
- Requests hold roles and headcounts, never names. The People list holds work emails, and only HR can read it.
- The page loads nothing from other websites. It talks only to Google's sign-in and database.
- The company's own teams, goals and rates are not in these files. HR loads them once, and they stay in the database.

## Put it online

Open [Google's Cloud Shell](https://shell.cloud.google.com) with the Google account that should own the project, and paste:

```
git clone -q --depth 1 -b travel-scan https://github.com/Inthemightyjungle/sodrama-ai-dashboard ts && bash ts/tools/go-live.sh
```

It makes a free Firebase project with the database, the sign-in and the website, and puts the owner on the People list. It can be run again at any time and carries on where it stopped. At the end it prints one line for `cloud.json`. Once that file is on this branch, every change to the branch is tested and published by `.github/workflows/travel-scan.yml`. No key is stored: Google accepts that job because it runs from this branch.

The owner then opens the app, presses **First time here?**, and loads the company's setup file.

## For whoever looks after the code

There is nothing to build. The folder is the website.

| Where | What |
| --- | --- |
| `js/cloud.js` | Signing in, the People list, and the line to the database |
| `firestore.rules` | Who may read and change what |
| `js/store.js` | Everything that is saved, wherever it is saved |
| `js/share.js` | How two people can work on one trip without losing each other's changes |
| `js/data.js`, `js/events.js`, `js/options.js` | The sample company, events, hotels and flights |
| `js/cost.js`, `js/score.js` | Dates, costs and scoring |
| `js/send.js`, `js/box.js`, `js/export.js` | The Excel files |
| `js/ai.js` | Web search and writing help. `engine` is the one place that calls a model |
| `vendor/` | Google's own library, copied here so the page loads no code from elsewhere. `vendor/FIREBASE` names the release |
| `sw.js` | Opening fast, and installing as an app |

After any change run `node tools/stamp.js`, so every device picks it up.

Checks:

```
node tests/run.js                      sums, lists, sharing and the database rules
python3 tests/cloud/e2e.py             the app in a browser, with a pretend Firebase (needs Playwright)
```

The same browser test runs on GitHub with Firebase's own emulators before anything is published.

Without a Firebase project (`js/where.js` is empty) the app runs on its own with a made-up company, and trips go to HR as Excel files. That is handy for trying a change.

### Later

- **Company sign-in:** Firebase can use Microsoft accounts. Add it in `js/cloud.js` next to the password form. The People list and the rules stay as they are.
- **AI search:** put the model's key on a small server and call that server from `engine` in `js/ai.js`. A key must never sit in this page.

Photos, maps and other people's work are listed in [CREDITS.md](CREDITS.md).
