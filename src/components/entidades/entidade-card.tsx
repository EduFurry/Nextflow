import { Badge } from '@/components/ui/badge';
import { ArrowRightIcon, SheetIcon } from 'lucide-react';
import Link from 'next/link';

type Props = { href: string; nome: string; descricao: string | null; totalRegistros: number; totalCampos: number; relacionadas: string[] };

const plural = (total: number, singular: string, plural: string) => `${total} ${total === 1 ? singular : plural}`;

/** Cartão de entidade no estilo "planilha": abre a tela de dados da entidade. */
export function EntidadeCard({ href, nome, descricao, totalRegistros, totalCampos, relacionadas }: Props) {
  return (
    <Link
      href={href}
      className="group bg-card hover:border-foreground/20 hover:bg-muted/40 focus-visible:ring-ring/50 flex flex-col gap-3 rounded-xl border p-4 transition-colors outline-none focus-visible:ring-3">
      <div className="flex items-start gap-3">
        <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-600 dark:text-emerald-400">
          <SheetIcon className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{nome}</p>
          <p className="text-muted-foreground text-xs">
            {plural(totalRegistros, 'registro', 'registros')} · {plural(totalCampos, 'campo', 'campos')}
          </p>
        </div>
        <ArrowRightIcon className="text-muted-foreground size-4 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
      </div>
      {descricao && <p className="text-muted-foreground line-clamp-2 text-sm">{descricao}</p>}
      {relacionadas.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {relacionadas.map((relacionada) => (
            <Badge key={relacionada} variant="outline">
              → {relacionada}
            </Badge>
          ))}
        </div>
      )}
    </Link>
  );
}
