'use client';

import { SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { ClipboardListIcon, DatabaseIcon, LayoutDashboardIcon, Settings2Icon, UsersIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const itens = [
  { title: 'Visão geral', url: '/dashboard', icon: LayoutDashboardIcon },
  { title: 'Entidades', url: '/dashboard/entidades', icon: DatabaseIcon },
  { title: 'Formulários', url: '/dashboard/formularios', icon: ClipboardListIcon },
  { title: 'Membros', url: '/dashboard/membros', icon: UsersIcon },
  { title: 'Configurações', url: '/dashboard/configuracoes', icon: Settings2Icon },
];

export function NavMain() {
  const pathname = usePathname();

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Navegação</SidebarGroupLabel>
      <SidebarMenu>
        {itens.map((item) => {
          const ativo = item.url === '/dashboard' ? pathname === item.url : pathname.startsWith(item.url);

          return (
            <SidebarMenuItem key={item.url}>
              <SidebarMenuButton tooltip={item.title} isActive={ativo} render={<Link href={item.url} />}>
                <item.icon />
                <span>{item.title}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}
