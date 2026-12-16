import { describe, expect, it } from 'vitest';
import { STATUS_STYLES, formatCountdown } from './format';

describe('formatCountdown', () => {
  it('formats zero or negative seconds as due now', () => {
    expect(formatCountdown(0)).toBe('Due now');
    expect(formatCountdown(-5)).toBe('Due now');
  });

  it('formats minutes and seconds cleanly', () => {
    expect(formatCountdown(65)).toBe('in 1m 05s');
    expect(formatCountdown(600)).toBe('in 10m 00s');
  });

  it('formats hours cleanly', () => {
    expect(formatCountdown(3660)).toBe('in 1h 1m');
  });
});

describe('STATUS_STYLES', () => {
  it('defines all four smart AI status levels', () => {
    expect(Object.keys(STATUS_STYLES)).toEqual(['GREEN', 'YELLOW', 'ORANGE', 'RED']);
    expect(STATUS_STYLES.GREEN.label).toContain('GREEN');
    expect(STATUS_STYLES.RED.label).toContain('RED');
  });
});
