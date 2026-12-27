# Travel Scanner

Plan work trips from Singapore. See the events worth going to, what each trip costs, and send it to HR.

This branch holds Travel Scanner and nothing else. It is separate from the dashboard on `main`.

## Who sees what

Nobody signs in. Access keys open things instead. HR makes them and hands them out.

| Typed on a device | What opens |
| --- | --- |
| **Nothing, only the app link from HR** | Looking around and planning. The plans stay on that device. What is sent arrives at HR as **Temp** |
| **A department's key** | The one list, the drafts and the requests that department shares. Nothing of any other department |
| **The HR key** | The HR desk with every trip that was sent, and Setup with the keys. It closes by itself after 12 hours |

Sending needs the key again. Someone who types it in the Send window sends a real request. Without it the trip goes as Temp.

**Temp** trips sit in their own box on the HR desk. They are not in the budget, the charts or the Excel file. A Temp trip becomes real when someone types the department's key, or when HR accepts it. After 14 days it is removed.

These rules are in `firestore.rules`. Google's database checks them on every read and every change, so they hold even if someone changes the page in their own browser.

## For HR

- **Hand out the keys:** on the **Setup** page press **Make keys**, then **Copy message** next to each department and send it to that department only.
- **A key got out, or someone left:** press the round arrow next to the department. The old key stops working at once, and everyone there types the new one. The list and the trips stay.
- **Keep an eye on it:** each key shows how many devices use it and when it was last typed.
- **The HR key:** keep it in a password manager, inside HR. It is shown once, when it is made. After that nobody can look it up, not even HR. **New HR key** makes another one, and the one before stops working in that same moment.
- **Requests:** trips land on the **HR desk** by themselves. Approve, hold or decline, and the department sees it at once. After a yes, it can put the trip in its calendar, and so can HR. **Download Excel** gives the workbook with the budget charts.
- **Shared computer:** press the key at the top right, then **Lock this device**.
- **A new year, or new teams:** change them on the **Setup** page, or load a new setup file there.

## New events and changed dates

There is a **Rescan** button on every page. It brings the newest list of events, the same one for everybody, and says what is new and what changed. It uses no AI.

- A new event is added to the list. An event with a new date, place or price is updated, and its page still shows what it was before.
- A trip that was already sent keeps the dates it was sent with. It then says **Dates changed since you sent it**, for the sender and for HR.
- The list is the file `found.json`. How it is kept up to date is described below, under **Keep the events up to date**.

## Once HR says yes

An approved trip gets an **Add to calendar** button. It puts the days away and the reminders into Outlook, Google Calendar or Apple Calendar: book, buy the ticket before its price goes up, check passports and visas, fly tomorrow, rate the trip, share what you learned. Each one can be left out.

- **Outlook:** open the saved file, pick your calendar and press **Import**. If nothing happens, open Calendar in Outlook, then **Add calendar**, then **Upload from file**.
- **Google Calendar:** open its import page on a computer, choose the file and press **Import**.
- **On a phone:** press the plus next to a reminder. It opens in Outlook or Google Calendar, ready to save.
- Colleagues can often see a calendar. So it holds no price, no reason, and nothing about who goes or how many. What was added is remembered on that device only.
- When a trip changes, HR answers again, and the button then says **Update my calendar**.
- Has the organiser not confirmed the dates yet? Then the first reminder says **Check the dates, then book**, and the days away are marked as expected.

## What others thought of a trip

Star ratings show up where people choose. **Rated by our teams** is at the top of every scan, also for trips that are on no list of events. Gold stars stand next to the name of an event, on its page, on the travel list and on the HR desk. They say which department gave them, never who. Someone with only the app link does not see them.

## What a key does not do

A key says which department someone belongs to, not who they are, and it can be passed on. That is the price of nobody signing in. Typing it again for each trip, the Temp box and the device count are there to keep that in check. Because everyone with the HR key sees every department's budget, IT should agree to this way of working before the app is used for real.

## What is kept, and where

- Everything is in one Firebase database in Singapore. A department's plans are never stored on a device. Plans made without a key stay in that browser until a key is typed.
- No names, no email addresses, no passwords. The database knows a device only by a random number. Requests hold roles and headcounts.
- A key is never stored on a device, and it is hidden while it is typed. It does not stay in the page after that, or in any address.
- The database holds the keys. HR can look up the keys of the departments. The HR key cannot be read back by anyone.
- The page loads nothing from other websites. It talks only to Google's database.
- The company's own teams, goals and rates are not in these files. HR loads them once, and they stay in the database.

## Put it online

Open [Google's Cloud Shell](https://shell.cloud.google.com) with the Google account that owns the project, and paste:

```
rm -rf ts && git clone -q --depth 1 -b travel-scan https://github.com/Inthemightyjungle/sodrama-ai-dashboard ts && bash ts/tools/go-live.sh
```

It makes a free Firebase project with the database and the website. It can be run again at any time: it carries on where it stopped, and brings the newest version online.

At the end it prints a **start link**. Open it yourself. It shows the HR key, and once that is saved the link stops working. The app then asks for the company's setup file and opens on the Setup page, where the keys for the departments are made.

- **HR lost its key:** run `NEWKEY=1 bash ts/tools/go-live.sh` for a new start link. The HR key it makes replaces the old one.
- **Publishing from GitHub:** not switched on. `GITHUB=1 bash ts/tools/go-live.sh` allows it and prints one line for a file called `cloud.json`. Once that file is on this branch, every change to the branch is tested and then published by `.github/workflows/travel-scan.yml`. No key is stored for that: Google accepts the job because it runs from this branch.

The free plan has room for 50,000 reads and 20,000 changes a day. Google also lets 100 new devices an hour in from one network address. On a busy first morning that can be raised in the Firebase console, under Authentication, Settings.

## For whoever looks after the code

There is nothing to build. The folder is the website.

| Where | What |
| --- | --- |
| `js/cloud.js` | Typing a key, the line to the database, and HR's page for the keys |
| `js/keys.js` | Making and reading keys, links, and which trips are Temp |
| `firestore.rules` | What each key may read and change |
| `js/store.js` | Everything that is saved, wherever it is saved |
| `js/share.js` | How two people can work on one trip without losing each other's changes |
| `js/data.js`, `js/events.js`, `js/options.js` | The sample company, events, hotels and flights |
| `js/cost.js`, `js/score.js` | Dates, costs and scoring |
| `js/send.js`, `js/box.js`, `js/export.js` | The Excel files, and the checks on everything that arrives at HR |
| `js/ai.js` | Web search and writing help. `engine` is the one place that calls a model |
| `js/cal.js`, `js/remind.js` | The reminders for an approved trip, the calendar file and links, and the window for them |
| `js/feedback.js`, `js/past.js` | Star ratings, which past trip belongs to which event, and the past trips page |
| `js/scan.js`, `js/news.js` | How a change is spotted without AI, and the Rescan button |
| `found.json` | The newest events and changes. Everybody's Rescan loads this file |
| `tools/rescan.js`, `tools/seen.json` | The check that writes `found.json`, and the pages it has seen before |
| `vendor/` | Google's own library, copied here so the page loads no code from elsewhere. `vendor/FIREBASE` names the release |
| `sw.js` | Opening fast, and installing as an app |

After any change run `node tools/stamp.js`, so every device picks it up.

Checks:

```
node tests/run.js                                sums, lists, sharing, keys and the database rules
node tests/cloud/rules.test.js --break           takes every condition out of the rules, one by one: does a test notice?
python3 tests/cloud/e2e.py                       the app in a browser, with a pretend Firebase (needs Playwright)
```

The same browser test runs on GitHub with Google's real library and Firebase's own emulators, for every change on this branch.

Without a Firebase project (`js/where.js` is empty) the app runs on its own with a made-up company, and trips go to HR as Excel files. That is handy for trying a change.

### Keep the events up to date

Once a week is enough. The check does not go online by itself: it says what to open, and takes the answers. It is made for Claude with the Parallel Search connector, but anything that answers in the same shape will do.

```
node tools/rescan.js start             begin, with this financial year and the next
node tools/rescan.js take answer.json  the answer to the step at hand. Then it says what comes next
```

1. **OPEN:** the events' own websites. Plain code compares the dates, the place and the price with what is on the list.
2. **SEARCH:** a plain web search for events without official dates, and for new ones on each topic.
3. **READ:** one short question about what is different but not clear, and about pages that may hold a new event. This is the only step for an AI, and nothing is ever read twice.

At the end it writes `found.json`. Look at the changes, run the checks above, and publish.

What counts as a change: a date is only called official when the organiser's own website says so, or when two other websites agree. Lists of events are never enough. Words such as "expected" or "to be confirmed" keep a date open, and so does a website that shows two dates.

### Later

- **Company sign-in:** Firebase can use Microsoft accounts. A sign-in could then stand in for typing a key: change `use` in `js/cloud.js` and the `passes` part of the rules. Lists, trips and the HR desk stay as they are.
- **Fewer strangers at the door:** Firebase App Check can turn away anything that is not this website.
- **AI search:** put the model's key on a small server and call that server from `engine` in `js/ai.js`. A key must never sit in this page.

Photos, maps and other people's work are listed in [CREDITS.md](CREDITS.md).
