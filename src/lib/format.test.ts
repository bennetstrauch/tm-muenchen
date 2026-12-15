import { describe, it, expect } from 'vitest';
import { calcReminderTime, todayInBerlin } from './format';

function isoDaysFromNow(days: number): string {
  const d = new Date(Date.now() + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

describe('calcReminderTime', () => {
  it('returns an ISO timestamp for a reminder within the next 30 days', () => {
    const result = calcReminderTime(isoDaysFromNow(10), '19:00', 24);
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('returns null when the reminder time is already in the past', () => {
    expect(calcReminderTime(isoDaysFromNow(-2), '19:00', 24)).toBeNull();
  });

  it('returns null when the reminder time is beyond Resend’s 30-day scheduling horizon', () => {
    // Event 40 days out, reminder 24h before → fires ~39 days from now, past the horizon.
    expect(calcReminderTime(isoDaysFromNow(40), '19:00', 24)).toBeNull();
  });

  it('schedules a reminder that lands exactly inside the 30-day horizon (injected clock)', () => {
    const now = Date.parse('2026-06-01T12:00:00Z'); // June → +02:00 offset
    // Reminder fires 2026-06-30 17:00Z = 29 days out → inside horizon.
    expect(calcReminderTime('2026-07-01', '19:00', 24, now)).toBe('2026-06-30T17:00:00.000Z');
  });

  it('returns null once the reminder crosses the horizon (injected clock)', () => {
    const now = Date.parse('2026-06-01T12:00:00Z');
    // Reminder fires 2026-07-04 17:00Z = ~33 days out → beyond horizon.
    expect(calcReminderTime('2026-07-05', '19:00', 24, now)).toBeNull();
  });
});

describe('todayInBerlin', () => {
  it('is already the next day in Berlin shortly before UTC midnight in winter', () => {
    expect(todayInBerlin(Date.parse('2026-12-15T23:30:00Z'))).toBe('2026-12-16');
  });

  it('switches at Berlin midnight in summer (UTC+2)', () => {
    expect(todayInBerlin(Date.parse('2026-07-01T21:59:00Z'))).toBe('2026-07-01');
    expect(todayInBerlin(Date.parse('2026-07-01T22:00:00Z'))).toBe('2026-07-02');
  });
});
