import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';
import { Separator } from '@/components/ui/separator';
import { SidebarTrigger } from '@/components/ui/sidebar';
import Link from 'next/link';
import { Fragment } from 'react';

/**
 * Cabeçalho das páginas autenticadas: botão da sidebar + trilha de navegação.
 * O último item da trilha é a página atual.
 */
export function PageHeader({ trilha }: { trilha: { titulo: string; href?: string }[] }) {
  return (
    <header className="flex h-16 shrink-0 items-center gap-2 transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-12">
      <div className="flex min-w-0 items-center gap-2 px-4">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mr-2 data-vertical:h-4 data-vertical:self-auto" />
        <Breadcrumb>
          <BreadcrumbList>
            {trilha.map((item, indice) => (
              <Fragment key={`${indice}-${item.titulo}`}>
                {indice > 0 && <BreadcrumbSeparator className="hidden md:block" />}
                <BreadcrumbItem className={indice < trilha.length - 1 ? 'hidden md:block' : undefined}>
                  {indice < trilha.length - 1 && item.href ? (
                    <BreadcrumbLink render={<Link href={item.href} />}>{item.titulo}</BreadcrumbLink>
                  ) : (
                    <BreadcrumbPage className="truncate">{item.titulo}</BreadcrumbPage>
                  )}
                </BreadcrumbItem>
              </Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </header>
  );
}
