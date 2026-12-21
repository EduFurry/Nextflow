import { AreaCard } from '@/components/areas/area-card';
import { PageHeader } from '@/components/page-header';
import { requireSession } from '@/lib/dal';
import { prisma } from '@/lib/prisma';
import { UsersIcon } from 'lucide-react';

export default async function Page() {
  const usuario = await requireSession();

  // Por enquanto, só áreas inteiras compartilhadas; entidades e formulários avulsos virão depois.
  const compartilhamentos = await prisma.membros_espaco.findMany({
    where: { Usuario_id: usuario.id },
    orderBy: { espacos_trabalho: { nome: 'asc' } },
    select: {
      permissao: true,
      espacos_trabalho: { select: { id: true, nome: true, usuarios: { select: { nome: true } }, _count: { select: { entidades: true } } } },
    },
  });

  return (
    <>
      <PageHeader trilha={[{ titulo: 'Compartilhados comigo' }]} />
      <div className="flex flex-1 flex-col gap-6 p-4 pt-0 md:px-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Compartilhados comigo</h1>
          <p className="text-muted-foreground text-sm">Áreas que outras pessoas compartilharam com você.</p>
        </div>

        {compartilhamentos.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-10 text-center">
            <UsersIcon className="text-muted-foreground size-10" />
            <p className="font-medium">Nada foi compartilhado com você ainda</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
            {compartilhamentos.map(({ permissao, espacos_trabalho: area }) => (
              <AreaCard
                key={area.id}
                id={area.id}
                nome={area.nome}
                totalEntidades={area._count.entidades}
                compartilhada
                detalhe={`de ${area.usuarios.nome}`}
                selo={permissao === 'edicao' ? 'Pode editar' : 'Pode ver'}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
