import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { firebaseConfigured } from './data/firebase';
import { AuthProvider, useAuth } from './data/auth';
import { DataProvider, useStore } from './data/store';
import { isDateStr } from './lib/dates';
import { semesterStart } from './lib/attendance';
import { BottomNav, SyncIndicator, Toasts } from './components/Chrome';
import { SignInScreen } from './screens/SignInScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { DayScreen } from './screens/DayScreen';
import { PendingScreen } from './screens/PendingScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { CalendarScreen } from './screens/CalendarScreen';
import { TimetableEditorScreen, TimetableListScreen } from './screens/TimetableScreens';
import { SettingsScreen } from './screens/SettingsScreen';

export default function App() {
  if (!firebaseConfigured) return <SetupNeeded />;
  return (
    <BrowserRouter>
      <AuthProvider>
        <AuthGate />
      </AuthProvider>
    </BrowserRouter>
  );
}

function AuthGate() {
  const { user, loading } = useAuth();
  if (loading) return <Splash />;
  if (!user) return <SignInScreen />;
  return (
    <DataProvider key={user.uid} uid={user.uid}>
      <Toasts />
      <DataGate />
    </DataProvider>
  );
}

function DataGate() {
  const { ready, onboarded } = useStore();
  if (!ready) return <Splash />;
  if (!onboarded) return <OnboardingScreen />;
  return (
    <>
      <SyncIndicator />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/day/:date" element={<DayRoute />} />
        <Route path="/pending" element={<PendingScreen />} />
        <Route path="/dashboard" element={<DashboardScreen />} />
        <Route path="/calendar" element={<CalendarScreen />} />
        <Route path="/timetable" element={<TimetableListScreen />} />
        <Route path="/timetable/:id" element={<TimetableEditorScreen />} />
        <Route path="/settings" element={<SettingsScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <BottomNav />
    </>
  );
}

function Home() {
  const { today } = useStore();
  return <DayScreen key={today} date={today} isHome />;
}

function DayRoute() {
  const { date } = useParams();
  const { data, today } = useStore();
  if (!isDateStr(date)) return <Navigate to="/" replace />;
  // Days outside the semester can't be logged, so don't open them (except today, which is home).
  const start = semesterStart(data);
  const end = data.semester.semEndDate;
  const clamped = start && date < start ? start : end && date > end ? end : date;
  if (clamped !== date) return <Navigate to={clamped === today ? '/' : `/day/${clamped}`} replace />;
  return <DayScreen key={date} date={date} />;
}

function Splash() {
  return (
    <div className="hero flex min-h-dvh items-center justify-center" aria-busy="true" aria-label="Loading">
      <span className="size-9 animate-spin rounded-full border-2 border-white/30 border-t-white [animation-duration:900ms]" />
    </div>
  );
}

function SetupNeeded() {
  return (
    <main className="mx-auto max-w-md px-6 py-16">
      <h1 className="text-3xl font-light tracking-[-0.04em]">Firebase isn’t configured</h1>
      <p className="mt-3 text-muted">
        Copy <code className="rounded bg-raised px-1.5 py-0.5 text-fg">.env.example</code> to <code className="rounded bg-raised px-1.5 py-0.5 text-fg">.env</code>, fill in your Firebase web
        app config, and restart <code className="rounded bg-raised px-1.5 py-0.5 text-fg">npm run dev</code>. See the README for the full setup.
      </p>
    </main>
  );
}
