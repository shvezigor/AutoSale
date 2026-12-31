import { defaultRepeatStrategy, getNextMillis } from 'bullmq';
import { expect, it } from 'vitest';

// Both BullMQ 5 schedulers use the patched cron-parser 5 entry point.
it('keeps recurring jobs on the next scheduled UTC minute', () => {
  const now = Date.UTC(2026, 0, 1, 11, 59);
  const options = { pattern: '0 12 * * *', tz: 'UTC' };
  const noon = Date.UTC(2026, 0, 1, 12);

  expect(defaultRepeatStrategy(now, options)).toBe(noon);
  expect(getNextMillis(now, options)).toBe(noon);
});
