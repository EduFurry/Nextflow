import { AppSidebar } from '@/components/app-sidebar';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { areasDoUsuario } from '@/lib/acesso';
import { requireSession } from '@/lib/dal';
import { cookies } from 'next/headers';

export default async function DashboardLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const usuario = await requireSession();
  const areas = await areasDoUsuario(usuario.id);
  // Mantém a sidebar aberta/recolhida entre recarregamentos (cookie gravado pelo SidebarProvider).
  const sidebarAberta = (await cookies()).get('sidebar_state')?.value !== 'false';

  return (
    <SidebarProvider defaultOpen={sidebarAberta}>
      <AppSidebar user={{ name: usuario.nome, email: usuario.email }} areas={areas.map((area) => ({ id: area.id.toString(), nome: area.nome }))} />
      <SidebarInset>{children}</SidebarInset>
    </SidebarProvider>
  );
}
