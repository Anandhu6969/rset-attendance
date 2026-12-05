# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React + Vite + TypeScript, Tailwind CSS v4, vite-plugin-pwa, Firebase Auth (Google), Cloud Firestore with offline persistence, Firebase Hosting, Vitest. Chosen by the owner in the original brief.

## Users

Any student at Rajagiri School of Engineering and Technology, in any branch or semester; one student in a class sets up the timetable and shares it with classmates. Each uses the app on their own phone, with their own Google account, usually in a few seconds between or after classes.

## Product Purpose

Track attendance per subject as it actually happened (not as the timetable claims) and answer one question at any moment: "Am I safe for Internal 1, Internal 2 and the semester exam, and how many more periods can I miss?" Success: confirming a normal day takes one tap, and the eligibility numbers match the college portal.

## Positioning

The timetable is only a default. The app logs reality — cancellations, holidays, swapped periods that count for another teacher's subject, Saturdays that follow another day — and computes per-window eligibility with configurable cutoffs, pause periods before exams, and portal baselines.

## Operating Context

- Used on phones, often one-handed, in classrooms and corridors (daylight) and at night. Installed to the home screen as a PWA.
- Must work offline and sync later; data lives in the cloud so it survives cache clears and phone changes.
- Timetables are shared between friends as JSON; each friend chooses their own electives.
- The college portal holds the official numbers; users correct the app against it.

## Capabilities and Constraints

- Windows: Internal 1 (semester start → Int1 date, ≥80%), Internal 2 (day after Int1 → Int2 date, ≥80%), Semester (whole semester, ≥75%). Cutoffs are editable.
- Semester dates are often unknown: all four are optional and editable any time; windows are derived from day logs at read time (confirmed by owner).
- Pending (unconfirmed) past days never count.
- Dates are local `YYYY-MM-DD` strings in Asia/Kolkata.
- Theme follows the phone's light/dark setting, with a manual override (confirmed by owner).
- Projection counts today's remaining periods until today is confirmed, then from tomorrow (confirmed by owner).

## Product Principles

1. Reality over schedule: what happened is the source of truth; the timetable only pre-fills.
2. One tap for the normal case; detail only when something unusual happened.
3. Never silently count something the user didn't confirm.
4. Numbers you can trust: the maths lives in a tested pure module.

## Accessibility & Inclusion

Status is never conveyed by colour alone (always paired with a word: Safe / Borderline / Short). Thumb-sized targets (≥44px).
