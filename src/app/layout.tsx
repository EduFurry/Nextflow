import type { Metadata } from 'next';
import './globals.css';
import { Geist } from 'next/font/google';
import { cn } from '@/lib/utils_shadcn';

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: 'Fluxora',
  description: 'Plataforma de gestão e automação',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang='pt-br' className={cn('font-sans', geist.variable)}>
      <body suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}