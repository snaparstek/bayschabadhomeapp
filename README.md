# Bays Chabad Home

The home app for the house, the family and Bays Chabad: tasks, Maria's hours, guests, events, menus, shopping and more.

This repository is public. It holds code only. No passwords, keys, email addresses or household data belong here; those live in the Google Sheet and in the Apps Script settings.

## What is here

| Folder | What it is |
| --- | --- |
| `docs/` | The screens people open. Served by GitHub Pages. A push to `main` updates the live site. |
| `backend/` | The Google Apps Script that sits on the Google Sheet. It is pasted into the Sheet's script editor. |

## Current stage: phase 2, part one: tasks

Front end build 10 with back end build 8. Phase 1 gave the door and the frame:

- **Sign-in.** Each person has a private link and a 4-digit PIN they choose the first time they open it. A phone stays signed in for 30 days. Five wrong PINs bring a pause of 15 minutes, and each further pause is twice as long.
- **Roles.** Admins and members. The back end checks the signed-in person's role on every request before it reads or changes anything, so a member cannot reach an admin's actions even by asking the back end directly.
- **People.** Admins add people in the app, send each one their link, make a new link (which shuts the old link, the old PIN and every signed-in phone), and switch a person off.
- **Languages.** English and Spanish, chosen per person and switchable in the app.
- **The frame** in the house look, with the round feedback button for admins on every screen.

Phase 2, part one, adds tasks:

- **The task library.** Admins add and change tasks under Tasks: a title (with an optional Spanish title), an area, a category, whose task it is, how often it comes (every day, week, month, 3 months, year, or once on a date) and how long it takes.
- **My day and This week.** Each person sees only their own tasks, as cards by category, and marks them done. Home and Family cards are green; Bays Chabad cards are blue. A member never sees how often a task comes or how long it takes.
- **Scheduling.** The back end lays out this week and next. Weeks run Sunday to Shabbos. Shabbos and Yom Tov get no tasks (the Jewish calendar is worked out in the code). A weekly task lands on the person's lightest day; a monthly, quarterly or yearly task gets one week in its period, spread so they do not pile up.
- **Sending.** An admin can send any of their own open tasks to another person, for today only or from now on.
- **Not done.** A task still open when its day ends is marked not done. A daily task simply comes again. For any other, an admin is asked: tomorrow or next week. Every admin is asked until one is chosen under People.

Still to come in phase 2: tasks tied to a Jewish date or season, a number of times a year, steps inside a big task, urgency, the kids' board and the ready-made maintenance tasks.

The first admin is created in the app itself: with no admin yet, the site asks for a name, the `PASSPHRASE` script property and a PIN. After that the passphrase opens nothing.

Link keys, PINs and sessions are kept only as scrambled values in the Apps Script script properties. They are not in the Sheet and not in this repository.

### Checks

- `node tests/backend.test.js` runs the back end's sign-in and role checks against stand-ins for Google's services.
- `node tests/tasks.test.js` runs the task, scheduling and Jewish calendar checks the same way.
- `node tests/shop.test.js` runs the shopping checks: stores, products, aisles and the one running list by store.
- `node tests/staff.test.js` runs the staff checks: hours, rates and pay by week, suggested hours and their answers, days off, and "We're out of".
- `node tests/kitchen.test.js` runs the kitchen checks: dishes and their ingredients, the menu putting them on the shopping list, menu templates and staples.
- `node tests/children.test.js` runs the children's checks: program items and chores, stars, prizes, and the kids' board and TV links.
- `node tests/family.test.js` runs the family list checks: appointments, returns and their tasks, Hebrew and English dates, the school calendar, renewals, contacts and the house manual.
- `node tests/plans.test.js` runs the checks of trips and packing, events and their preparation, setups (photos) and lists for others.
- `node tests/guests.test.js` runs the guest checks: the pasted guest list, planning Shabbos meals, invitations and visits.
- `node tests/messages.test.js` runs the message checks: tomorrow's list, the week and staff pay by email, requests, store orders, and Google Calendar.
- `node tests/serve.js` starts a stand-in house on a computer (screens on `http://localhost:8790/`, passphrase `open sesame`), and `python3 tests/e2e.py` drives the real screens through it in a browser. Neither touches the real Sheet.

## One-time setup

### 1. Turn on the website (GitHub)

1. In this repository on github.com, open **Settings**, then **Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Choose branch **main** and folder **/docs**, then **Save**.
4. After a minute the site is live at `https://snaparstek.github.io/bayschabadhomeapp/`.

### 2. Create the Sheet and its script (Google)

1. Create a new Google Sheet named **Bays Chabad Home**.
2. In the Sheet, open **Extensions**, then **Apps Script**.
3. Replace the contents of `Code.gs` with the contents of `backend/Code.gs` from this repository, and save.
4. Choose the function **setup** in the toolbar and press **Run**. Approve the permissions when asked. This creates every tab with its headers and a Drive folder called **Bays Chabad Home uploads**.
5. Open **Project Settings**, then **Script properties**, and add a property named `PASSPHRASE` with a phrase of your choice, and one named `OPENAI_API_KEY` with an OpenAI API key. The key is used only to turn recordings into text.
6. Press **Deploy**, then **New deployment**, type **Web app**. Set **Execute as** to **Me** and **Who has access** to **Anyone**. Deploy and copy the web app URL.
7. Give that URL to Claude. It goes into `docs/config.js` as `backendUrl`.

### 3. Try it

1. Open the site on your phone.
2. The first time, type your name, the passphrase and a PIN of your choice. You are the first admin.
3. Tap the round button, say something, and tap again to stop. It is sent on its own.
4. A new row should appear in the **Feedback** tab of the Sheet, and the audio file in the uploads folder.

## Updating the back end

### Automatically

Once it is set up, a change to `backend/` on `main` publishes itself: the job in `.github/workflows/backend.yml` runs the back-end checks, puts the code into the Sheet's script, moves the web app to a new version at the same address, and then checks that the web app answers with the new build number. The account panel in the app shows which script build is answering.

One-time setup, in a browser on a computer, signed in to the Google account that owns the Sheet:

1. Open `script.google.com/home/usersettings` and turn **Google Apps Script API** on.
2. Open Google Cloud Shell (`shell.cloud.google.com`) and paste these lines. They ask Google for permission to manage Apps Script projects and their deployments, and nothing else.

   ```
   mkdir -p bch && cd bch
   echo '{"scriptId":"x","rootDir":"."}' > .clasp.json
   echo '{"timeZone":"America/New_York","runtimeVersion":"V8","oauthScopes":["https://www.googleapis.com/auth/script.projects","https://www.googleapis.com/auth/script.deployments","https://www.googleapis.com/auth/script.webapp.deploy"]}' > appsscript.json
   npx --yes @google/clasp@3.4.1 login --no-localhost --use-project-scopes
   ```

   Open the address it prints, choose the account and allow. The browser then lands on a page that does not load (its address starts with `http://localhost:8888`). Copy that whole address, paste it back into Cloud Shell and press Enter.
3. In Cloud Shell, run `cat ~/.clasprc.json` and copy everything it prints, from the first `{` to the last `}`.
4. In this repository on github.com: **Settings**, **Secrets and variables**, **Actions**, **New repository secret**. Name it `CLASPRC_JSON` and paste what you copied.
5. In the Sheet's script editor, open **Project Settings** and copy the **Script ID**. Add it as a second secret named `SCRIPT_ID`.
6. Back in Cloud Shell, run `rm -rf ~/.clasprc.json ~/bch` so no copy of the sign-in file is left there.

`CLASPRC_JSON` is a key to the Apps Script projects of that Google account. It belongs only in the repository's secrets: never in a file here, and never in a chat. To withdraw it, remove "clasp" under **Third-party apps with account access** in the Google account's security settings.

What stays by hand: when the code starts using a Google service it has not used before, run any function once in the script editor and approve the permission it asks for.

### By hand

If the automatic job is not set up, or fails:

1. Paste the new contents of `backend/Code.gs` over `Code.gs` in the script editor and save.
2. If the change uses a new Google permission, run any function once from the editor and approve it.
3. Press **Deploy**, then **Manage deployments**, the pencil icon, set **Version** to **New version**, and **Deploy**. This keeps the same web app URL. Do not create a new deployment.

### Starting Claude right away

Claude checks the Feedback tab every hour from 7:55 am to 10:55 pm, Sunday to Friday. To have it start as soon as a recording is sent, connect the back end to Claude's scheduled task once:

1. In Claude, open **Scheduled tasks**, open **Bays Chabad Home: voice feedback (Sheets)** and edit it. Under the trigger, choose **Add another trigger**, then **API**, then **Generate token**. Copy the token. It is shown only once.
2. In the Sheet's script editor, open **Project Settings**, then **Script properties**, and add two properties: `CLAUDE_TASK_TOKEN` with the token, and `CLAUDE_TASK_ID` with the task's id (it starts with `trig_`; Claude can tell you what it is).
3. Update the back end as described above.
4. Run the function `testStartClaude` once from the editor. The log says whether Claude was started.

The token is a secret. It belongs only in the script properties, never in this repository or in a chat. Only the id of the recording is sent to Claude; Claude reads the words from the Sheet as before. If the two properties are missing, or Claude cannot be reached, the recording is still saved and waits for the next hourly check.

### Removing old audio

Once a recording has been turned into text, its audio can be removed automatically 24 hours later. The text stays in the Sheet. To start this, run the function `turnOnRecordingCleanup` once from the editor and approve the permission it asks for. To stop it, run `turnOffRecordingCleanup`. Removed audio goes to the Drive trash, where Google deletes it for good after 30 days. Recordings that have no text yet are never removed.

Recordings are sent to OpenAI to be turned into text. If a recording arrives while that is failing, run the function `transcribePending` from the editor to catch up.

## What is not built yet

- Every real screen of the app beyond the frame: tasks, hours, menus, shopping, guests and the rest.

The full specification is kept in the Claude project "The Bays Chabad", in the document `bays-chabad-home-app-spec.md`.

## Turning on email and Google Calendar (once)

The app sends email (each person's list the evening before, the week on Sunday morning, staff pay to admins, what was not done, requests, store orders) and puts appointments and events into Google Calendar. Google asks the owner to approve this once:

1. Open the Sheet, then Extensions, then Apps Script.
2. At the top, choose the function `turnOnMessages` and press Run.
3. Approve when Google asks (sending email as you, and your calendars).

Until this is done, nothing is sent. Each person's email address and calendar are set in the app, under More, People, tapping the person. Another person's calendar (Gitel's) only works if it is shared with the owner's Google account with permission to make changes.
