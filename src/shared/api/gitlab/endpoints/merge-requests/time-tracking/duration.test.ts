import { describe, expect, it } from 'vitest';
import { formatDuration, parseDuration, validSpentTotal } from './duration';

describe('GitLab time tracking', () => {
  it.each([
    ['1mo 2w 3d 4h 5m', (160 + 80 + 24 + 4) * 3600 + 300],
    ['2 weeks', 80 * 3600],
    ['3D15m', 24 * 3600 + 900],
    ['-1h 1m', -3660],
    ['30 seconds', 30],
    ['1.5h', 5400],
    ['1,5', 5400],
    ['2', 7200],
    ['1h 1m 1s', 3661],
    ['-1 day 30 minutes', -30600],
  ])(
    'reads %s and round trips as hours, minutes and seconds',
    (input, seconds) => {
      expect(parseDuration(input)).toBe(seconds);
      expect(parseDuration(formatDuration(seconds))).toBe(seconds);
    },
  );
  it.each([
    '',
    '0',
    '1e2h',
    '1 hour or 2 days',
    '10 + 20',
    '-',
    '3h -1m',
    '0.2s',
    '10000000000000h',
    '3w /approve',
  ])('rejects %j', (input) => expect(parseDuration(input)).toBeUndefined());
  it('enforces GitLab bounds for spent time', () => {
    expect(formatDuration(0)).toBe('0m');
    expect(validSpentTotal(0)).toBe(true);
    expect(validSpentTotal(126230400)).toBe(true);
    for (const n of [-1, 1.5, NaN, 126230401])
      expect(validSpentTotal(n)).toBe(false);
  });
});
