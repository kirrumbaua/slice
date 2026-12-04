import type { Metadata } from 'next';
import { IBM_Plex_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Slice | Fair-Price Fractional US Stocks & Gold on Solana',
  description:
    'Check fair prices and buy fractional Nvidia, SpaceX, Apple, Tesla, S&P 500, Nasdaq 100, Google, or Gold in your local currency on Solana with real CoinGecko pricing and Jupiter route protection.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${plusJakarta.variable} ${ibmPlexMono.variable}`}>
      <body className="min-h-screen bg-[#FAF9F6] text-[#141716] antialiased">
        {children}
      </body>
    </html>
  );
}
