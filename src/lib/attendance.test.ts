import { describe, expect, it } from 'vitest';
import {
  activeBaseline,
  examDatesMissing,
  pendingPlaceholders,
  semesterStart,
  windowTitle,
  EMPTY_SEMESTER,
  buildReports,
  computeStats,
  currentWindow,
  dayState,
  defaultEntries,
  effectiveCutoff,
  eligibilitySummary,
  entrySubject,
  isGroupRef,
  meetsCutoff,
  pendingDays,
  projection,
  projectionStart,
  relevantSubjects,
  remainingPeriods,
  overallTrend,
  overallTally,
  resolveRef,
  slotsFor,
  tally,
  versionFor,
  windowRange,
  windowReport,
  DEFAULT_SETTINGS,
  type AttendanceData,
  type DayEntry,
  type DayRecord,
  type Slot,
  type Subject,
  type TimetableVersion,
} from './attendance';
import { eachDay, weekday } from './dates';

// ───────────────────────────── Fixtures ─────────────────────────────
// Semester: Mon 5 Jan 2026 → Fri 13 Feb 2026. Internal 1 on Fri 16 Jan, Internal 2 on Fri 30 Jan.
// Timetable Mon–Fri: P1 math, P2 phy, P3 elective group "EL". Wednesday also has P4 math counting as 2.
// Per week: math 7, phy 5, chosen elective 5.

const subjects: Subject[] = [
  { id: 'math', code: 'MA101', name: 'Maths', short: 'Math', color: '#f00', group: null, tracked: true },
  { id: 'phy', code: 'PH101', name: 'Physics', short: 'Phy', color: '#0f0', group: null, tracked: true },
  { id: 'el-a', code: 'EL1', name: 'Elective A', short: 'ElA', color: '#00f', group: 'EL', tracked: true },
  { id: 'el-b', code: 'EL2', name: 'Elective B', short: 'ElB', color: '#0ff', group: 'EL', tracked: true },
  { id: 'act', code: 'ACT', name: 'Activity', short: 'Act', color: '#999', group: null, tracked: false },
];

function weekSlots(): Slot[] {
  const slots: Slot[] = [];
  for (let day = 1; day <= 5; day++) {
    slots.push({ day, period: 1, start: '08:30', end: '09:30', subjectRef: 'math', weight: 1 });
    slots.push({ day, period: 2, start: '09:30', end: '10:30', subjectRef: 'phy', weight: 1 });
    slots.push({ day, period: 3, start: '11:00', end: '12:00', subjectRef: 'EL', weight: 1 });
  }
  slots.push({ day: 3, period: 4, start: '12:00', end: '14:00', subjectRef: 'math', weight: 2 });
  return slots;
}

const v1: TimetableVersion = { id: 'v1', effectiveFrom: '2026-01-05', slots: weekSlots() };

function makeData(over: Partial<AttendanceData> = {}): AttendanceData {
  return {
    semester: { startDate: '2026-01-05', internal1Date: '2026-01-16', internal2StartDate: null, internal2Date: '2026-01-30', semEndDate: '2026-02-13' },
    settings: structuredClone(DEFAULT_SETTINGS),
    electiveChoices: { EL: 'el-a' },
    subjects,
    timetables: [v1],
    days: {},
    pauses: [],
    baselines: [],
    ...over,
  };
}

/** A confirmed day, every period as per timetable, optionally edited. */
function confirmed(data: AttendanceData, date: string, edit?: (e: DayEntry[]) => void, followsDay: number | null = null): DayRecord {
  const entries = defaultEntries(date, data.timetables, followsDay);
  edit?.(entries);
  return { date, confirmed: true, holiday: false, followsDay, entries };
}

/** Confirm every weekday in [from, to] as per timetable (all present). */
function confirmRange(data: AttendanceData, from: string, to: string): AttendanceData {
  const days = { ...data.days };
  for (const d of eachDay(from, to)) if (weekday(d) <= 5) days[d] = confirmed(data, d);
  return { ...data, days };
}

// ───────────────────────────── Core formulas ─────────────────────────────

describe('computeStats', () => {
  it('shows no percentage when nothing has been held (H = 0)', () => {
    const s = computeStats(0, 0, 80, false);
    expect(s.pct).toBeNull();
    expect(s.displayPct).toBeNull();
    expect(s.status).toBe('nodata');
    expect(s.mustAttend).toBeNull();
  });

  it('exactly on the cutoff is not short: borderline, can miss 0', () => {
    const s = computeStats(8, 10, 80, false);
    expect(s.pct).toBe(80);
    expect(s.meets).toBe(true);
    expect(s.status).toBe('borderline');
    expect(s.canMiss).toBe(0);
    expect(s.mustAttend).toBeNull();
  });

  it('exactly on a 75% cutoff', () => {
    const s = computeStats(3, 4, 75, false);
    expect(s.meets).toBe(true);
    expect(s.canMiss).toBe(0);
  });

  it('can miss = floor(A / c − H) when above the cutoff', () => {
    expect(computeStats(9, 10, 80, false).canMiss).toBe(1); // floor(11.25 − 10)
    expect(computeStats(40, 40, 80, false).canMiss).toBe(10); // 40/50 = 80%
    expect(computeStats(30, 36, 75, false).canMiss).toBe(4); // floor(40 − 36)
  });

  it('must attend = ceil((c·H − A) / (1 − c)) when below the cutoff', () => {
    const s = computeStats(7, 10, 80, false);
    expect(s.status).toBe('short');
    expect(s.canMiss).toBeNull();
    expect(s.mustAttend).toBe(5); // 12/15 = 80%
    expect(computeStats(0, 1, 75, false).mustAttend).toBe(3); // 3/4
  });

  it('borderline is [cutoff, cutoff + 2); safe from cutoff + 2', () => {
    expect(computeStats(81, 100, 80, false).status).toBe('borderline');
    expect(computeStats(8199, 10000, 80, false).status).toBe('borderline');
    expect(computeStats(82, 100, 80, false).status).toBe('safe');
    expect(computeStats(79, 100, 80, false).status).toBe('short');
  });

  it('compares the exact value by default: 79.5% is short', () => {
    const s = computeStats(159, 200, 80, false);
    expect(s.pct).toBe(79.5);
    expect(s.status).toBe('short');
    expect(s.mustAttend).toBe(5); // 164/205 = 80%
  });

  it('with rounding on, 79.5% rounds to 80% and passes', () => {
    const s = computeStats(159, 200, 80, true);
    expect(s.displayPct).toBe(80);
    expect(s.meets).toBe(true);
    expect(s.status).toBe('borderline');
    expect(s.canMiss).toBe(0);
  });

  it('with rounding on, 79.4% still fails and must-attend targets 79.5%', () => {
    const s = computeStats(397, 500, 80, true);
    expect(s.displayPct).toBe(79);
    expect(s.meets).toBe(false);
    expect(s.mustAttend).toBe(3); // 400/503 = 79.52% → 80
  });

  it('handles extreme cutoffs', () => {
    expect(computeStats(5, 10, 100, false).mustAttend).toBe(Infinity);
    expect(computeStats(0, 10, 0, false).canMiss).toBe(Infinity);
    expect(computeStats(10, 10, 100, false).canMiss).toBe(0);
  });

  it('effectiveCutoff: rounding lowers the bar by half a point', () => {
    expect(effectiveCutoff(80, false)).toBe(80);
    expect(effectiveCutoff(80, true)).toBe(79.5);
    expect(effectiveCutoff(77.5, true)).toBe(77.5); // round(pct) ≥ 77.5 ⇔ round(pct) ≥ 78 ⇔ pct ≥ 77.5
  });
});

describe('projection', () => {
  it('max more periods you can miss = floor(A + R − c·(H + R))', () => {
    const p = projection(8, 10, 10, 80, false);
    expect(p.maxMiss).toBe(2); // floor(18 − 16)
    expect(p.reachable).toBe(true);
    expect(p.canMissAll).toBe(false);
  });

  it('negative means the cutoff cannot be reached even with full attendance', () => {
    const p = projection(5, 10, 5, 80, false);
    expect(p.maxMiss).toBe(-2); // floor(10 − 12)
    expect(p.reachable).toBe(false);
  });

  it('works when nothing has been held yet (H = 0)', () => {
    expect(projection(0, 0, 10, 80, false).maxMiss).toBe(2);
    expect(projection(0, 0, 0, 80, false).maxMiss).toBe(0);
  });

  it('flags when you could miss every remaining period', () => {
    expect(projection(10, 10, 1, 75, false).canMissAll).toBe(true);
  });

  it('exactly reachable on the cutoff', () => {
    expect(projection(0, 1, 4, 80, false).maxMiss).toBe(0); // 4/5 = 80%
  });
});

describe('formulas agree with brute force', () => {
  const cutoffs = [75, 80, 77.5, 66];
  for (const rounding of [false, true]) {
    for (const cut of cutoffs) {
      it(`cutoff ${cut}%, rounding ${rounding}`, () => {
        for (let H = 1; H <= 60; H++) {
          for (let A = 0; A <= H; A++) {
            const s = computeStats(A, H, cut, rounding);
            expect(s.meets).toBe(meetsCutoff(A, H, cut, rounding));
            if (s.meets) {
              const k = s.canMiss as number;
              expect(meetsCutoff(A, H + k, cut, rounding)).toBe(true);
              expect(meetsCutoff(A, H + k + 1, cut, rounding)).toBe(false);
            } else {
              const m = s.mustAttend as number;
              expect(meetsCutoff(A + m, H + m, cut, rounding)).toBe(true);
              expect(meetsCutoff(A + m - 1, H + m - 1, cut, rounding)).toBe(false);
            }
            for (const R of [0, 1, 7, 20]) {
              const p = projection(A, H, R, cut, rounding);
              if (p.maxMiss >= 0 && p.maxMiss <= R) {
                expect(meetsCutoff(A + R - p.maxMiss, H + R, cut, rounding)).toBe(true);
                if (p.maxMiss < R) expect(meetsCutoff(A + R - p.maxMiss - 1, H + R, cut, rounding)).toBe(false);
              }
              if (p.maxMiss < 0) expect(meetsCutoff(A + R, H + R, cut, rounding)).toBe(false);
            }
          }
        }
      });
    }
  }
});

// ───────────────────────────── Timetable ─────────────────────────────

describe('timetable resolution', () => {
  it('resolves elective placeholders through the user’s choice', () => {
    expect(resolveRef('EL', subjects, { EL: 'el-b' })).toBe('el-b');
    expect(resolveRef('EL', subjects, {})).toBeNull();
    expect(resolveRef('math', subjects, {})).toBe('math');
    expect(resolveRef('nope', subjects, {})).toBeNull();
    expect(isGroupRef('EL', subjects)).toBe(true);
    expect(isGroupRef('math', subjects)).toBe(false);
  });

  it('uses the latest version effective on or before the date', () => {
    const v2: TimetableVersion = { id: 'v2', effectiveFrom: '2026-01-19', slots: [] };
    const v3: TimetableVersion = { id: 'v3', effectiveFrom: '2026-02-02', slots: [] };
    const tts = [v3, v1, v2];
    expect(versionFor('2026-01-04', tts)?.id).toBe('v1'); // before every version → the earliest one
    expect(versionFor('2026-01-04', [])).toBeNull();
    expect(versionFor('2026-01-05', tts)?.id).toBe('v1');
    expect(versionFor('2026-01-18', tts)?.id).toBe('v1');
    expect(versionFor('2026-01-19', tts)?.id).toBe('v2');
    expect(versionFor('2026-03-01', tts)?.id).toBe('v3');
  });

  it('slots are sorted by period and a day can follow another weekday', () => {
    expect(slotsFor('2026-01-07', [v1]).map((s) => s.period)).toEqual([1, 2, 3, 4]); // Wed
    expect(slotsFor('2026-01-10', [v1])).toEqual([]); // Saturday
    expect(slotsFor('2026-01-10', [v1], 3).map((s) => s.period)).toEqual([1, 2, 3, 4]); // Sat follows Wed
  });

  it('default entries are all Present and carry weight', () => {
    const e = defaultEntries('2026-01-07', [v1]);
    expect(e.every((x) => x.status === 'present' && x.actualSubjectId === null && !x.extra)).toBe(true);
    expect(e.find((x) => x.period === 4)?.weight).toBe(2);
  });

  it('a new timetable version never rewrites already-logged days', () => {
    let data = makeData();
    data = confirmRange(data, '2026-01-05', '2026-01-05'); // Monday under v1
    const v2: TimetableVersion = {
      id: 'v2',
      effectiveFrom: '2026-01-05',
      slots: weekSlots().map((s) => (s.subjectRef === 'math' ? { ...s, subjectRef: 'phy' } : s)),
    };
    // Even if the old version is deleted and replaced from the same date.
    data = { ...data, timetables: [v2] };
    expect(tally(data, 'math', 'sem', '2026-01-05').held).toBe(1);
    expect(defaultEntries('2026-01-12', data.timetables)[0].scheduledRef).toBe('phy');
  });
});

// ───────────────────────────── Windows ─────────────────────────────

describe('windows', () => {
  const data = makeData();
  const sem = data.semester;
  it('internal 2 starts the day after internal 1', () => {
    expect(windowRange('int1', data)).toEqual({ from: '2026-01-05', to: '2026-01-16' });
    expect(windowRange('int2', data)).toEqual({ from: '2026-01-17', to: '2026-01-30' });
    expect(windowRange('sem', data)).toEqual({ from: '2026-01-05', to: '2026-02-13' });
  });

  it('current window is the first one not yet closed', () => {
    expect(currentWindow(sem, '2026-01-05')).toBe('int1');
    expect(currentWindow(sem, '2026-01-16')).toBe('int1');
    expect(currentWindow(sem, '2026-01-17')).toBe('int2');
    expect(currentWindow(sem, '2026-01-31')).toBe('sem');
  });
});

// ───────────────────────────── Tallying ─────────────────────────────

describe('tally', () => {
  it('counts confirmed days per window; int2 only counts its own periods', () => {
    const data = confirmRange(makeData(), '2026-01-05', '2026-01-30');
    const today = '2026-01-31';
    expect(tally(data, 'math', 'int1', today)).toMatchObject({ attended: 14, held: 14 });
    expect(tally(data, 'math', 'int2', today)).toMatchObject({ attended: 14, held: 14 });
    expect(tally(data, 'math', 'sem', today)).toMatchObject({ attended: 28, held: 28 });
    expect(tally(data, 'phy', 'sem', today)).toMatchObject({ attended: 20, held: 20 });
    expect(tally(data, 'el-a', 'sem', today).held).toBe(20);
    expect(tally(data, 'el-b', 'sem', today).held).toBe(0);
  });

  it('ignores pending (unconfirmed) days, holidays and cancelled periods', () => {
    let data = makeData();
    data.days['2026-01-05'] = confirmed(data, '2026-01-05', (e) => {
      e[0].status = 'cancelled'; // math cancelled
      e[1].status = 'absent'; // phy absent
    });
    data.days['2026-01-06'] = { ...confirmed(data, '2026-01-06'), holiday: true };
    data.days['2026-01-07'] = { ...confirmed(data, '2026-01-07'), confirmed: false }; // draft only
    // 8 Jan has no record at all → pending
    data = { ...data };
    const today = '2026-01-08';
    expect(tally(data, 'math', 'int1', today)).toMatchObject({ attended: 0, held: 0 });
    expect(tally(data, 'phy', 'int1', today)).toMatchObject({ attended: 0, held: 1 });
    expect(tally(data, 'el-a', 'int1', today)).toMatchObject({ attended: 1, held: 1 });
  });

  it('weights: a period that counts as 2 adds 2 to held (and attended when present)', () => {
    const data = makeData();
    data.days['2026-01-07'] = confirmed(data, '2026-01-07', (e) => {
      e.find((x) => x.period === 4)!.status = 'absent';
    });
    expect(tally(data, 'math', 'sem', '2026-01-07')).toMatchObject({ attended: 1, held: 3 });
  });

  it('swapped periods count for the subject that actually took them', () => {
    const data = makeData();
    data.days['2026-01-05'] = confirmed(data, '2026-01-05', (e) => {
      e[0].status = 'absent'; // math absent
      e[2].actualSubjectId = 'phy'; // EL period taken by the physics teacher
      e[2].status = 'present';
    });
    const today = '2026-01-05';
    expect(tally(data, 'phy', 'int1', today)).toMatchObject({ attended: 2, held: 2 });
    expect(tally(data, 'el-a', 'int1', today)).toMatchObject({ attended: 0, held: 0 });
    expect(tally(data, 'math', 'int1', today)).toMatchObject({ attended: 0, held: 1 });
  });

  it('a swapped period marked absent still counts as held for the new subject', () => {
    const data = makeData();
    data.days['2026-01-05'] = confirmed(data, '2026-01-05', (e) => {
      e[0].actualSubjectId = 'el-a';
      e[0].status = 'absent';
    });
    expect(tally(data, 'el-a', 'sem', '2026-01-05')).toMatchObject({ attended: 1, held: 2 });
    expect(tally(data, 'math', 'sem', '2026-01-05').held).toBe(0);
  });

  it('extra periods are counted', () => {
    const data = makeData();
    data.days['2026-01-10'] = {
      date: '2026-01-10', // Saturday
      confirmed: true,
      holiday: false,
      followsDay: null,
      entries: [{ period: 1, scheduledRef: null, actualSubjectId: 'math', status: 'present', weight: 1, extra: true }],
    };
    expect(tally(data, 'math', 'sem', '2026-01-10')).toMatchObject({ attended: 1, held: 1 });
  });

  it('unswapped elective periods follow the current elective choice', () => {
    const data = confirmRange(makeData(), '2026-01-05', '2026-01-05');
    expect(tally(data, 'el-a', 'sem', '2026-01-05').held).toBe(1);
    const changed = { ...data, electiveChoices: { EL: 'el-b' } };
    expect(tally(changed, 'el-a', 'sem', '2026-01-05').held).toBe(0);
    expect(tally(changed, 'el-b', 'sem', '2026-01-05').held).toBe(1);
  });

  it('days after today are never counted, even if confirmed', () => {
    const data = confirmRange(makeData(), '2026-01-05', '2026-01-09');
    expect(tally(data, 'phy', 'sem', '2026-01-07').held).toBe(3);
  });

  it('days outside the semester are never counted', () => {
    let data = makeData();
    data.days['2026-01-02'] = confirmed(data, '2026-01-02', undefined, 1);
    data = confirmRange(data, '2026-02-16', '2026-02-16');
    expect(tally(data, 'phy', 'sem', '2026-03-01').held).toBe(0);
  });

  it('a Saturday following Monday’s timetable counts once confirmed', () => {
    const data = makeData();
    data.days['2026-01-10'] = confirmed(data, '2026-01-10', undefined, 1);
    expect(tally(data, 'el-a', 'sem', '2026-01-10').held).toBe(1);
  });
});

describe('pauses', () => {
  // Pause spans the Internal 1 → Internal 2 boundary: Thu 15 Jan → Tue 20 Jan.
  const base = makeData({ pauses: [{ id: 'p', from: '2026-01-15', to: '2026-01-20', label: 'Exam week' }] });
  const data = confirmRange(base, '2026-01-05', '2026-01-30');
  const today = '2026-01-31';

  it('excludes paused days from Internal 1 (15, 16 Jan)', () => {
    // 5–9 and 12–14 Jan: 8 days. Math: 8 P1 + two Wednesdays × 2.
    expect(tally(data, 'phy', 'int1', today).held).toBe(8);
    expect(tally(data, 'math', 'int1', today).held).toBe(12);
  });

  it('excludes paused days from Internal 2 (19, 20 Jan)', () => {
    // 21–23 and 26–30 Jan: 8 days.
    expect(tally(data, 'phy', 'int2', today).held).toBe(8);
    expect(tally(data, 'math', 'int2', today).held).toBe(12);
  });

  it('excludes paused days from the semester', () => {
    expect(tally(data, 'phy', 'sem', today).held).toBe(16);
  });

  it('paused days are never pending and show as paused', () => {
    expect(pendingDays(base, '2026-01-21')).not.toContain('2026-01-15');
    expect(dayState('2026-01-15', base, '2026-01-21')).toBe('paused');
  });

  it('paused days are excluded from remaining periods', () => {
    expect(remainingPeriods(base, 'phy', 'int1', '2026-01-15')).toBe(0);
    expect(remainingPeriods(base, 'phy', 'int2', '2026-01-15')).toBe(8);
  });
});

describe('baselines (portal sync)', () => {
  const data0 = confirmRange(makeData(), '2026-01-05', '2026-01-16');
  const today = '2026-01-16';

  it('uses the baseline plus only logs after the as-of date', () => {
    const data = { ...data0, baselines: [{ id: 'b1', subjectId: 'phy', window: 'sem' as const, asOfDate: '2026-01-09', held: 10, attended: 6 }] };
    // Logs after 9 Jan: 12–16 Jan → 5 phy periods, all present.
    expect(tally(data, 'phy', 'sem', today)).toMatchObject({ attended: 11, held: 15 });
  });

  it('only affects that subject and window', () => {
    const data = { ...data0, baselines: [{ id: 'b1', subjectId: 'phy', window: 'sem' as const, asOfDate: '2026-01-09', held: 10, attended: 6 }] };
    expect(tally(data, 'phy', 'int1', today)).toMatchObject({ attended: 10, held: 10, baseline: null });
    expect(tally(data, 'math', 'sem', today)).toMatchObject({ attended: 14, held: 14 });
  });

  it('the latest as-of date wins when there are several', () => {
    const data = {
      ...data0,
      baselines: [
        { id: 'b2', subjectId: 'phy', window: 'sem' as const, asOfDate: '2026-01-14', held: 20, attended: 12 },
        { id: 'b1', subjectId: 'phy', window: 'sem' as const, asOfDate: '2026-01-09', held: 10, attended: 6 },
      ],
    };
    expect(activeBaseline(data.baselines, 'phy', 'sem')?.id).toBe('b2');
    expect(tally(data, 'phy', 'sem', today)).toMatchObject({ attended: 14, held: 22 });
  });

  it('a baseline dated before the window starts still only adds in-window logs', () => {
    const data = {
      ...confirmRange(makeData(), '2026-01-05', '2026-01-20'),
      baselines: [{ id: 'b', subjectId: 'phy', window: 'int2' as const, asOfDate: '2026-01-10', held: 3, attended: 2 }],
    };
    expect(tally(data, 'phy', 'int2', '2026-01-20')).toMatchObject({ attended: 4, held: 5 });
  });

  it('a baseline can put you below the cutoff', () => {
    const data = { ...data0, baselines: [{ id: 'b', subjectId: 'phy', window: 'int1' as const, asOfDate: '2026-01-16', held: 10, attended: 7 }] };
    const r = windowReport(data, 'phy', 'int1', today);
    expect(r.stats.status).toBe('short');
    expect(r.stats.mustAttend).toBe(5);
  });
});

// ───────────────────────────── Pending ─────────────────────────────

describe('pending days', () => {
  it('lists past working days that are not confirmed, but not today or weekends', () => {
    const data = confirmRange(makeData(), '2026-01-05', '2026-01-09');
    expect(pendingDays(data, '2026-01-14')).toEqual(['2026-01-12', '2026-01-13']);
  });

  it('nothing is pending before the semester starts', () => {
    expect(pendingDays(makeData(), '2026-01-05')).toEqual([]);
  });

  it('a Saturday following another day’s timetable becomes pending until confirmed', () => {
    const data = makeData();
    data.days['2026-01-10'] = { date: '2026-01-10', confirmed: false, holiday: false, followsDay: 1, entries: [] };
    expect(pendingDays(data, '2026-01-11')).toContain('2026-01-10');
    data.days['2026-01-10'] = confirmed(data, '2026-01-10', undefined, 1);
    expect(pendingDays(data, '2026-01-11')).not.toContain('2026-01-10');
  });

  it('day states', () => {
    const data = makeData();
    data.days['2026-01-06'] = { ...confirmed(data, '2026-01-06'), holiday: true };
    data.days['2026-01-07'] = confirmed(data, '2026-01-07');
    const today = '2026-01-08';
    expect(dayState('2026-01-04', data, today)).toBe('outside');
    expect(dayState('2026-01-05', data, today)).toBe('pending');
    expect(dayState('2026-01-06', data, today)).toBe('holiday');
    expect(dayState('2026-01-07', data, today)).toBe('confirmed');
    expect(dayState('2026-01-08', data, today)).toBe('upcoming');
    expect(dayState('2026-01-10', data, today)).toBe('noclass');
  });
});

// ───────────────────────────── Projection over the calendar ─────────────────────────────

describe('remaining periods and reports', () => {
  it('counts remaining scheduled periods to the window end', () => {
    const data = makeData();
    expect(remainingPeriods(data, 'math', 'int1', '2026-01-15')).toBe(2); // Thu + Fri P1
    expect(remainingPeriods(data, 'math', 'int1', '2026-01-14')).toBe(5); // + Wed P1 (1) and P4 (×2)
    expect(remainingPeriods(data, 'phy', 'sem', '2026-01-15')).toBe(22);
    expect(remainingPeriods(data, 'el-a', 'sem', '2026-01-15')).toBe(22);
    expect(remainingPeriods(data, 'el-b', 'sem', '2026-01-15')).toBe(0);
    expect(remainingPeriods(data, 'math', 'int2', '2026-01-05')).toBe(14); // not started: whole window
  });

  it('a holiday or cancellation saved in advance reduces R', () => {
    const data = makeData();
    data.days['2026-01-19'] = { ...confirmed(data, '2026-01-19'), holiday: true };
    data.days['2026-01-20'] = confirmed(data, '2026-01-20', (e) => (e[1].status = 'cancelled'));
    expect(remainingPeriods(data, 'phy', 'sem', '2026-01-15')).toBe(20);
  });

  it('an unconfirmed plan for a future day shapes R but is never counted', () => {
    const data = makeData();
    const plan = confirmed(data, '2026-01-20', (e) => (e[1].status = 'cancelled'));
    data.days['2026-01-20'] = { ...plan, confirmed: false };
    expect(remainingPeriods(data, 'phy', 'sem', '2026-01-15')).toBe(21);
    // When the day passes without being confirmed it is pending, not counted.
    expect(tally(data, 'el-a', 'sem', '2026-01-21').held).toBe(0);
    expect(pendingDays(data, '2026-01-21')).toContain('2026-01-20');
  });

  it('a holiday marked in advance is never pending', () => {
    const data = makeData();
    data.days['2026-01-06'] = { date: '2026-01-06', confirmed: true, holiday: true, followsDay: null, entries: [] };
    expect(pendingDays(data, '2026-01-07')).toEqual(['2026-01-05']);
  });

  it('projection starts tomorrow once today is confirmed, otherwise today', () => {
    const data = confirmRange(makeData(), '2026-01-05', '2026-01-13');
    expect(projectionStart(data, '2026-01-14')).toBe('2026-01-14');
    const done = confirmRange(data, '2026-01-14', '2026-01-14');
    expect(projectionStart(done, '2026-01-14')).toBe('2026-01-15');
  });

  it('builds a full open-window report', () => {
    // 5–14 Jan confirmed, phy absent on 4 days → 4/8 = 50%.
    let data = confirmRange(makeData(), '2026-01-05', '2026-01-14');
    for (const d of ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08']) {
      data.days[d] = confirmed(data, d, (e) => (e[1].status = 'absent'));
    }
    data = { ...data };
    const r = windowReport(data, 'phy', 'int1', '2026-01-14');
    expect(r).toMatchObject({ attended: 4, held: 8, closed: false });
    expect(r.stats.status).toBe('short');
    expect(r.stats.mustAttend).toBe(12);
    // R = 15, 16 Jan → 2. floor(6 − 0.8·10) = −2 → can't reach.
    expect(r.projection).toMatchObject({ remaining: 2, maxMiss: -2, reachable: false });
  });

  it('closed windows have no projection and a final verdict', () => {
    const data = confirmRange(makeData(), '2026-01-05', '2026-01-16');
    const r = windowReport(data, 'phy', 'int1', '2026-01-20');
    expect(r.closed).toBe(true);
    expect(r.projection).toBeNull();
    expect(r.eligible).toBe(true);
    expect(windowReport(makeData(), 'phy', 'int1', '2026-01-20').eligible).toBeNull();
  });

  it('cutoffs come from settings, never hard-coded', () => {
    const data = confirmRange(makeData(), '2026-01-05', '2026-01-09');
    data.days['2026-01-05'] = confirmed(data, '2026-01-05', (e) => (e[1].status = 'absent'));
    // phy 4/5 = 80%.
    expect(windowReport(data, 'phy', 'sem', '2026-01-09').stats.meets).toBe(true);
    const strict = { ...data, settings: { ...data.settings, cutoffs: { int1: 80, int2: 80, sem: 85 } } };
    expect(windowReport(strict, 'phy', 'sem', '2026-01-09').stats.meets).toBe(false);
  });

  it('relevant subjects: tracked core subjects plus the chosen elective only', () => {
    expect(relevantSubjects(makeData()).map((s) => s.id)).toEqual(['math', 'phy', 'el-a']);
  });

  it('eligibility summary per window', () => {
    let data = confirmRange(makeData(), '2026-01-05', '2026-01-09');
    expect(eligibilitySummary(buildReports(data, '2026-01-09'))).toEqual({ int1: true, int2: null, sem: true });
    data.days['2026-01-05'] = confirmed(data, '2026-01-05', (e) => {
      e[0].status = 'absent';
      e[1].status = 'absent';
    });
    data = { ...data };
    // math 6/7 = 85.7% ok, phy 4/5 = 80% ok → still eligible at 80/75
    expect(eligibilitySummary(buildReports(data, '2026-01-09')).int1).toBe(true);
    data.days['2026-01-06'] = confirmed(data, '2026-01-06', (e) => (e[1].status = 'absent'));
    data = { ...data };
    // phy 3/5 = 60% → short
    expect(eligibilitySummary(buildReports(data, '2026-01-09'))).toEqual({ int1: false, int2: null, sem: false });
  });

  it('entrySubject resolves swap first, then schedule', () => {
    const d = makeData();
    expect(entrySubject({ period: 1, scheduledRef: 'EL', actualSubjectId: null, status: 'present', weight: 1, extra: false }, d)).toBe('el-a');
    expect(entrySubject({ period: 1, scheduledRef: 'EL', actualSubjectId: 'math', status: 'present', weight: 1, extra: false }, d)).toBe('math');
  });
});

// ───────────────────────────── Unset and changed dates ─────────────────────────────

describe('unset semester dates', () => {
  const noDates = (over: Partial<AttendanceData['semester']> = {}) => makeData({ semester: { ...EMPTY_SEMESTER, ...over } });

  it('with no start date and nothing logged, no window exists and nothing is pending', () => {
    const data = noDates();
    expect(semesterStart(data)).toBeNull();
    expect(windowRange('int1', data)).toBeNull();
    expect(windowRange('sem', data)).toBeNull();
    expect(pendingDays(data, '2026-01-20')).toEqual([]);
    const r = windowReport(data, 'phy', 'int1', '2026-01-20');
    expect(r).toMatchObject({ gap: 'no-start', held: 0, projection: null, closed: false });
  });

  it('the start defaults to the first logged day', () => {
    const data = confirmRange(noDates(), '2026-01-12', '2026-01-14');
    expect(semesterStart(data)).toBe('2026-01-12');
    expect(tally(data, 'phy', 'sem', '2026-01-14').held).toBe(3);
    // Days after the first log without a record are pending; days before it are not.
    expect(pendingDays(data, '2026-01-17')).toEqual(['2026-01-15', '2026-01-16']);
    expect(dayState('2026-01-09', data, '2026-01-17')).toBe('outside');
  });

  it('logs before a set start date are ignored; a portal baseline covers earlier attendance', () => {
    let data = confirmRange(makeData(), '2026-01-05', '2026-01-16');
    data = { ...data, semester: { ...data.semester, startDate: '2026-01-12' } };
    expect(tally(data, 'phy', 'sem', '2026-01-16').held).toBe(5); // 12–16 Jan only
    data = { ...data, baselines: [{ id: 'b', subjectId: 'phy', window: 'sem', asOfDate: '2026-01-09', held: 20, attended: 15 }] };
    expect(tally(data, 'phy', 'sem', '2026-01-16')).toMatchObject({ attended: 20, held: 25 });
  });

  it('a baseline still counts when no window can be worked out yet', () => {
    const data = { ...noDates(), baselines: [{ id: 'b', subjectId: 'phy', window: 'int1' as const, asOfDate: '2026-01-09', held: 10, attended: 9 }] };
    expect(tally(data, 'phy', 'int1', '2026-01-20')).toMatchObject({ attended: 9, held: 10 });
  });

  it('Internal 1 unset: every logged day is Internal 1, no projection, Internal 2 not started', () => {
    const data = confirmRange(noDates({ startDate: '2026-01-05', internal2Date: '2026-01-30', semEndDate: '2026-02-13' }), '2026-01-05', '2026-01-23');
    const today = '2026-01-24';
    expect(windowRange('int1', data)).toEqual({ from: '2026-01-05', to: null });
    const int1 = windowReport(data, 'phy', 'int1', today);
    expect(int1).toMatchObject({ held: 15, attended: 15, dateSet: false, closed: false, projection: null });
    expect(windowTitle('int1', data.semester)).toBe('Internal 1 (date not set)');
    const int2 = windowReport(data, 'phy', 'int2', today);
    expect(int2).toMatchObject({ gap: 'no-int1', range: null, held: 0, projection: null, notStarted: true });
    expect(currentWindow(data.semester, today)).toBe('int1');
  });

  it('Internal 2 unset: open-ended from the day after Internal 1, no projection', () => {
    const data = confirmRange(noDates({ startDate: '2026-01-05', internal1Date: '2026-01-16' }), '2026-01-05', '2026-01-30');
    const r = windowReport(data, 'phy', 'int2', '2026-02-02');
    expect(r.range).toEqual({ from: '2026-01-17', to: null });
    expect(r).toMatchObject({ held: 10, dateSet: false, closed: false, projection: null });
    expect(currentWindow(data.semester, '2026-02-02')).toBe('int2');
    // Internal 1 has its date, so it still gets a verdict / projection as normal.
    expect(windowReport(data, 'phy', 'int1', '2026-01-14').projection).not.toBeNull();
  });

  it('semester end unset: the semester is open-ended, keeps counting, and pending runs to yesterday', () => {
    const data = confirmRange(noDates({ startDate: '2026-01-05', internal1Date: '2026-01-16', internal2Date: '2026-01-30' }), '2026-01-05', '2026-02-27');
    const r = windowReport(data, 'phy', 'sem', '2026-03-02');
    expect(r).toMatchObject({ held: 40, dateSet: false, closed: false, projection: null });
    expect(currentWindow(data.semester, '2026-03-02')).toBe('sem');
    expect(pendingDays(data, '2026-03-04')).toEqual(['2026-03-02', '2026-03-03']);
  });

  it('flags missing exam dates', () => {
    expect(examDatesMissing(makeData().semester)).toBe(false);
    expect(examDatesMissing({ ...makeData().semester, internal2Date: null })).toBe(true);
    expect(windowTitle('int1', makeData().semester)).toBe('Internal 1');
  });
});

describe('gap between the internals (exam weeks)', () => {
  const base = confirmRange(makeData(), '2026-01-05', '2026-01-30');
  const gap = { ...base, semester: { ...base.semester, internal2StartDate: '2026-01-26' } };

  it('days between Internal 1 and the Internal 2 start are paused automatically: nothing counts, nothing is pending', () => {
    expect(windowRange('int2', gap)).toEqual({ from: '2026-01-26', to: '2026-01-30' });
    expect(tally(gap, 'phy', 'int1', '2026-01-31').held).toBe(10);
    expect(tally(gap, 'phy', 'int2', '2026-01-31').held).toBe(5); // 26–30 Jan only
    expect(tally(gap, 'phy', 'sem', '2026-01-31').held).toBe(15); // 19–23 Jan don't count anywhere
    expect(dayState('2026-01-20', gap, '2026-01-31')).toBe('paused');
    const unlogged = { ...makeData(), semester: gap.semester };
    expect(pendingDays(unlogged, '2026-01-27').filter((d) => d >= '2026-01-17')).toEqual(['2026-01-26']);
  });

  it('during the gap, Internal 2 is current but not started, and its projection covers the whole window', () => {
    const during = confirmRange({ ...makeData(), semester: gap.semester }, '2026-01-05', '2026-01-20');
    expect(currentWindow(during.semester, '2026-01-21')).toBe('int2');
    expect(windowReport(during, 'phy', 'int2', '2026-01-21')).toMatchObject({ notStarted: true, held: 0 });
    expect(remainingPeriods(during, 'phy', 'int2', '2026-01-21')).toBe(5);
    expect(remainingPeriods(during, 'phy', 'sem', '2026-01-21')).toBe(15); // 26 Jan – 13 Feb, gap skipped
  });

  it('a start on or before Internal 1 falls back to the day after it', () => {
    const bad = { ...base, semester: { ...base.semester, internal2StartDate: '2026-01-10' } };
    expect(windowRange('int2', bad)).toEqual({ from: '2026-01-17', to: '2026-01-30' });
    expect(dayState('2026-01-19', bad, '2026-01-31')).toBe('confirmed'); // no break
  });
});

describe('changing dates recomputes from the same logs', () => {
  const logged = confirmRange(makeData(), '2026-01-05', '2026-01-30');
  const today = '2026-01-31';

  it('moving Internal 1 earlier shifts days from Internal 1 to Internal 2 without touching the logs', () => {
    const before = JSON.stringify(logged.days);
    const moved = { ...logged, semester: { ...logged.semester, internal1Date: '2026-01-09' } };
    expect(tally(moved, 'phy', 'int1', today).held).toBe(5);
    expect(tally(moved, 'phy', 'int2', today).held).toBe(15);
    expect(tally(moved, 'phy', 'sem', today).held).toBe(20); // unchanged
    expect(JSON.stringify(moved.days)).toBe(before);
  });

  it('clearing a date and setting it again gives the original numbers back', () => {
    const cleared = { ...logged, semester: { ...logged.semester, internal1Date: null } };
    expect(tally(cleared, 'phy', 'int1', today).held).toBe(20);
    expect(tally(cleared, 'phy', 'int2', today).held).toBe(0);
    const restored = { ...cleared, semester: { ...cleared.semester, internal1Date: '2026-01-16' } };
    expect(tally(restored, 'phy', 'int1', today).held).toBe(10);
    expect(tally(restored, 'phy', 'int2', today).held).toBe(10);
  });

  it('moving the start date later drops earlier logs; moving it back restores them', () => {
    const later = { ...logged, semester: { ...logged.semester, startDate: '2026-01-12' } };
    expect(tally(later, 'phy', 'int1', today).held).toBe(5);
    expect(tally(logged, 'phy', 'int1', today).held).toBe(10);
  });

  it('setting an exam date turns an open-ended window into one with a projection', () => {
    const open = { ...logged, semester: { ...logged.semester, semEndDate: null } };
    expect(windowReport(open, 'phy', 'sem', '2026-01-28').projection).toBeNull();
    const set = { ...open, semester: { ...open.semester, semEndDate: '2026-02-13' } };
    expect(windowReport(set, 'phy', 'sem', '2026-01-28').projection?.remaining).toBe(12); // 28 Jan is confirmed → 29 Jan … 13 Feb
  });

  it('moving an exam date into the past closes the window', () => {
    const closed = { ...logged, semester: { ...logged.semester, internal2Date: '2026-01-23' } };
    const r = windowReport(closed, 'phy', 'int2', today);
    expect(r.closed).toBe(true);
    expect(r.held).toBe(5);
  });
});

describe('first-setup placeholders', () => {
  it('creates unconfirmed, timetable-filled records for each past working day without a record', () => {
    let data = makeData({ semester: { ...EMPTY_SEMESTER, startDate: '2026-01-05' } });
    data = confirmRange(data, '2026-01-06', '2026-01-06');
    const recs = pendingPlaceholders(data, '2026-01-10'); // Saturday
    expect(recs.map((r) => r.date)).toEqual(['2026-01-05', '2026-01-07', '2026-01-08', '2026-01-09']);
    expect(recs.every((r) => !r.confirmed && r.entries.every((e) => e.status === 'present'))).toBe(true);
    expect(recs[1].entries).toHaveLength(4); // Wednesday has P4
    // Saving them changes nothing in the stats: they're still pending.
    const withPlaceholders = { ...data, days: { ...data.days, ...Object.fromEntries(recs.map((r) => [r.date, r])) } };
    expect(tally(withPlaceholders, 'phy', 'sem', '2026-01-10').held).toBe(1);
    expect(pendingDays(withPlaceholders, '2026-01-10')).toEqual(recs.map((r) => r.date));
  });

  it('nothing to create when the start is today or unknown', () => {
    expect(pendingPlaceholders(makeData({ semester: { ...EMPTY_SEMESTER, startDate: '2026-01-12' } }), '2026-01-12')).toEqual([]);
    expect(pendingPlaceholders(makeData({ semester: { ...EMPTY_SEMESTER } }), '2026-01-12')).toEqual([]);
  });
});

describe('overall trend', () => {
  it('adds every tracked subject together and samples weekly up to today', () => {
    const data = confirmRange(makeData(), '2026-01-05', '2026-01-14');
    const pts = overallTrend(data, 'int1', '2026-01-14');
    expect(pts.map((p) => p.date)).toEqual(['2026-01-05', '2026-01-12', '2026-01-14']);
    const end = overallTally(data, 'int1', '2026-01-14');
    expect(pts[2]).toMatchObject(end);
    expect(pts[2].pct).toBeCloseTo((end.attended / end.held) * 100);
    expect(pts[0].held).toBeLessThan(pts[2].held);
  });

  it('is empty when the window has no range yet', () => {
    expect(overallTrend({ ...makeData(), semester: { ...makeData().semester, internal1Date: null } }, 'int2', '2026-01-20')).toEqual([]);
  });
});
