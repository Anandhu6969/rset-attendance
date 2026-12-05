import { describe, expect, it } from 'vitest';
import seed from '../../dev/sample-timetable.json';
import { ImportError, makeTimetableBundle, parseBackup, parseOnboarded, parseSemester, parseTimetableBundle } from './io';
import { electiveGroups, resolveRef, slotsFor } from './attendance';

describe('sample timetable fixture', () => {
  const bundle = parseTimetableBundle(seed);

  it('parses and has the three elective groups', () => {
    expect(electiveGroups(bundle.subjects)).toEqual(['ELECTIVE_5', 'ELECTIVE_6', 'OPEN_ELECTIVE']);
    expect(bundle.suggestedChoices).toEqual({
      ELECTIVE_5: 'cloud-iot-security',
      ELECTIVE_6: 'software-testing',
      OPEN_ELECTIVE: 'green-economy',
    });
  });

  it('matches the weekly timetable', () => {
    const v = { id: 'x', effectiveFrom: '2026-01-01', slots: bundle.timetables[0].slots };
    const choices = bundle.suggestedChoices!;
    const day = (date: string) => slotsFor(date, [v]).map((s) => resolveRef(s.subjectRef, bundle.subjects, choices));
    // 2026-01-05 is a Monday.
    expect(day('2026-01-05')).toEqual(['cloud-iot-security', 'green-economy', 'software-testing', 'cloud-iot-security', 'project']);
    expect(day('2026-01-06')).toEqual(['project', 'project', 'project', 'cloud-iot-security', 'project']);
    expect(day('2026-01-07')).toEqual(['project', 'project', 'software-testing', 'green-economy', 'project']);
    expect(day('2026-01-08')).toEqual(['green-economy', 'project', 'project', 'project', 'project']);
    expect(day('2026-01-09')).toEqual(['software-testing', 'project', 'project', 'activity']);
    expect(day('2026-01-10')).toEqual([]);
  });

  it('has period timings and P6 counting as 1', () => {
    const mon = bundle.timetables[0].slots.filter((s) => s.day === 1);
    expect(mon.find((s) => s.period === 6)).toMatchObject({ start: '14:15', end: '16:15', weight: 1 });
    const fri = bundle.timetables[0].slots.filter((s) => s.day === 5);
    expect(fri.map((s) => `${s.start}-${s.end}`)).toEqual(['08:30-09:30', '09:30-10:30', '10:40-11:35', '11:35-12:30']);
  });

  it('suggests a semester start of Mon 30 Nov 2026', () => {
    expect(bundle.suggestedSemester).toEqual({ startDate: '2026-11-30' });
  });

  it('activity is untracked by default', () => {
    expect(bundle.subjects.find((s) => s.id === 'activity')?.tracked).toBe(false);
  });
});

describe('timetable import/export', () => {
  it('round-trips', () => {
    const b = parseTimetableBundle(seed);
    const tts = [{ id: 'a', effectiveFrom: '2026-01-05', slots: b.timetables[0].slots }];
    const out = makeTimetableBundle(b.subjects, tts, { ELECTIVE_5: 'edge-computing' }, 'Mine');
    const back = parseTimetableBundle(JSON.stringify(out));
    expect(back.timetables[0].effectiveFrom).toBe('2026-01-05');
    expect(back.timetables[0].slots).toEqual(tts[0].slots);
    expect(back.suggestedChoices).toEqual({ ELECTIVE_5: 'edge-computing' });
  });

  it('rejects bad files with a readable message', () => {
    expect(() => parseTimetableBundle('not json')).toThrow(ImportError);
    expect(() => parseTimetableBundle({ format: 'other' })).toThrow(/not a timetable/);
    expect(() =>
      parseTimetableBundle({ format: 'rset-timetable', subjects: [], timetables: [{ slots: [{ day: 9, period: 1 }] }] }),
    ).toThrow(/day/);
    expect(() =>
      parseTimetableBundle({
        format: 'rset-timetable',
        subjects: [
          { id: 'a', name: 'A' },
          { id: 'a', name: 'B' },
        ],
        timetables: [{ slots: [] }],
      }),
    ).toThrow(/Duplicate/);
  });
});

describe('semester parsing', () => {
  it('keeps valid dates and turns anything else into null', () => {
    expect(parseSemester({ startDate: '2026-11-30', internal1Date: '', internal2Date: 'soon' })).toEqual({
      startDate: '2026-11-30',
      internal1Date: null,
      internal2StartDate: null,
      internal2Date: null,
      semEndDate: null,
    });
  });

  it('older profiles without the flag count as onboarded when all four dates exist', () => {
    const full = { startDate: '2026-01-05', internal1Date: '2026-01-16', internal2Date: '2026-01-30', semEndDate: '2026-02-13' };
    expect(parseOnboarded({ semester: full })).toBe(true);
    expect(parseOnboarded({ semester: { ...full, semEndDate: null } })).toBe(false);
    expect(parseOnboarded({ onboarded: true, semester: {} })).toBe(true);
  });
});

describe('backup', () => {
  it('parses a minimal backup and fills defaults', () => {
    const b = parseBackup({ format: 'rset-attendance-backup', profile: {} });
    expect(b.profile.settings.cutoffs).toEqual({ int1: 80, int2: 80, sem: 75 });
    expect(b.profile.semester).toEqual({ startDate: null, internal1Date: null, internal2StartDate: null, internal2Date: null, semEndDate: null });
    expect(b.profile.onboarded).toBe(true);
    expect(b.days).toEqual([]);
  });

  it('validates baselines', () => {
    expect(() =>
      parseBackup({
        format: 'rset-attendance-backup',
        baselines: [{ id: 'b', subjectId: 's', window: 'int1', asOfDate: '2026-01-01', held: 5, attended: 6 }],
      }),
    ).toThrow(/more than held/);
  });
});
