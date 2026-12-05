/**
 * Live view of the signed-in user's data. Subscribes to the user document and its
 * sub-collections; with Firestore's persistent cache these fire instantly from
 * IndexedDB (even offline) and again whenever the server catches up.
 */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { getDb } from './firebase';
import { notifyLoadError } from './notify';
import { todayStr, type DateStr } from '../lib/dates';
import type { AttendanceData, Baseline, DayRecord, Pause, Subject, TimetableVersion } from '../lib/attendance';
import { parseOnboarded, parseSemester, parseSettings, type Profile } from '../lib/io';
import type { UserSnapshot } from './repo';

export interface Store extends UserSnapshot {
  uid: string;
  ready: boolean;
  onboarded: boolean;
  /** Today in Asia/Kolkata; refreshes when the date changes. */
  today: DateStr;
  /** Days keyed by date. */
  dayMap: Record<DateStr, DayRecord>;
  /** Everything the calculation module needs. */
  data: AttendanceData;
  /** Local changes not yet acknowledged by the server. */
  hasPendingWrites: boolean;
}

export const StoreContext = createContext<Store | null>(null);

type Key = 'profile' | 'subjects' | 'timetables' | 'days' | 'pauses' | 'baselines';

function useToday(): DateStr {
  const [today, setToday] = useState(() => todayStr());
  useEffect(() => {
    const tick = () => setToday(todayStr());
    const id = window.setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return today;
}

export function DataProvider({ uid, children }: { uid: string; children: ReactNode }) {
  const [profile, setProfile] = useState<Profile>({ onboarded: false, settings: parseSettings(null), semester: parseSemester(null), electiveChoices: {} });
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [timetables, setTimetables] = useState<TimetableVersion[]>([]);
  const [days, setDays] = useState<DayRecord[]>([]);
  const [pauses, setPauses] = useState<Pause[]>([]);
  const [baselines, setBaselines] = useState<Baseline[]>([]);
  const [loaded, setLoaded] = useState<Set<Key>>(new Set());
  const [pending, setPending] = useState<Partial<Record<Key, boolean>>>({});
  const today = useToday();

  useEffect(() => {
    const db = getDb();
    const markLoaded = (k: Key, hasPendingWrites: boolean) => {
      setLoaded((prev) => (prev.has(k) ? prev : new Set(prev).add(k)));
      setPending((prev) => (prev[k] === hasPendingWrites ? prev : { ...prev, [k]: hasPendingWrites }));
    };
    const opts = { includeMetadataChanges: true };

    const unsubs = [
      onSnapshot(
        doc(db, 'users', uid),
        opts,
        (snap) => {
          const d = snap.data() ?? {};
          const choices: Record<string, string> = {};
          if (d.electiveChoices && typeof d.electiveChoices === 'object') {
            for (const [k, v] of Object.entries(d.electiveChoices)) if (typeof v === 'string') choices[k] = v;
          }
          setProfile({ onboarded: parseOnboarded(d), settings: parseSettings(d.settings), semester: parseSemester(d.semester), electiveChoices: choices });
          markLoaded('profile', snap.metadata.hasPendingWrites);
        },
        notifyLoadError,
      ),
    ];

    function listen<T>(key: Exclude<Key, 'profile'>, set: (xs: T[]) => void, withId: (id: string, data: object) => T) {
      unsubs.push(
        onSnapshot(
          collection(db, 'users', uid, key),
          opts,
          (snap) => {
            set(snap.docs.map((d) => withId(d.id, d.data())));
            markLoaded(key, snap.metadata.hasPendingWrites);
          },
          notifyLoadError,
        ),
      );
    }
    listen<Subject>('subjects', setSubjects, (id, d) => ({ ...(d as Subject), id }));
    listen<TimetableVersion>('timetables', setTimetables, (id, d) => ({ ...(d as TimetableVersion), id }));
    listen<DayRecord>('days', setDays, (id, d) => {
      const r = d as Partial<DayRecord>;
      return { confirmed: !!r.confirmed, holiday: !!r.holiday, followsDay: r.followsDay ?? null, entries: r.entries ?? [], date: id };
    });
    listen<Pause>('pauses', setPauses, (id, d) => ({ ...(d as Pause), id }));
    listen<Baseline>('baselines', setBaselines, (id, d) => ({ ...(d as Baseline), id }));

    return () => unsubs.forEach((u) => u());
  }, [uid]);

  const store = useMemo<Store>(() => {
    const dayMap: Record<DateStr, DayRecord> = {};
    for (const d of days) dayMap[d.date] = d;
    const sortedSubjects = [...subjects].sort(subjectOrder);
    const data: AttendanceData = {
      semester: profile.semester,
      settings: profile.settings,
      electiveChoices: profile.electiveChoices,
      subjects: sortedSubjects,
      timetables,
      days: dayMap,
      pauses,
      baselines,
    };
    return {
      uid,
      ready: loaded.size === 6,
      onboarded: profile.onboarded,
      today,
      profile,
      subjects: sortedSubjects,
      timetables,
      days,
      dayMap,
      pauses,
      baselines,
      data,
      hasPendingWrites: Object.values(pending).some(Boolean),
    };
  }, [uid, loaded, today, profile, subjects, timetables, days, pauses, baselines, pending]);

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

/** Core subjects first, then electives grouped, each alphabetically. */
function subjectOrder(a: Subject, b: Subject): number {
  const ga = a.group ?? '', gb = b.group ?? '';
  if (ga !== gb) return ga === '' ? -1 : gb === '' ? 1 : ga.localeCompare(gb);
  return a.name.localeCompare(b.name);
}

export function useStore(): Store {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore outside DataProvider');
  return ctx;
}

/** For screens that only render after onboarding. */
export const useData = useStore;
