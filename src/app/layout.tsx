import type { Metadata } from 'next';
import { Figtree, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';

const figtree = Figtree({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-figtree',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'slice | Fair-Price Fractional US Stocks & Gold on Solana',
  description:
    'Check fair prices and buy fractional Nvidia, SpaceX, Apple, Tesla, S&P 500, Nasdaq 100, Google, or Gold in your local currency on Solana with real CoinGecko pricing and Jupiter route protection.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${figtree.variable} ${ibmPlexMono.variable}`}>
      <body className="min-h-screen bg-[#090A0C] text-[#F5F6F7] antialiased">
        {children}
      </body>
    </html>
  );
}
