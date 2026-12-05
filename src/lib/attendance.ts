/**
 * Pure, framework-free attendance logic. No React, no Firebase.
 *
 * Terminology
 *  - A = periods attended, H = periods actually held, c = cutoff (fraction).
 *  - A "window" is Internal 1, Internal 2 or the whole Semester.
 *  - Only *confirmed* days on or before today count. Pending (unconfirmed) days,
 *    holidays, cancelled periods and anything inside a pause never count.
 */
import { addDays, eachDay, maxDate, minDate, weekday, type DateStr } from './dates';

// ───────────────────────────── Types ─────────────────────────────

export type WindowKey = 'int1' | 'int2' | 'sem';
export const WINDOWS: readonly WindowKey[] = ['int1', 'int2', 'sem'];
export const WINDOW_LABEL: Record<WindowKey, string> = { int1: 'Internal 1', int2: 'Internal 2', sem: 'Semester' };
export const WINDOW_SHORT: Record<WindowKey, string> = { int1: 'Int1', int2: 'Int2', sem: 'Sem' };

/** Percentage points above the cutoff that still count as "Borderline". */
export const BORDERLINE_MARGIN = 2;

export interface Subject {
  id: string;
  code: string;
  name: string;
  short: string;
  color: string;
  /** Elective group this subject is an option of (e.g. "ELECTIVE_5"), or null for core subjects. */
  group: string | null;
  tracked: boolean;
}

export interface Slot {
  /** ISO weekday 1 = Mon … 7 = Sun */
  day: number;
  period: number;
  start: string; // "HH:MM"
  end: string;
  /** A subject id, or an elective-group placeholder such as "ELECTIVE_5". */
  subjectRef: string | null;
  /** "Counts as N periods" */
  weight: number;
}

export interface TimetableVersion {
  id: string;
  name?: string;
  effectiveFrom: DateStr;
  slots: Slot[];
}

export type EntryStatus = 'present' | 'absent' | 'cancelled';

export interface DayEntry {
  period: number;
  /** What the timetable said (subject id or group placeholder). null for extra periods. */
  scheduledRef: string | null;
  /** Set when the period was swapped to another subject, or for extra periods. null = as scheduled. */
  actualSubjectId: string | null;
  status: EntryStatus;
  weight: number;
  extra: boolean;
  start?: string;
  end?: string;
}

export interface DayRecord {
  date: DateStr;
  confirmed: boolean;
  holiday: boolean;
  /** ISO weekday whose timetable this date follows (e.g. a Saturday following Monday). */
  followsDay: number | null;
  entries: DayEntry[];
}

export interface Pause {
  id: string;
  from: DateStr;
  to: DateStr;
  label: string;
}

export interface Baseline {
  id: string;
  subjectId: string;
  window: WindowKey;
  asOfDate: DateStr;
  held: number;
  attended: number;
}

export interface Cutoffs {
  int1: number;
  int2: number;
  sem: number;
}

export interface Settings {
  cutoffs: Cutoffs;
  /** When true, a percentage is rounded to the nearest whole number before comparing (79.5 → 80). */
  rounding: boolean;
}

/**
 * Every date is optional and can be changed at any time. Nothing derived from these
 * dates is stored: windows are worked out from the day logs every time they are read.
 */
export interface Semester {
  /** null → the first logged day is used. */
  startDate: DateStr | null;
  /** Internal 1's last counted day. null → open-ended (every logged day belongs to it) and Internal 2 hasn't started. */
  internal1Date: DateStr | null;
  /**
   * Internal 2's first counted day, for when there is a gap (e.g. exam weeks) after Internal 1.
   * Days in the gap are paused automatically: nothing counts there. null → the day after Internal 1.
   */
  internal2StartDate: DateStr | null;
  /** Internal 2's last counted day. null → open-ended. */
  internal2Date: DateStr | null;
  /** null → the semester is open-ended. */
  semEndDate: DateStr | null;
}

export const EMPTY_SEMESTER: Semester = { startDate: null, internal1Date: null, internal2StartDate: null, internal2Date: null, semEndDate: null };

/** Keys of the three exam dates (everything except the start). */
export const EXAM_DATE_KEY: Record<WindowKey, keyof Semester> = { int1: 'internal1Date', int2: 'internal2Date', sem: 'semEndDate' };

/** Window name, flagging an unset exam date, e.g. "Internal 1 (date not set)". */
export function windowTitle(window: WindowKey, sem: Semester): string {
  return sem[EXAM_DATE_KEY[window]] ? WINDOW_LABEL[window] : `${WINDOW_LABEL[window]} (date not set)`;
}

export interface AttendanceData {
  semester: Semester;
  settings: Settings;
  electiveChoices: Record<string, string>;
  subjects: Subject[];
  timetables: TimetableVersion[];
  days: Record<DateStr, DayRecord>;
  pauses: Pause[];
  baselines: Baseline[];
}

export const DEFAULT_SETTINGS: Settings = { cutoffs: { int1: 80, int2: 80, sem: 75 }, rounding: false };

// ─────────────────────── Timetable resolution ───────────────────────

/** Resolve a slot's subjectRef (subject id or elective group) to a concrete subject id. */
export function resolveRef(
  ref: string | null,
  subjects: readonly Subject[],
  electiveChoices: Record<string, string>,
): string | null {
  if (!ref) return null;
  if (subjects.some((s) => s.id === ref)) return ref;
  const chosen = electiveChoices[ref];
  if (chosen && subjects.some((s) => s.id === chosen)) return chosen;
  return null;
}

/** True if `ref` names an elective group rather than a subject. */
export function isGroupRef(ref: string | null, subjects: readonly Subject[]): boolean {
  if (!ref) return false;
  return !subjects.some((s) => s.id === ref) && subjects.some((s) => s.group === ref);
}

/** Unique elective groups, in first-seen order. */
export function electiveGroups(subjects: readonly Subject[]): string[] {
  const out: string[] = [];
  for (const s of subjects) if (s.group && !out.includes(s.group)) out.push(s.group);
  return out;
}

/**
 * The latest timetable version whose effectiveFrom is on or before `date`.
 * Dates before every version use the earliest one (there is nothing else to go by),
 * so moving the semester start earlier never leaves days without a timetable.
 */
export function versionFor(date: DateStr, timetables: readonly TimetableVersion[]): TimetableVersion | null {
  let best: TimetableVersion | null = null;
  let earliest: TimetableVersion | null = null;
  for (const v of timetables) {
    if (v.effectiveFrom <= date && (!best || v.effectiveFrom > best.effectiveFrom)) best = v;
    if (!earliest || v.effectiveFrom < earliest.effectiveFrom) earliest = v;
  }
  return best ?? earliest;
}

/** Scheduled slots for a date (optionally following another weekday's timetable), sorted by period. */
export function slotsFor(
  date: DateStr,
  timetables: readonly TimetableVersion[],
  followsDay: number | null = null,
): Slot[] {
  const v = versionFor(date, timetables);
  if (!v) return [];
  const day = followsDay ?? weekday(date);
  return v.slots.filter((s) => s.day === day).sort((a, b) => a.period - b.period);
}

/** The pre-filled entries for a day: every scheduled period marked Present. */
export function defaultEntries(
  date: DateStr,
  timetables: readonly TimetableVersion[],
  followsDay: number | null = null,
): DayEntry[] {
  return slotsFor(date, timetables, followsDay).map((s) => ({
    period: s.period,
    scheduledRef: s.subjectRef,
    actualSubjectId: null,
    status: 'present' as const,
    weight: s.weight,
    extra: false,
    start: s.start,
    end: s.end,
  }));
}

/** Which subject a logged entry counts for (the swap target if swapped, else the resolved schedule). */
export function entrySubject(entry: DayEntry, data: Pick<AttendanceData, 'subjects' | 'electiveChoices'>): string | null {
  if (entry.actualSubjectId) return entry.actualSubjectId;
  return resolveRef(entry.scheduledRef, data.subjects, data.electiveChoices);
}

export function isSwapped(entry: DayEntry): boolean {
  return !entry.extra && entry.actualSubjectId !== null;
}

// ───────────────────────────── Windows ─────────────────────────────

/** `to: null` means the window is open-ended (its exam date isn't set yet). */
export interface DateRange {
  from: DateStr;
  to: DateStr | null;
}

type DatesAndDays = Pick<AttendanceData, 'semester' | 'days'>;

/** The semester start: the set date, otherwise the first logged day (null if nothing is logged). */
export function semesterStart(data: DatesAndDays): DateStr | null {
  if (data.semester.startDate) return data.semester.startDate;
  let first: DateStr | null = null;
  for (const d of Object.keys(data.days)) if (!first || d < first) first = d;
  return first;
}

/** Why a window has no date range at all. */
export type WindowGap = 'no-start' | 'no-int1';

export function windowGap(window: WindowKey, data: DatesAndDays): WindowGap | null {
  if (!semesterStart(data)) return 'no-start';
  if (window === 'int2' && !data.semester.internal1Date) return 'no-int1';
  return null;
}

/**
 * A window's dates, worked out from the current settings every time:
 *  - Internal 1: start → Internal 1 date (open-ended if unset)
 *  - Internal 2: its start date (default: day after Internal 1) → Internal 2 date
 *                (doesn't exist until Internal 1 is set)
 *  - Semester:   start → semester end (open-ended if unset)
 */
export function windowRange(window: WindowKey, data: DatesAndDays): DateRange | null {
  const start = semesterStart(data);
  if (!start) return null;
  const s = data.semester;
  switch (window) {
    case 'int1':
      return { from: start, to: s.internal1Date };
    case 'int2':
      if (!s.internal1Date) return null;
      return { from: internal2Start(s.internal1Date, s.internal2StartDate), to: s.internal2Date };
    case 'sem':
      return { from: start, to: s.semEndDate };
  }
}

/** A start date on or before Internal 1 makes no sense; fall back to the day after it. */
function internal2Start(internal1Date: DateStr, startDate: DateStr | null): DateStr {
  return startDate && startDate > internal1Date ? startDate : addDays(internal1Date, 1);
}

/** The window that matters right now: the first one that hasn't closed (unset dates never close). */
export function currentWindow(sem: Semester, today: DateStr): WindowKey {
  if (!sem.internal1Date || today <= sem.internal1Date) return 'int1';
  if (!sem.internal2Date || today <= sem.internal2Date) return 'int2';
  return 'sem';
}

/** True when any of the three exam dates is missing. */
export function examDatesMissing(sem: Semester): boolean {
  return !sem.internal1Date || !sem.internal2Date || !sem.semEndDate;
}

export function pauseOn(date: DateStr, pauses: readonly Pause[]): Pause | undefined {
  return pauses.find((p) => p.from <= date && date <= p.to);
}

/**
 * The automatic break between the internals: the days after Internal 1's last counted
 * day and before Internal 2's first counted day (only when that start date is set).
 * It behaves exactly like a pause, so nothing there counts or asks to be confirmed.
 */
export function examBreak(sem: Semester): Pause | null {
  if (!sem.internal1Date || !sem.internal2StartDate || sem.internal2StartDate <= addDays(sem.internal1Date, 1)) return null;
  return { id: 'exam-break', from: addDays(sem.internal1Date, 1), to: addDays(sem.internal2StartDate, -1), label: 'between Internal 1 and Internal 2' };
}

/** The pause covering a date: one the user added, or the automatic break between the internals. */
export function pauseFor(date: DateStr, data: Pick<AttendanceData, 'pauses' | 'semester'>): Pause | undefined {
  const p = pauseOn(date, data.pauses);
  if (p) return p;
  const b = examBreak(data.semester);
  return b && b.from <= date && date <= b.to ? b : undefined;
}

export function inSemester(date: DateStr, data: DatesAndDays): boolean {
  const start = semesterStart(data);
  if (!start || date < start) return false;
  return !data.semester.semEndDate || date <= data.semester.semEndDate;
}

// ─────────────────────────── Day states ───────────────────────────

export type DayState =
  | 'outside' // outside the semester
  | 'paused' // inside a pause: nothing counts
  | 'holiday' // confirmed holiday
  | 'confirmed' // confirmed working day
  | 'noclass' // nothing scheduled (e.g. Sunday) and nothing logged
  | 'pending' // past working day not yet confirmed
  | 'upcoming'; // today or future, not yet confirmed

export function dayState(date: DateStr, data: AttendanceData, today: DateStr): DayState {
  if (!inSemester(date, data)) return 'outside';
  if (pauseFor(date, data)) return 'paused';
  const rec = data.days[date];
  if (rec?.holiday) return 'holiday';
  if (rec?.confirmed) return 'confirmed';
  const hasPeriods = rec && rec.entries.length > 0 ? true : slotsFor(date, data.timetables, rec?.followsDay ?? null).length > 0;
  if (!hasPeriods) return 'noclass';
  return date < today ? 'pending' : 'upcoming';
}

/** Past working days (before today) inside the semester that haven't been confirmed. */
export function pendingDays(data: AttendanceData, today: DateStr): DateStr[] {
  const start = semesterStart(data);
  if (!start) return [];
  const yesterday = addDays(today, -1);
  const end = data.semester.semEndDate ? minDate(yesterday, data.semester.semEndDate) : yesterday;
  return eachDay(start, end).filter((d) => dayState(d, data, today) === 'pending');
}

/**
 * Unconfirmed placeholder records for every past working day since the start that has
 * no record yet, pre-filled from the timetable. Used once on first setup so the
 * review screen has something to work through.
 */
export function pendingPlaceholders(data: AttendanceData, today: DateStr): DayRecord[] {
  return pendingDays(data, today)
    .filter((d) => !data.days[d])
    .map((date) => ({ date, confirmed: false, holiday: false, followsDay: null, entries: defaultEntries(date, data.timetables) }));
}

/** Does this date's log count towards stats? */
export function isCountedDay(date: DateStr, data: AttendanceData, today: DateStr): boolean {
  const rec = data.days[date];
  return !!rec && rec.confirmed && !rec.holiday && date <= today && inSemester(date, data) && !pauseFor(date, data);
}

// ───────────────────────────── Tallying ─────────────────────────────

/** The baseline in effect for a subject × window: the one with the latest asOfDate. */
export function activeBaseline(
  baselines: readonly Baseline[],
  subjectId: string,
  window: WindowKey,
): Baseline | null {
  let best: Baseline | null = null;
  for (const b of baselines) {
    if (b.subjectId === subjectId && b.window === window && (!best || b.asOfDate > best.asOfDate)) best = b;
  }
  return best;
}

export interface Tally {
  attended: number;
  held: number;
  baseline: Baseline | null;
}

/**
 * A and H for one subject in one window. With a portal baseline "as of D", the
 * baseline numbers are used and only logs strictly after D are added. Baselines
 * also cover attendance from before the semester start (logs before it never count).
 */
export function tally(data: AttendanceData, subjectId: string, window: WindowKey, today: DateStr): Tally {
  const range = windowRange(window, data);
  const baseline = activeBaseline(data.baselines, subjectId, window);
  let attended = baseline ? baseline.attended : 0;
  let held = baseline ? baseline.held : 0;
  if (!range) return { attended, held, baseline };
  const from = baseline ? maxDate(range.from, addDays(baseline.asOfDate, 1)) : range.from;
  const to = range.to ? minDate(range.to, today) : today;

  for (const date of Object.keys(data.days)) {
    if (date < from || date > to) continue;
    if (!isCountedDay(date, data, today)) continue;
    for (const e of data.days[date].entries) {
      if (e.status === 'cancelled') continue;
      if (entrySubject(e, data) !== subjectId) continue;
      held += e.weight;
      if (e.status === 'present') attended += e.weight;
    }
  }
  return { attended, held, baseline };
}

/**
 * R: periods of `subjectId` still expected from `fromDate` to the window's end,
 * excluding pauses. Uses a saved day record when there is one (a holiday marked
 * in advance, or a planned day with cancellations), otherwise the timetable.
 */
export function remainingPeriods(data: AttendanceData, subjectId: string, window: WindowKey, fromDate: DateStr): number {
  const range = windowRange(window, data);
  if (!range?.to) return 0; // open-ended: no end to count towards
  let r = 0;
  for (const date of eachDay(maxDate(fromDate, range.from), range.to)) {
    if (pauseFor(date, data)) continue;
    const rec = data.days[date];
    if (rec?.holiday) continue;
    if (rec && (rec.confirmed || rec.entries.length > 0)) {
      for (const e of rec.entries) {
        if (e.status !== 'cancelled' && entrySubject(e, data) === subjectId) r += e.weight;
      }
    } else {
      for (const s of slotsFor(date, data.timetables, rec?.followsDay ?? null)) {
        if (resolveRef(s.subjectRef, data.subjects, data.electiveChoices) === subjectId) r += s.weight;
      }
    }
  }
  return r;
}

// ─────────────────────────── Calculations ───────────────────────────

const EPS = 1e-9;

/**
 * The cutoff (in %) actually compared against. With rounding on, a percentage
 * passes when Math.round(pct) >= cutoff, i.e. pct >= ceil(cutoff) − 0.5.
 */
export function effectiveCutoff(cutoffPct: number, rounding: boolean): number {
  return rounding ? Math.ceil(cutoffPct - EPS) - 0.5 : cutoffPct;
}

export function meetsCutoff(attended: number, held: number, cutoffPct: number, rounding: boolean): boolean {
  if (held <= 0) return true;
  return 100 * attended + EPS >= effectiveCutoff(cutoffPct, rounding) * held;
}

export type Status = 'safe' | 'borderline' | 'short' | 'nodata';

export interface Stats {
  /** Exact percentage, or null when nothing has been held (show "—"). */
  pct: number | null;
  /** The value compared with the cutoff and shown to the user (rounded if rounding is on). */
  displayPct: number | null;
  status: Status;
  meets: boolean;
  /** Periods you can still miss and stay at or above the cutoff (null when below the cutoff). */
  canMiss: number | null;
  /** Periods you must attend in a row to get back to the cutoff (null when at/above it). */
  mustAttend: number | null;
}

export function computeStats(attended: number, held: number, cutoffPct: number, rounding: boolean): Stats {
  const e = effectiveCutoff(cutoffPct, rounding);
  const pct = held > 0 ? (100 * attended) / held : null;
  const displayPct = pct === null ? null : rounding ? Math.round(pct + EPS) : pct;
  const meets = meetsCutoff(attended, held, cutoffPct, rounding);

  let status: Status;
  if (pct === null) status = 'nodata';
  else if (!meets) status = 'short';
  else if ((displayPct as number) + EPS < cutoffPct + BORDERLINE_MARGIN) status = 'borderline';
  else status = 'safe';

  let canMiss: number | null = null;
  let mustAttend: number | null = null;
  if (meets) {
    // floor(A / c − H), written as floor((100A − e·H) / e) to avoid float drift.
    canMiss = e <= 0 ? Infinity : Math.floor((100 * attended - e * held) / e + EPS);
  } else {
    // ceil((c·H − A) / (1 − c))
    mustAttend = e >= 100 ? Infinity : Math.ceil((e * held - 100 * attended) / (100 - e) - EPS);
  }
  return { pct, displayPct, status, meets, canMiss, mustAttend };
}

export interface Projection {
  /** R: scheduled periods left in the window. */
  remaining: number;
  /** floor(A + R − c·(H + R)); negative means the cutoff can't be reached. */
  maxMiss: number;
  reachable: boolean;
  /** True when you could skip every remaining period and still make it. */
  canMissAll: boolean;
}

export function projection(
  attended: number,
  held: number,
  remaining: number,
  cutoffPct: number,
  rounding: boolean,
): Projection {
  const e = effectiveCutoff(cutoffPct, rounding);
  const maxMiss = Math.floor((100 * (attended + remaining) - e * (held + remaining)) / 100 + EPS);
  return { remaining, maxMiss, reachable: maxMiss >= 0, canMissAll: maxMiss >= remaining };
}

// ───────────────────────────── Reports ─────────────────────────────

export interface WindowReport {
  window: WindowKey;
  /** null when the window doesn't exist yet (see `gap`). */
  range: DateRange | null;
  gap: WindowGap | null;
  /** The window's exam date is set (otherwise it is open-ended and has no projection). */
  dateSet: boolean;
  cutoff: number;
  closed: boolean;
  notStarted: boolean;
  attended: number;
  held: number;
  baseline: Baseline | null;
  stats: Stats;
  /** Only for open windows with an exam date. */
  projection: Projection | null;
  /** Final verdict for closed windows (null if nothing was held). */
  eligible: boolean | null;
}

/**
 * Where the projection starts counting remaining periods: tomorrow, or today
 * if today hasn't been confirmed yet (so today's periods aren't lost).
 */
export function projectionStart(data: AttendanceData, today: DateStr): DateStr {
  return data.days[today]?.confirmed ? addDays(today, 1) : today;
}

export function windowReport(
  data: AttendanceData,
  subjectId: string,
  window: WindowKey,
  today: DateStr,
  projectionFrom: DateStr = projectionStart(data, today),
): WindowReport {
  const range = windowRange(window, data);
  const cutoff = data.settings.cutoffs[window];
  const { attended, held, baseline } = tally(data, subjectId, window, today);
  const stats = computeStats(attended, held, cutoff, data.settings.rounding);
  const closed = !!range?.to && today > range.to;
  const proj =
    range?.to && !closed
      ? projection(attended, held, remainingPeriods(data, subjectId, window, projectionFrom), cutoff, data.settings.rounding)
      : null;
  return {
    window,
    range,
    gap: windowGap(window, data),
    dateSet: !!data.semester[EXAM_DATE_KEY[window]],
    cutoff,
    closed,
    notStarted: !range || today < range.from,
    attended,
    held,
    baseline,
    stats,
    projection: proj,
    eligible: held > 0 ? stats.meets : null,
  };
}

export interface SubjectReport {
  subject: Subject;
  windows: Record<WindowKey, WindowReport>;
}

/** Subjects that matter for a user: tracked, and either core or the chosen option of their group. */
export function relevantSubjects(data: AttendanceData): Subject[] {
  return data.subjects.filter((s) => s.tracked && (!s.group || data.electiveChoices[s.group] === s.id));
}

export function buildReports(data: AttendanceData, today: DateStr): SubjectReport[] {
  const from = projectionStart(data, today);
  return relevantSubjects(data).map((subject) => ({
    subject,
    windows: {
      int1: windowReport(data, subject.id, 'int1', today, from),
      int2: windowReport(data, subject.id, 'int2', today, from),
      sem: windowReport(data, subject.id, 'sem', today, from),
    },
  }));
}

/** Per window: true if every subject with data meets the cutoff, false if any is short, null if no data. */
export function eligibilitySummary(reports: readonly SubjectReport[]): Record<WindowKey, boolean | null> {
  const out = {} as Record<WindowKey, boolean | null>;
  for (const w of WINDOWS) {
    const withData = reports.filter((r) => r.windows[w].held > 0);
    out[w] = withData.length === 0 ? null : withData.every((r) => r.windows[w].stats.meets);
  }
  return out;
}

// ───────────────────────────── Overall trend ─────────────────────────────

export interface TrendPoint {
  date: DateStr;
  attended: number;
  held: number;
  /** null until something has been held. */
  pct: number | null;
}

/** All tracked subjects added together, as of `at` (portal baselines included). */
export function overallTally(data: AttendanceData, window: WindowKey, at: DateStr): { attended: number; held: number } {
  let attended = 0;
  let held = 0;
  for (const s of relevantSubjects(data)) {
    const t = tally(data, s.id, window, at);
    attended += t.attended;
    held += t.held;
  }
  return { attended, held };
}

/**
 * How the overall percentage for a window moved: one point per week from the window's
 * start up to today (or its end), plus the latest day. Only for display: eligibility is
 * always judged per subject.
 */
export function overallTrend(data: AttendanceData, window: WindowKey, today: DateStr): TrendPoint[] {
  const range = windowRange(window, data);
  if (!range) return [];
  const last = range.to ? minDate(range.to, today) : today;
  if (last < range.from) return [];
  const dates: DateStr[] = [];
  for (let d = range.from; d < last; d = addDays(d, 7)) dates.push(d);
  dates.push(last);
  return dates.map((date) => {
    const t = overallTally(data, window, date);
    return { date, ...t, pct: t.held > 0 ? (t.attended / t.held) * 100 : null };
  });
}
