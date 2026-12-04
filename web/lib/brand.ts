/**
 * TECHBOYCOPY / TBC VTU — central brand configuration (web).
 *
 * Single source of truth for every customer- or admin-visible brand string,
 * the alias-email domain and the support-contact placeholders. Nothing brand
 * specific should be hardcoded in pages, shells or server modules — import
 * from here instead.
 */
export const BRAND = {
  /** Formal brand name — website headings, admin console, legal pages. */
  fullName: 'TECHBOYCOPY',
  /** Compact brand — logo marks and tight spaces. */
  shortName: 'TBC',
  /** Product name shown to customers. */
  productName: 'TBC VTU',
  /** Browser tab / metadata title. */
  appTitle: 'TECHBOYCOPY | TBC VTU',
  /** Console names per surface. */
  adminTitle: 'TECHBOYCOPY Admin',
  agentTitle: 'TBC Agent',
  customerTitle: 'TBC VTU',
  footerAttribution: 'Powered by TECHBOYCOPY',
  /**
   * Domain used to build deterministic alias emails for phone-only
   * customers (`<digits>@tbcvtu.com`). The addresses never receive mail —
   * they only give Supabase Auth a stable identity. Confirm the domain is
   * registered before launch (docs/LAUNCH_CHECKLIST.md) and keep this value
   * identical to the mobile side (src/constants/brand.ts).
   */
  aliasEmailDomain: 'tbcvtu.com',
  /**
   * Public support contact — intentionally NOT invented. Left empty until
   * the owner provides the official details; UI renders a neutral notice
   * meanwhile. See docs/LAUNCH_CHECKLIST.md.
   */
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL || null,
  supportPhone: process.env.NEXT_PUBLIC_SUPPORT_PHONE || null,
  /** Brand asset paths (served from web/public/brand). */
  logoFull: '/brand/techboycopy-logo.svg',
  logoMark: '/brand/favicon.svg',
} as const;

/** Deterministic alias email for a phone-only customer. */
export function brandAliasEmail(phoneDigits: string): string {
  return `${phoneDigits}@${BRAND.aliasEmailDomain}`;
}
