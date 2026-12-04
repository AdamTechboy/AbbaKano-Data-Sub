import { BRAND } from '@/lib/brand';
import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = {
  title: BRAND.appTitle,
  description:
    'TBC VTU by TECHBOYCOPY — a Nigerian platform for airtime, data, electricity, TV subscriptions and exam PINs, with a secure wallet, agent network and instant delivery.',
  icons: {
    icon: [{ url: BRAND.logoMark, type: 'image/svg+xml' }],
    apple: '/brand/apple-touch-icon.png',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${inter.variable} font-sans`}>{children}</body>
    </html>
  );
}
