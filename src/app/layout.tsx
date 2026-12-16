import type { Metadata } from 'next';
import './globals.css';
import { Geist } from 'next/font/google';
import { cn } from '@/lib/utils_shadcn';
import { ThemeProvider as NextThemesProvider } from "next-themes";

const geist = Geist({ subsets: ['latin'], variable: '--font-sans' });

export const metadata: Metadata = {
  title: 'Fluxora',
  description: 'Plataforma de gestão e automação',
};


export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang='pt-br' className={cn('font-sans', geist.variable)} suppressHydrationWarning>
      <body>
        <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <main className="relative flex min-h-svh items-center justify-center overflow-hidden bg-background px-4 py-10">
            {/* Elementos decorativos */}
            <div className="pointer-events-none absolute -left-40 -top-40 size-96 rounded-full bg-muted/70 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-40 -right-40 size-96 rounded-full bg-muted/70 blur-3xl" />
            {children}
          </main>
        </NextThemesProvider>
      </body>
    </html>
  );
}