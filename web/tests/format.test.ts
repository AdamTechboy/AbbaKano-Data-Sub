import { describe, it, expect } from 'vitest';
import { formatNaira } from '@/lib/format';

describe('formatNaira', () => {
  it('formats kobo into naira with two decimals', () => {
    expect(formatNaira(150_000)).toBe('₦1,500.00');
  });

  it('handles zero', () => {
    expect(formatNaira(0)).toBe('₦0.00');
  });

  it('compact notation for large balances', () => {
    expect(formatNaira(1_500_000_00, { compact: true })).toBe('₦1.5M');
    expect(formatNaira(45_000_00, { compact: true })).toBe('₦45.0k');
  });

  it('never loses kobo precision for ordinary amounts', () => {
    expect(formatNaira(99_999)).toBe('₦999.99');
  });
});
