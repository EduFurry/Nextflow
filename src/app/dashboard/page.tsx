import { AreaCard } from '@/components/areas/area-card';
import { NovaAreaDialog } from '@/components/areas/nova-area-dialog';
import { PageHeader } from '@/components/page-header';
import { requireSession } from '@/lib/dal';
import { formatarData } from '@/lib/helpers';
import { prisma } from '@/lib/prisma';
import { FolderOpenIcon } from 'lucide-react';

export default async function Page() {
  // A checagem no layout não basta sozinha: cada página valida a sessão também.
  const usuario = await requireSession();

  const areas = await prisma.espacos_trabalho.findMany({
    where: { Usuario_criador_id: usuario.id },
    orderBy: { nome: 'asc' },
    select: { id: true, nome: true, criado_em: true, _count: { select: { entidades: true, membros_espaco: true } } },
  });

  return (
    <>
      <PageHeader trilha={[{ titulo: 'Minhas áreas' }]} />
      <div className="flex flex-1 flex-col gap-6 p-4 pt-0 md:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Minhas áreas</h1>
            <p className="text-muted-foreground text-sm">Suas áreas de trabalho particulares e as que você compartilhou.</p>
          </div>
          {areas.length > 0 && <NovaAreaDialog />}
        </div>

        {areas.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-10 text-center">
            <FolderOpenIcon className="text-muted-foreground size-10" />
            <div className="space-y-1">
              <p className="font-medium">Você ainda não tem áreas de trabalho</p>
              <p className="text-muted-foreground max-w-sm text-sm">
                Crie uma área para organizar suas entidades e formulários, como Clientes, Produtos ou Vendas.
              </p>
            </div>
            <NovaAreaDialog />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
            {areas.map((area) => (
              <AreaCard
                key={area.id}
                id={area.id}
                nome={area.nome}
                totalEntidades={area._count.entidades}
                compartilhada={area._count.membros_espaco > 0}
                detalhe={formatarData(area.criado_em)}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
