/**
 * TECHBOYCOPY / TBC VTU — central brand configuration (mobile).
 *
 * Keep `aliasEmailDomain` identical to web/lib/brand.ts so the alias emails
 * the app constructs for phone-only sign-in always match the addresses the
 * platform backend creates.
 */
export const BRAND = {
  /** Formal brand name — legal pages, receipts. */
  fullName: 'TECHBOYCOPY',
  /** Compact brand — logo marks and tight spaces. */
  shortName: 'TBC',
  /** Product name shown to customers (also the Expo app display name). */
  productName: 'TBC VTU',
  /** Alias email domain — MUST match web/lib/brand.ts. */
  aliasEmailDomain: 'tbcvtu.com',
  /**
   * Public support contacts — intentionally unconfigured until the owner
   * provides the official details (docs/LAUNCH_CHECKLIST.md). While null,
   * the support channels show a neutral notice instead of dead links.
   */
  supportEmail: null as string | null,
  /** WhatsApp/phone in international digits WITHOUT the leading "+" (e.g. 234...). */
  supportPhoneDigits: null as string | null,
  /** Reseller community invite link — pending owner input. */
  whatsappCommunityUrl: null as string | null,
  /** Public site used for referral share links (the Vercel deployment). */
  websiteUrl: process.env.EXPO_PUBLIC_SITE_URL || 'https://tbc-vtu-platform.vercel.app',
};

/** Deterministic alias email for a phone-only customer. */
export function brandAliasEmail(phoneDigits: string): string {
  return `${phoneDigits}@${BRAND.aliasEmailDomain}`;
}
