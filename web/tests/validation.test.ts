import { describe, it, expect } from 'vitest';
import {
  normalizeNigerianPhone,
  airtimeSchema,
  educationSchema,
  withdrawalSchema,
  fundWalletSchema,
} from '@/server/validation/schemas';

describe('Nigerian phone normalisation', () => {
  it('accepts local 0-prefixed numbers', () => {
    expect(normalizeNigerianPhone('08012345678')).toBe('+2348012345678');
  });
  it('accepts 234-prefixed numbers', () => {
    expect(normalizeNigerianPhone('2348012345678')).toBe('+2348012345678');
  });
  it('accepts plus format', () => {
    expect(normalizeNigerianPhone('+234 801 234 5678')).toBe('+2348012345678');
  });
  it('rejects invalid numbers', () => {
    expect(normalizeNigerianPhone('12345')).toBeNull();
    expect(normalizeNigerianPhone('0501234567')).toBeNull(); // must start 7/8/9
    expect(normalizeNigerianPhone('')).toBeNull();
  });
});

describe('purchase schemas', () => {
  it('airtime validates network, phone and integer amount', () => {
    const parsed = airtimeSchema.safeParse({ network: 'MTN', phone: '08012345678', amount: 500, pin: '1234' });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.phone).toBe('+2348012345678');
      expect(parsed.data.amount).toBe(500);
    }
  });

  it('airtime rejects non-integer amounts', () => {
    const parsed = airtimeSchema.safeParse({ network: 'MTN', phone: '08012345678', amount: 500.5, pin: '1234' });
    expect(parsed.success).toBe(false);
  });

  it('airtime rejects unknown networks', () => {
    const parsed = airtimeSchema.safeParse({ network: 'XYZ', phone: '08012345678', amount: 500, pin: '1234' });
    expect(parsed.success).toBe(false);
  });

  it('education clamps quantity into range', () => {
    const ok = educationSchema.safeParse({ examBody: 'WAEC', quantity: 3, phone: '08012345678', pin: '1234' });
    expect(ok.success).toBe(true);
    const bad = educationSchema.safeParse({ examBody: 'WAEC', quantity: 99, phone: '08012345678', pin: '1234' });
    expect(bad.success).toBe(false);
  });

  it('withdrawal requires a 10-digit account number', () => {
    const ok = withdrawalSchema.safeParse({
      amount: 5000, bankName: 'GTBank', accountNumber: '0123456789', accountName: 'Test User',
    });
    expect(ok.success).toBe(true);
    const bad = withdrawalSchema.safeParse({
      amount: 5000, bankName: 'GTBank', accountNumber: '12345', accountName: 'Test User',
    });
    expect(bad.success).toBe(false);
  });

  it('fund wallet enforces min ₦100 (10000 kobo)', () => {
    const ok = fundWalletSchema.safeParse({ amount: 10_000 });
    expect(ok.success).toBe(true);
    const bad = fundWalletSchema.safeParse({ amount: 5_000 });
    expect(bad.success).toBe(false);
  });
});
