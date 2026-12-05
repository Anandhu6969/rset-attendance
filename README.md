# RSET Attendance Tracker

Track your attendance for every subject and know at a glance whether you're safe for **Internal 1**, **Internal 2** and the **semester exam**, and how many more periods you can miss.

For every student at Rajagiri School of Engineering and Technology: each class sets up its own timetable once and shares it.

**Open the app: <https://rset-attendance.web.app>**

---

## Install it on your phone

The app runs in your browser, and you can add it to your home screen so it opens like a normal app.

- **Android (Chrome):** open the link, tap the **⋮** menu, then tap **Install app** (or **Add to Home screen**).
- **iPhone (Safari):** open the link, tap the **Share** button, then tap **Add to Home Screen**.

Sign in with your Google account. Your attendance is linked to that account, so it's there on any phone or laptop you sign in from. Other users can't see it.

The app also works without internet. Anything you log offline is saved on your phone and uploads when you're back online. A small **Offline – will sync** label shows while changes are waiting.

---

## First-time setup

### 1. Your semester

Fill in the dates you know and leave the rest empty. You can add or change them any time in **Settings → Semester dates**. Changing a date never loses anything: all the numbers are worked out again from the days you've logged.

| Field | What to enter |
|---|---|
| Semester start | The first day of classes |
| Internal 1: last counted day | The last day whose attendance counts for Internal 1 |
| Internal 2: first counted day | The day Internal 2 attendance starts. Leave empty if it starts the very next day |
| Internal 2: last counted day | The last day whose attendance counts for Internal 2 |
| Semester: last counted day | The last day whose attendance counts for the semester |

The days between Internal 1's last counted day and Internal 2's first counted day (for example, exam weeks) **don't count at all**, and the app won't ask you about them.

### 2. Timetable

- **A classmate already set it up:** tap **Import a JSON file** and pick the timetable file they shared with you (see [Sharing a timetable](#sharing-a-timetable)).
- **First in your class:** tap **Build my own**. The app takes you to Settings to add your subjects; then fill in the weekly grid on the Timetable tab and export it for your classmates.

### 3. Electives

Pick your option for each elective group. Elective periods in the timetable will then count for your subject.

### 4. Catch up on past days

If the semester has already started, the app lists every class day so far under **Unconfirmed days**. These days **don't count until you confirm them**.

- If everything went as per the timetable, tap **Confirm all … as per timetable**.
- If not, open the day and fix it first (see [Logging a day](#logging-a-day)).

---

## Logging a day

Open the **Today** tab. Your periods are listed from the timetable, all marked **Present**.

- **Normal day:** tap **All as per timetable**. That's it.
- **Missed a period:** set it to **Absent**.
- **Period didn't happen:** set it to **Cancelled**. It isn't counted at all.
- **Another teacher took the period:** tap **⇄** and pick the subject it actually counted for.
- **No classes that day:** tap **Holiday**.
- **An extra class was held:** tap **Extra period** and choose the subject.
- **A day that follows another day's timetable** (for example, a working Saturday following Monday): use **Follows** to pick the weekday.

You can open any other day from the **Calendar**, to fix a past day or plan ahead (for example, a holiday you already know about). Planned future days are never counted until you confirm them on the day.

If you forget to confirm a day, a banner on **Today** reminds you. Unconfirmed days are never counted.

---

## Reading the Dashboard

For each subject and each window (Internal 1, Internal 2, Semester), the Dashboard shows:

- **Percentage:** periods attended ÷ periods actually held.
- **Status:**
  - **Safe:** comfortably above the cutoff.
  - **Borderline:** at the cutoff or less than 2% above it.
  - **Short:** below the cutoff.
- **Can miss N periods:** how many you can skip and still stay at or above the cutoff.
- **Attend the next N periods in a row:** if you're short, how many you need to get back to the cutoff.
- **Periods left:** the classes still scheduled before the window ends, and how many of them you can miss and still make it.
- **Eligible / Not eligible:** shown once a window has ended.

The default cutoffs are **80%** for each internal and **75%** for the semester. You can change them in **Settings**.

If a last counted day isn't set yet, that window has no end, so "periods left" is hidden until you add the date.

---

## Matching the college portal

If your numbers differ from the college portal, use **Settings → Portal sync**:

1. Choose the subject and the window.
2. Enter the date the portal figures are from, with the portal's **held** and **attended** counts.

The app then uses the portal's numbers up to that date, plus whatever you log after it.

---

## Other settings

- **Attendance pauses:** date ranges where nothing counts, for example a strike or a college event.
- **Round percentages:** treat 79.5% as 80%. Off by default.
- **Theme:** follows your phone's light or dark mode, or choose one yourself.
- **Backup:** **Export all** saves everything to a file. **Import backup** restores it, replacing what's in the app now.

---

## Sharing a timetable

Friends in the same class can share one timetable, even if they took different electives.

1. In the **Timetable** tab, tap **Export JSON** and send the file to your friend.
2. Your friend taps **Import JSON** (or picks the file during setup) and chooses their own electives.

If the timetable changes mid-semester, add a new version with an **Effective from** date in the **Timetable** tab. Days you've already logged keep the periods they had.

---

## Questions

**Can my friends see my attendance?**
No. Each person signs in with their own Google account and sees only their own data.

**I changed my phone. Is my data gone?**
No. Sign in with the same Google account and everything is there.

**An exam date was postponed. What do I do?**
Change the date in **Settings → Semester dates**. Everything is recalculated automatically.
