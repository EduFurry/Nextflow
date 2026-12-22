import { Badge } from '@/components/ui/badge';
import type { PapelArea } from '@/lib/acesso';
import { cn } from '@/lib/utils_shadcn';
import Link from 'next/link';

type Props = { areaId: bigint; nome: string; descricao: string | null; papel: PapelArea; abaAtiva: 'entidades' | 'formularios' };

/** Título da área de trabalho + abas de navegação (Entidades, Formulários). */
export function AreaCabecalho({ areaId, nome, descricao, papel, abaAtiva }: Props) {
  const abas = [
    { chave: 'entidades', titulo: 'Entidades', href: `/dashboard/areas/${areaId}` },
    { chave: 'formularios', titulo: 'Formulários', href: `/dashboard/areas/${areaId}/formularios` },
  ] as const;

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight">{nome}</h1>
          {descricao && <p className="text-muted-foreground text-sm">{descricao}</p>}
        </div>
        {papel !== 'dono' && <Badge variant="secondary">{papel === 'edicao' ? 'Pode editar' : 'Pode ver'}</Badge>}
      </div>

      <nav className="flex gap-1 border-b" aria-label="Seções da área">
        {abas.map((aba) => (
          <Link
            key={aba.chave}
            href={aba.href}
            aria-current={aba.chave === abaAtiva ? 'page' : undefined}
            className={cn(
              '-mb-px border-b-2 px-3 py-2 text-sm transition-colors',
              aba.chave === abaAtiva ? 'border-primary font-medium' : 'text-muted-foreground hover:text-foreground border-transparent'
            )}>
            {aba.titulo}
          </Link>
        ))}
      </nav>
    </>
  );
}
