import { describe, expect, it } from 'vitest';
import { formatElapsedMinutes } from './format';

describe('formatElapsedMinutes', () => {
  const baseMs = Date.parse('2026-12-14T12:00:00.000Z');

  it('formats sub-minute durations in seconds', () => {
    const res = formatElapsedMinutes('2026-12-14T11:59:18.000Z', baseMs);
    expect(res).toEqual({ minutes: 0, label: '42s' });
  });

  it('formats durations under an hour as minutes and seconds', () => {
    const res = formatElapsedMinutes('2026-12-14T11:34:39.000Z', baseMs);
    expect(res).toEqual({ minutes: 25, label: '25m 21s' });
  });

  it('rolls over to hours and minutes once reaching 60 minutes', () => {
    const exactHour = formatElapsedMinutes('2026-12-14T11:00:00.000Z', baseMs);
    expect(exactHour).toEqual({ minutes: 60, label: '1h' });

    const hoursAndMins = formatElapsedMinutes('2026-12-14T09:45:00.000Z', baseMs);
    expect(hoursAndMins).toEqual({ minutes: 135, label: '2h 15m' });
  });

  it('rolls over to days and hours after 24 hours without overflowing', () => {
    const twoDaysFiveHours = formatElapsedMinutes(
      '2026-12-12T07:00:00.000Z',
      baseMs
    );
    expect(twoDaysFiveHours.minutes).toBe(53 * 60);
    expect(twoDaysFiveHours.label).toBe('2d 5h');

    const exactThreeDays = formatElapsedMinutes(
      '2026-12-11T12:00:00.000Z',
      baseMs
    );
    expect(exactThreeDays.label).toBe('3d');
  });

  it('handles invalid timestamps safely', () => {
    expect(formatElapsedMinutes('not-a-date', baseMs)).toEqual({
      minutes: 0,
      label: '0s',
    });
  });
});
