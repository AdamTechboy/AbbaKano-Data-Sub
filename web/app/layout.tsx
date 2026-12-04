import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });

export const metadata: Metadata = {
  title: 'AbbaKano — Instant Data, Airtime & Bills',
  description:
    'AbbaKano is a Nigerian VTU platform for airtime, data, electricity, TV subscriptions and exam PINs — with a secure wallet, agent network and instant delivery.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${inter.variable} font-sans`}>{children}</body>
    </html>
  );
}
