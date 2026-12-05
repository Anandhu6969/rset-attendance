import { useAuth } from '../data/auth';
import { GoogleLogo } from '../components/icons';

export function SignInScreen() {
  const { signIn, error } = useAuth();
  return (
    <main className="pt-safe pb-safe mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center px-6">
      <img src="/favicon.svg" alt="" className="size-14 rounded-2xl" />
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">Attendance</h1>
      <p className="mt-3 text-[17px] leading-relaxed text-muted">
        Log what actually happened in each period and always know whether you’re safe for Internal 1, Internal 2 and the semester exam.
      </p>
      <button
        type="button"
        onClick={signIn}
        className="mt-10 inline-flex min-h-14 items-center justify-center gap-3 rounded-xl border border-line bg-surface px-5 text-base font-medium hover:bg-raised"
      >
        <GoogleLogo size={20} />
        Continue with Google
      </button>
      {error && <p className="mt-4 text-sm text-short">{error}</p>}
      <p className="mt-6 text-sm text-muted">Your data is private to your account and syncs across your devices.</p>
    </main>
  );
}
