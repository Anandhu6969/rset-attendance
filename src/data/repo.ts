/**
 * Firestore writes. Every write is fire-and-forget: with offline persistence the
 * local cache (and every listener) updates instantly, while the returned promise
 * only resolves once the server acknowledges — which may be much later offline.
 * So the UI never awaits these; failures surface as a toast.
 */
import { collection, deleteDoc, doc, setDoc, writeBatch, type DocumentReference } from 'firebase/firestore';
import { getDb } from './firebase';
import { notifyError } from './notify';
import type { Baseline, DayRecord, Pause, Subject, TimetableVersion } from '../lib/attendance';
import type { Backup, Profile, TimetableBundle } from '../lib/io';
import type { DateStr } from '../lib/dates';

export type CollectionName = 'subjects' | 'timetables' | 'days' | 'pauses' | 'baselines';

const userRef = (uid: string) => doc(getDb(), 'users', uid);
const colRef = (uid: string, name: CollectionName) => collection(getDb(), 'users', uid, name);
const docRef = (uid: string, name: CollectionName, id: string) => doc(getDb(), 'users', uid, name, id);

function fire(p: Promise<unknown>) {
  p.catch(notifyError);
}

/** A fresh Firestore-style id (works offline). */
export function newId(uid: string, name: CollectionName = 'subjects'): string {
  return doc(colRef(uid, name)).id;
}

/** Replace whole top-level profile fields (e.g. electiveChoices) without touching others. */
export function saveProfile(uid: string, fields: Partial<Profile>) {
  fire(setDoc(userRef(uid), fields, { mergeFields: Object.keys(fields) }));
}

export function saveDay(uid: string, rec: DayRecord) {
  fire(setDoc(docRef(uid, 'days', rec.date), rec));
}
export function deleteDay(uid: string, date: DateStr) {
  fire(deleteDoc(docRef(uid, 'days', date)));
}

export function saveSubject(uid: string, s: Subject) {
  fire(setDoc(docRef(uid, 'subjects', s.id), s));
}
export function deleteSubject(uid: string, id: string) {
  fire(deleteDoc(docRef(uid, 'subjects', id)));
}

export function saveTimetable(uid: string, v: TimetableVersion) {
  fire(setDoc(docRef(uid, 'timetables', v.id), v));
}
export function deleteTimetable(uid: string, id: string) {
  fire(deleteDoc(docRef(uid, 'timetables', id)));
}

export function savePause(uid: string, p: Pause) {
  fire(setDoc(docRef(uid, 'pauses', p.id), p));
}
export function deletePause(uid: string, id: string) {
  fire(deleteDoc(docRef(uid, 'pauses', id)));
}

export function saveBaseline(uid: string, b: Baseline) {
  fire(setDoc(docRef(uid, 'baselines', b.id), b));
}
export function deleteBaseline(uid: string, id: string) {
  fire(deleteDoc(docRef(uid, 'baselines', id)));
}

// ───────────────────────────── Batched ops ─────────────────────────────

type Op = { kind: 'set'; ref: DocumentReference; data: object } | { kind: 'delete'; ref: DocumentReference };

/** Commit any number of operations in chunks (Firestore allows 500 per batch). */
function commitOps(ops: Op[]) {
  for (let i = 0; i < ops.length; i += 450) {
    const batch = writeBatch(getDb());
    for (const op of ops.slice(i, i + 450)) {
      if (op.kind === 'set') batch.set(op.ref, op.data);
      else batch.delete(op.ref);
    }
    fire(batch.commit());
  }
}

export function saveDays(uid: string, recs: DayRecord[]) {
  commitOps(recs.map((r) => ({ kind: 'set', ref: docRef(uid, 'days', r.date), data: r })));
}

/**
 * Import a shared timetable: upsert its subjects and add its versions. A version with
 * the same effective-from date as an existing one replaces it (dates must be unique).
 * `effectiveFrom: null` in the file means "from semester start" (`defaultFrom`).
 */
export function importTimetableBundle(
  uid: string,
  bundle: TimetableBundle,
  defaultFrom: DateStr,
  existing: readonly TimetableVersion[],
): TimetableVersion[] {
  const ops: Op[] = [];
  for (const s of bundle.subjects) ops.push({ kind: 'set', ref: docRef(uid, 'subjects', s.id), data: s });
  const added: TimetableVersion[] = [];
  for (const t of bundle.timetables) {
    const effectiveFrom = t.effectiveFrom ?? defaultFrom;
    for (const old of existing) {
      if (old.effectiveFrom === effectiveFrom) ops.push({ kind: 'delete', ref: docRef(uid, 'timetables', old.id) });
    }
    const v: TimetableVersion = { id: newId(uid, 'timetables'), effectiveFrom, slots: t.slots, ...(t.name ? { name: t.name } : {}) };
    added.push(v);
    ops.push({ kind: 'set', ref: docRef(uid, 'timetables', v.id), data: v });
  }
  commitOps(ops);
  return added;
}

export interface UserSnapshot {
  profile: Profile;
  subjects: Subject[];
  timetables: TimetableVersion[];
  days: DayRecord[];
  pauses: Pause[];
  baselines: Baseline[];
}

export function makeBackup(s: UserSnapshot): Backup {
  return {
    format: 'rset-attendance-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: s.profile,
    subjects: s.subjects,
    timetables: s.timetables,
    days: [...s.days].sort((a, b) => a.date.localeCompare(b.date)),
    pauses: s.pauses,
    baselines: s.baselines,
  };
}

/** Replace everything the user has with the contents of a backup. */
export function restoreBackup(uid: string, backup: Backup, current: UserSnapshot) {
  const ops: Op[] = [];
  // Delete only what the backup doesn't overwrite anyway.
  const del = (name: CollectionName, ids: string[], keep: string[]) =>
    ids.filter((id) => !keep.includes(id)).forEach((id) => ops.push({ kind: 'delete', ref: docRef(uid, name, id) }));
  const ids = <T,>(xs: T[], key: (x: T) => string) => xs.map(key);
  del('subjects', ids(current.subjects, (x) => x.id), ids(backup.subjects, (x) => x.id));
  del('timetables', ids(current.timetables, (x) => x.id), ids(backup.timetables, (x) => x.id));
  del('days', ids(current.days, (x) => x.date), ids(backup.days, (x) => x.date));
  del('pauses', ids(current.pauses, (x) => x.id), ids(backup.pauses, (x) => x.id));
  del('baselines', ids(current.baselines, (x) => x.id), ids(backup.baselines, (x) => x.id));
  const set = (name: CollectionName, id: string, data: object) => ops.push({ kind: 'set', ref: docRef(uid, name, id), data });
  backup.subjects.forEach((x) => set('subjects', x.id, x));
  backup.timetables.forEach((x) => set('timetables', x.id, x));
  backup.days.forEach((x) => set('days', x.date, x));
  backup.pauses.forEach((x) => set('pauses', x.id, x));
  backup.baselines.forEach((x) => set('baselines', x.id, x));
  ops.push({ kind: 'set', ref: userRef(uid), data: { ...backup.profile, onboarded: true } });
  commitOps(ops);
}

/**
 * Onboarding: write profile, subjects, the first timetable and the unconfirmed
 * placeholder days in one go. Setup is a fresh start, so anything left over in the
 * account from an earlier attempt (old day logs, pauses, baselines…) is removed;
 * otherwise a stale log could show up as already counted, e.g. for today.
 */
export function completeOnboarding(
  uid: string,
  profile: Profile,
  subjects: Subject[],
  timetables: TimetableVersion[],
  pendingDays: DayRecord[],
  leftovers: UserSnapshot,
) {
  const ops: Op[] = [];
  const drop = (name: CollectionName, ids: string[]) => ids.forEach((id) => ops.push({ kind: 'delete', ref: docRef(uid, name, id) }));
  drop('subjects', leftovers.subjects.map((x) => x.id).filter((id) => !subjects.some((s) => s.id === id)));
  drop('timetables', leftovers.timetables.map((x) => x.id));
  drop('days', leftovers.days.map((x) => x.date).filter((d) => !pendingDays.some((p) => p.date === d)));
  drop('pauses', leftovers.pauses.map((x) => x.id));
  drop('baselines', leftovers.baselines.map((x) => x.id));
  subjects.forEach((s) => ops.push({ kind: 'set', ref: docRef(uid, 'subjects', s.id), data: s }));
  timetables.forEach((t) => ops.push({ kind: 'set', ref: docRef(uid, 'timetables', t.id), data: t }));
  pendingDays.forEach((d) => ops.push({ kind: 'set', ref: docRef(uid, 'days', d.date), data: d }));
  ops.push({ kind: 'set', ref: userRef(uid), data: profile });
  commitOps(ops);
}
