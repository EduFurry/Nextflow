import { verifySession } from '@/lib/dal';
import { redirect } from 'next/navigation';

export default async function LoginLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Quem já está autenticado não precisa ver a tela de login.
  if (await verifySession()) redirect('/dashboard');

  return (
    <main className="bg-background relative flex min-h-svh items-center justify-center overflow-hidden px-4 py-10">
      {/* Elementos decorativos */}
      <div className="bg-muted/70 pointer-events-none absolute -top-40 -left-40 size-96 rounded-full blur-3xl" />
      <div className="bg-muted/70 pointer-events-none absolute -right-40 -bottom-40 size-96 rounded-full blur-3xl" />
      {children}
    </main>
  );
}
