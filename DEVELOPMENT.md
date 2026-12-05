# RSET Attendance Tracker: developer notes

A mobile-first, installable web app (PWA) that tracks college attendance **per subject** and tells you whether you're safe for **Internal 1**, **Internal 2** and the **Semester** exam. Each person signs in with Google and has their own private data in Cloud Firestore. It works offline and syncs when you're back online.

Built with React + Vite + TypeScript, Tailwind CSS, vite-plugin-pwa, Firebase Auth (Google), Cloud Firestore (offline persistence) and Firebase Hosting. All the attendance maths is in a pure, tested module: [`src/lib/attendance.ts`](src/lib/attendance.ts).

---

## 1. Create the Firebase project (one time)

1. Go to <https://console.firebase.google.com> → **Add project** (Google Analytics is not needed).
2. **Authentication** → *Get started* → *Sign-in method* → enable **Google**.
3. **Firestore Database** → *Create database* → *Production mode* → choose a region close to you (e.g. `asia-south1`, Mumbai).
4. **Project settings** (gear icon) → *Your apps* → click **</>** (Web) → register an app (you can skip Hosting here). Copy the `firebaseConfig` values.
5. **Hosting** is set up from the command line in step 4 below.

## 2. Configure the app

```bash
npm install
cp .env.example .env      # on Windows: copy .env.example .env
```

Fill in `.env` from the web app config:

| Variable | From `firebaseConfig` |
|---|---|
| `VITE_FIREBASE_API_KEY` | `apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `authDomain` (see *Sign-in on iPhone* below) |
| `VITE_FIREBASE_PROJECT_ID` | `projectId` |
| `VITE_FIREBASE_STORAGE_BUCKET` | `storageBucket` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | `messagingSenderId` |
| `VITE_FIREBASE_APP_ID` | `appId` |

These values identify your project; they are not secrets. Access is protected by the security rules in [`firestore.rules`](firestore.rules): a user can only read and write `users/{their uid}/**`.

## 3. Run and test

```bash
npm run dev       # http://localhost:5173 (localhost is already an authorised sign-in domain)
npm test          # Vitest unit tests for the calculation logic
npm run build     # type-check + production build into dist/
```

There is also a dev-only UI preview with fake data, which needs no Firebase: <http://localhost:5173/dev/demo.html?screen=dashboard> (`screen` = `today`, `dashboard`, `calendar`, `pending`, `timetable`, `editor`, `settings`, `onboarding`, `signin`; add `&theme=light` or `&today=2026-12-07`).

## 4. Deploy to Firebase Hosting

```bash
npx firebase-tools login
npx firebase-tools use --add          # pick your project, alias "default"
npm run build
npx firebase-tools deploy             # deploys Hosting + Firestore rules
```

`firebase deploy` (or `npm run deploy`) publishes `dist/` and [`firestore.rules`](firestore.rules) as configured in [`firebase.json`](firebase.json). Your app is then live at `https://<project-id>.web.app`.

### Sign-in on iPhone (required once, after the first deploy)

iPhones (Safari, home-screen apps and in-app browsers such as WhatsApp's) use redirect sign-in, and Safari keeps each site's storage separate. So the app always signs in through the domain it was opened from: on `<project-id>.web.app` or `<project-id>.firebaseapp.com` it uses that domain automatically ([`src/data/firebase.ts`](src/data/firebase.ts)); `VITE_FIREBASE_AUTH_DOMAIN` is only used elsewhere (local dev). Without this, iPhones show *"Unable to process request due to missing initial state"*.

Google must accept the `web.app` handler once:

1. Google Cloud console → *APIs & Services* → *Credentials* → the **Web client (auto created by Google Service)** → add `https://<project-id>.web.app/__/auth/handler` to *Authorised redirect URIs* (the `firebaseapp.com` one is there already). Save.
2. Firebase console → Authentication → Settings → **Authorised domains**: make sure `<project-id>.web.app` is listed (it is by default).

Android and desktop use popup sign-in.

## 5. Install on your phone ("Add to Home screen")

Share the `https://<project-id>.web.app` link with friends. Everyone signs in with their own Google account and gets their own data.

- **Android (Chrome):** open the link → ⋮ menu → **Add to Home screen** / **Install app**.
- **iPhone (Safari):** open the link → Share button → **Add to Home Screen**.

It then opens full-screen like a normal app and works offline. A small "Offline – will sync" pill shows when changes are waiting to upload.

---

## How it works

### Attendance rules

| Window | Dates | Default cutoff |
|---|---|---|
| Internal 1 | semester start → Internal 1 date | 80% |
| Internal 2 | Internal 2 start (default: day after Internal 1) → Internal 2 date | 80% |
| Semester | semester start → semester end | 75% |

**All four dates are optional** and can be set or changed any time in Settings (onboarding lets you skip them). Nothing derived from the dates is stored: windows are recomputed from your day logs every time, so changing a date instantly updates everything without losing data.

- **Start not set:** the first logged day is the start. Logs before the start never count; use **Portal sync** baselines for attendance before it.
- **Internal 1 not set:** every logged day belongs to Internal 1, shown as "Internal 1 (date not set)", with no projection. Internal 2 shows "starts after Internal 1 date is set".
- **Internal 2 start (optional):** if Internal 2 counting begins later than the day after Internal 1 (e.g. after the exam weeks), set its first counted day. Days in between are paused automatically: they don't count for anything and are never listed as unconfirmed.
- **Internal 2 / semester end not set:** that window stays open-ended and its projection is hidden ("Set exam date to see projection").
- The Dashboard shows "Exam dates not set – tap to add" until all three exam dates are set.

- Percentage = periods attended ÷ periods actually held, per subject (A / H).
- **Status:** Safe; Borderline (at the cutoff or less than 2 points above it); Short.
- **Can still miss** (at or above the cutoff) = `floor(A / c − H)`.
- **Must attend in a row** (below the cutoff) = `ceil((c·H − A) / (1 − c))`.
- **Projection** (open windows): R = periods of that subject still scheduled until the window ends, using the timetable and excluding pauses and pre-marked holidays. Max misses = `floor(A + R − c·(H + R))`; if that is negative, the cutoff can't be reached. R counts from **today** until today is confirmed, then from tomorrow.
- Closed windows show the final percentage and Eligible / Not eligible.
- Cutoffs and **rounding** (79.5% → 80%, off by default) are set in Settings.
- **Pauses**: date ranges where nothing counts in any window.
- **Pending days**: past working days you haven't confirmed are *not counted*. A banner on Today links to a review screen with "Confirm all as per timetable".
- **Portal sync**: "as of date D: held X, attended Y" for a subject and window. Stats then use X/Y plus only what you logged after D.

### First setup

Onboarding starts with every date empty, and offers two timetable sources: import a classmate's JSON file, or build your own (no preset timetables ship with the app). Finishing setup clears anything left over in the account from an earlier attempt, then creates an unconfirmed day for every working day from the start up to yesterday, using the timetable, and opens **Unconfirmed days**. There you can confirm days one by one or all at once, mark holidays, or open a day to set absences, cancellations and swaps.

### Daily check-in

Today's periods come from the active timetable, all pre-filled as **Present**. Each period can be Present / Absent / Cancelled, or **Swapped**: tap ⇄ and pick the subject the period actually counted for. **All as per timetable** confirms the day in one tap. **Holiday** cancels the whole day. **Extra period** adds a period for any subject. A day can **follow another day's timetable** (e.g. a working Saturday following Monday). Any date can be opened from the Calendar. You can plan future days too, such as a known holiday or a cancelled period. A future plan is never counted until you confirm it on the day.

### Timetables

- Versioned by **effective-from** date; each date uses the latest version that started on or before it (dates before every version use the earliest one). Logged days store their own periods, so changing the timetable never rewrites past attendance.
- Grid editor (days × periods): start/end time, subject or elective placeholder, and **counts as N periods** per slot.
- **Electives:** slots can use `ELECTIVE_5`, `ELECTIVE_6`, `OPEN_ELECTIVE`. Each person picks their option in onboarding or Settings, so friends with different electives can share one timetable.
- **Share:** Timetable → *Export JSON*. Friends use *Import JSON* (or pick the file in onboarding). [`dev/sample-timetable.json`](dev/sample-timetable.json) is a sample file used only by the tests and the UI demo.

### Data model (Firestore)

```
users/{uid}                        { onboarded, settings: {cutoffs, rounding}, semester: {startDate|null, internal1Date|null, internal2StartDate|null, internal2Date|null, semEndDate|null}, electiveChoices }
users/{uid}/subjects/{id}          { code, name, short, color, group|null, tracked }
users/{uid}/timetables/{id}        { name, effectiveFrom, slots: [{day, period, start, end, subjectRef, weight}] }
users/{uid}/days/{YYYY-MM-DD}      { confirmed, holiday, followsDay|null, entries: [{period, scheduledRef, actualSubjectId|null, status, weight, extra, start?, end?}] }
users/{uid}/pauses/{id}            { from, to, label }
users/{uid}/baselines/{id}         { subjectId, window, asOfDate, held, attended }
```

`actualSubjectId: null` means "as per timetable", so un-swapped elective periods follow your current elective choice. `status` is `present | absent | cancelled`; a swap is an entry with `actualSubjectId` set. All dates are local `YYYY-MM-DD` strings in Asia/Kolkata, and date maths never goes through the device timezone.

**Backup:** Settings → *Export all* downloads everything as JSON; *Import backup* restores it (it replaces all current data).

## Project layout

```
src/lib/attendance.ts     pure attendance logic (+ attendance.test.ts)
src/lib/dates.ts          IST-safe date helpers (+ tests)
src/lib/io.ts             JSON import/export validation (+ tests)
src/data/                 Firebase init, auth, live store, write helpers
src/screens/              Today/Day, Pending, Dashboard, Calendar, Timetable, Settings, Onboarding, Sign-in
dev/sample-timetable.json sample timetable for tests and the dev UI demo (not shipped)
firestore.rules           per-user security rules
firebase.json             Hosting (SPA rewrite, cache headers) + Firestore config
scripts/gen-icons.mjs     regenerates the PWA icons (npm run icons)
dev/demo.*                dev-only UI preview with fake data
```

### Note for Windows

`npm test` runs Vitest through [`scripts/vitest.mjs`](scripts/vitest.mjs). If a terminal's working directory has a lowercase drive letter (`e:\…`, as VS Code sometimes opens it), plain `npx vitest` loads two copies of its runner and every suite fails with *"Cannot read properties of undefined (reading 'config')"*. The wrapper fixes the path first.
