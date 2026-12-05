/**
 * Dev-only UI harness: renders the real screens with fake, in-memory data so the UI can be
 * checked without a Firebase project. Not part of the production build.
 * Open http://localhost:5173/dev/demo.html?screen=today&theme=dark
 * (writes are not wired up here; tapping save buttons will throw).
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import '../src/index.css';
import seed from '../seed/s8-csa.json';
import { parseTimetableBundle } from '../src/lib/io';
import { defaultEntries, DEFAULT_SETTINGS, type AttendanceData, type DayRecord } from '../src/lib/attendance';
import { addDays, eachDay, todayStr, weekday } from '../src/lib/dates';
import { StoreContext, type Store } from '../src/data/store';
import { AuthContext } from '../src/data/auth';
import { BottomNav, SyncIndicator, Toasts } from '../src/components/Chrome';
import { DayScreen } from '../src/screens/DayScreen';
import { DashboardScreen } from '../src/screens/DashboardScreen';
import { CalendarScreen } from '../src/screens/CalendarScreen';
import { PendingScreen } from '../src/screens/PendingScreen';
import { TimetableEditorScreen, TimetableListScreen } from '../src/screens/TimetableScreens';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { OnboardingScreen } from '../src/screens/OnboardingScreen';
import { SignInScreen } from '../src/screens/SignInScreen';

const q = new URLSearchParams(location.search);
const screen = q.get('screen') ?? 'today';
document.documentElement.classList.toggle('dark', q.get('theme') !== 'light');

const today = q.get('today') ?? todayStr();
const bundle = parseTimetableBundle(seed);
// ?dates=none → no dates at all; ?dates=start → only the start date is set.
const datesMode = q.get('dates');
const fullSemester = { startDate: addDays(today, -40), internal1Date: addDays(today, 3), internal2StartDate: null, internal2Date: addDays(today, 45), semEndDate: addDays(today, 90) };
const semester =
  datesMode === 'none'
    ? { startDate: null, internal1Date: null, internal2StartDate: null, internal2Date: null, semEndDate: null }
    : datesMode === 'start'
      ? { startDate: fullSemester.startDate, internal1Date: null, internal2StartDate: null, internal2Date: null, semEndDate: null }
      : fullSemester;
const timetables = [{ id: 'v1', name: 'S8 CS A timetable', effectiveFrom: fullSemester.startDate, slots: bundle.timetables[0].slots }];
const days: DayRecord[] = [];
let n = 0;
for (const d of eachDay(fullSemester.startDate, addDays(today, -1))) {
  if (weekday(d) > 5) continue;
  if (d >= addDays(today, -4)) continue; // leave the last few days pending
  n++;
  const entries = defaultEntries(d, timetables);
  if (n === 7) { days.push({ date: d, confirmed: true, holiday: true, followsDay: null, entries }); continue; }
  entries.forEach((e, i) => {
    if ((n * 7 + i * 3) % 11 === 0) e.status = 'absent';
    if ((n + i) % 17 === 0) e.status = 'cancelled';
    if (n % 6 === 0 && i === 2 && e.scheduledRef === 'ELECTIVE_6') e.status = 'absent';
  });
  if (n === 9) entries[1].actualSubjectId = 'project';
  days.push({ date: d, confirmed: true, holiday: false, followsDay: null, entries });
}
const dayMap = Object.fromEntries(days.map((d) => [d.date, d]));
const profile = { onboarded: true, settings: DEFAULT_SETTINGS, semester, electiveChoices: bundle.suggestedChoices! };
const pauses = [{ id: 'p1', from: addDays(fullSemester.internal2Date, -6), to: addDays(fullSemester.internal2Date, -1), label: 'Before Internal 2' }];
const baselines = [{ id: 'b1', subjectId: 'green-economy', window: 'int1' as const, asOfDate: addDays(today, -20), held: 6, attended: 4 }];
const data: AttendanceData = { semester, settings: DEFAULT_SETTINGS, electiveChoices: profile.electiveChoices, subjects: bundle.subjects, timetables, days: dayMap, pauses, baselines };
const store: Store = {
  uid: 'demo', ready: true, onboarded: screen !== 'onboarding', today, profile, subjects: bundle.subjects, timetables, days, dayMap, pauses, baselines, data,
  hasPendingWrites: q.get('offline') === '1',
};
const auth = { user: { displayName: 'Demo Student', email: 'student@example.com', photoURL: null } as never, loading: false, error: null, signIn: async () => {}, signOut: async () => {} };

const path = { today: '/', dashboard: '/dashboard', calendar: '/calendar', pending: '/pending', timetable: '/timetable', editor: '/timetable/v1', settings: '/settings' }[screen] ?? '/';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthContext.Provider value={auth}>
      <StoreContext.Provider value={store}>
        {screen === 'signin' ? <SignInScreen /> : screen === 'onboarding' ? <MemoryRouter><OnboardingScreen /></MemoryRouter> : (
          <MemoryRouter initialEntries={[path]}>
            <Toasts />
            <SyncIndicator />
            <Routes>
              <Route path="/" element={<DayScreen date={today} isHome />} />
              <Route path="/dashboard" element={<DashboardScreen />} />
              <Route path="/calendar" element={<CalendarScreen />} />
              <Route path="/pending" element={<PendingScreen />} />
              <Route path="/timetable" element={<TimetableListScreen />} />
              <Route path="/timetable/:id" element={<TimetableEditorScreen />} />
              <Route path="/settings" element={<SettingsScreen />} />
            </Routes>
            <BottomNav />
          </MemoryRouter>
        )}
      </StoreContext.Provider>
    </AuthContext.Provider>
  </StrictMode>,
);
