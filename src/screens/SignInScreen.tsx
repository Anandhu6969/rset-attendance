import { useAuth } from '../data/auth';
import { GoogleLogo } from '../components/icons';

export function SignInScreen() {
  const { signIn, error } = useAuth();
  return (
    <main className="hero pt-safe pb-safe flex min-h-dvh flex-col">
      <div className="enter mx-auto flex w-full max-w-md flex-1 flex-col justify-end px-6 pb-10">
        <h1 className="text-[3.4rem] leading-[0.98] font-light tracking-[-0.05em]">Attendance</h1>
        <p className="mt-5 max-w-[34ch] text-[17px] leading-relaxed text-white/85">
          Log what actually happened in each period and always know whether you’re safe for Internal 1, Internal 2 and the semester exam.
        </p>
        <button
          type="button"
          onClick={signIn}
          className="press mt-10 inline-flex min-h-14 items-center justify-center gap-3 rounded-full bg-white px-6 text-[16px] font-semibold tracking-[-0.015em] text-[oklch(0.19_0.008_30)] shadow-[0_10px_30px_-12px_oklch(0.2_0.1_30/0.6)] hover:bg-white/92"
        >
          <GoogleLogo size={20} />
          Continue with Google
        </button>
        {error && <p className="frost mt-4 rounded-2xl px-4 py-3 text-sm text-white">{error}</p>}
        <p className="mt-6 text-sm text-white/75">Your data is private to your account and syncs across your devices.</p>
      </div>
    </main>
  );
}
