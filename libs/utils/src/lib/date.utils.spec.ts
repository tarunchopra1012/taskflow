import { formatDate } from './date.utils';

describe('date.utils', () => {
  describe('formatDate', () => {
    it('formats an ISO date string as "MMM dd, yyyy"', () => {
      expect(formatDate('2026-07-04T00:00:00.000Z')).toBe('Jul 04, 2026');
    });

    it('accepts a Date object', () => {
      expect(formatDate(new Date('2026-01-15T12:00:00.000Z'))).toBe('Jan 15, 2026');
    });
  });
});
