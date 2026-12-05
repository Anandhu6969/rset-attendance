import { describe, expect, it } from 'vitest';
import { addDays, diffDays, eachDay, formatDate, isDateStr, todayStr, weekday } from './dates';

describe('dates', () => {
  it('adds days across month, year and leap boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('computes ISO weekdays (Mon = 1, Sun = 7)', () => {
    expect(weekday('2026-01-05')).toBe(1);
    expect(weekday('2026-01-09')).toBe(5);
    expect(weekday('2026-01-11')).toBe(7);
  });

  it('lists inclusive day ranges', () => {
    expect(eachDay('2026-01-30', '2026-02-02')).toEqual(['2026-01-30', '2026-01-31', '2026-02-01', '2026-02-02']);
    expect(eachDay('2026-02-02', '2026-02-01')).toEqual([]);
    expect(diffDays('2026-01-01', '2026-03-01')).toBe(59);
  });

  it('validates date strings', () => {
    expect(isDateStr('2026-02-28')).toBe(true);
    expect(isDateStr('2026-02-30')).toBe(false);
    expect(isDateStr('2026-2-3')).toBe(false);
    expect(isDateStr(20260101)).toBe(false);
  });

  it('today is computed in Asia/Kolkata, not UTC (no off-by-one)', () => {
    // 20:00 UTC on 4 Dec = 01:30 IST on 5 Dec.
    expect(todayStr(new Date('2026-12-04T20:00:00Z'))).toBe('2026-12-05');
    // 18:00 UTC on 4 Dec = 23:30 IST on 4 Dec.
    expect(todayStr(new Date('2026-12-04T18:00:00Z'))).toBe('2026-12-04');
  });
});

describe('formatDate', () => {
  it('always shows dd/mm/yyyy', () => {
    expect(formatDate('2026-12-05')).toBe('05/12/2026');
    expect(formatDate('2026-12-05', 'weekday')).toBe('Sat, 05/12/2026');
    expect(formatDate('2026-01-09', 'dm')).toBe('09/01');
  });
});
