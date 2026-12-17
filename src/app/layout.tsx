import { cn } from '@/lib/utils_shadcn';
import type { Metadata } from 'next';
import { ThemeProvider as NextThemesProvider } from 'next-themes';
import { Geist } from 'next/font/google';
import './globals.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = { title: 'Fluxora', description: 'Plataforma de gestão e automação' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-br" className={cn('font-sans', geist.variable)} suppressHydrationWarning>
      <body>
        <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <main className="bg-background relative flex min-h-svh items-center justify-center overflow-hidden px-4 py-10">
            {/* Elementos decorativos */}
            <div className="bg-muted/70 pointer-events-none absolute -top-40 -left-40 size-96 rounded-full blur-3xl" />
            <div className="bg-muted/70 pointer-events-none absolute -right-40 -bottom-40 size-96 rounded-full blur-3xl" />
            {children}
          </main>
        </NextThemesProvider>
      </body>
    </html>
  );
}
