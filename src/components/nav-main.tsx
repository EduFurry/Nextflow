'use client';

import { SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { FolderIcon, HouseIcon, UsersIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const itens = [
  { title: 'Minhas áreas', url: '/dashboard', icon: HouseIcon },
  { title: 'Compartilhados comigo', url: '/dashboard/compartilhados', icon: UsersIcon },
];

export function NavMain({ areas }: { areas: { id: string; nome: string }[] }) {
  const pathname = usePathname();

  return (
    <>
      <SidebarGroup>
        <SidebarMenu>
          {itens.map((item) => (
            <SidebarMenuItem key={item.url}>
              <SidebarMenuButton tooltip={item.title} isActive={pathname === item.url} render={<Link href={item.url} />}>
                <item.icon />
                <span>{item.title}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroup>

      {areas.length > 0 && (
        <SidebarGroup>
          <SidebarGroupLabel>Acesso rápido</SidebarGroupLabel>
          <SidebarMenu>
            {areas.map((area) => {
              const url = `/dashboard/areas/${area.id}`;

              return (
                <SidebarMenuItem key={area.id}>
                  <SidebarMenuButton tooltip={area.nome} isActive={pathname === url || pathname.startsWith(`${url}/`)} render={<Link href={url} />}>
                    <FolderIcon className="fill-amber-400 stroke-amber-500 dark:fill-amber-500 dark:stroke-amber-600" />
                    <span>{area.nome}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      )}
    </>
  );
}
