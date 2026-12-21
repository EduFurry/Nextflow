import { Badge } from '@/components/ui/badge';
import { FolderIcon, UsersIcon } from 'lucide-react';
import Link from 'next/link';

type Props = {
  id: bigint;
  nome: string;
  totalEntidades: number;
  compartilhada?: boolean;
  /** Texto auxiliar abaixo do nome (ex.: data ou dono). */
  detalhe: string;
  /** Selo opcional, ex.: permissão de quem recebeu o compartilhamento. */
  selo?: string;
};

/** Cartão de área de trabalho no estilo "pasta". */
export function AreaCard({ id, nome, totalEntidades, compartilhada, detalhe, selo }: Props) {
  return (
    <Link
      href={`/dashboard/areas/${id}`}
      className="group hover:bg-muted/60 focus-visible:ring-ring/50 flex flex-col items-center gap-2 rounded-xl p-4 text-center transition-colors outline-none focus-visible:ring-3">
      <div className="relative">
        <FolderIcon className="size-20 fill-amber-400 stroke-amber-500 stroke-1 transition-transform group-hover:scale-105 dark:fill-amber-500 dark:stroke-amber-600" />
        <span className="absolute bottom-3 left-3 text-xs font-medium text-amber-950">{totalEntidades}</span>
        {compartilhada && <UsersIcon className="absolute right-3 bottom-3 size-3.5 text-amber-950" aria-label="Compartilhada" />}
      </div>
      <div className="w-full min-w-0 space-y-0.5">
        <p className="truncate text-sm font-medium">{nome}</p>
        <p className="text-muted-foreground truncate text-xs">{detalhe}</p>
        {selo && (
          <Badge variant="secondary" className="mt-1">
            {selo}
          </Badge>
        )}
      </div>
    </Link>
  );
}
