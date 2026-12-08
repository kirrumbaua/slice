import type { Metadata } from 'next';
import { Figtree, IBM_Plex_Mono } from 'next/font/google';
import { cn } from 'cn';
import { TooltipProvider } from '@/components/ui/tooltip';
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
  title: 'slice | Fair-Price Stocks, Treasuries, Gold, and Crypto on Solana',
  description:
    'Compare competing Solana issuers for Nvidia, Apple, Tesla, SpaceX, US Treasuries, Gold, and any Solana coin in your local currency with live CoinGecko fair pricing and instant practice investing.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={cn('dark', figtree.variable, ibmPlexMono.variable)}>
      <body className="min-h-screen bg-background text-foreground antialiased">
        <TooltipProvider delayDuration={150}>{children}</TooltipProvider>
      </body>
    </html>
  );
}
