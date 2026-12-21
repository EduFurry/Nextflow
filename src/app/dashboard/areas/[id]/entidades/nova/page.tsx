import { NovaEntidadeForm } from '@/components/entidades/nova-entidade-form';
import { PageHeader } from '@/components/page-header';
import { papelNaArea } from '@/lib/acesso';
import { requireSession } from '@/lib/dal';
import { prisma } from '@/lib/prisma';
import { parseId } from '@/lib/schemas/comum';
import { notFound } from 'next/navigation';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await requireSession();
  const areaId = parseId((await params).id);

  if (!areaId) notFound();

  // Só o dono altera a estrutura da área.
  if ((await papelNaArea(areaId, usuario.id)) !== 'dono') notFound();

  const [area, entidadesDoDono] = await Promise.all([
    prisma.espacos_trabalho.findUniqueOrThrow({ where: { id: areaId }, select: { nome: true } }),
    // Relacionamentos podem apontar para entidades de qualquer área do mesmo dono.
    prisma.entidades.findMany({
      where: { espacos_trabalho: { Usuario_criador_id: usuario.id } },
      orderBy: [{ espacos_trabalho: { nome: 'asc' } }, { nome: 'asc' }],
      select: { id: true, nome: true, espacos_trabalho: { select: { nome: true } } },
    }),
  ]);

  const destinos = entidadesDoDono.map((entidade) => ({ id: entidade.id.toString(), nome: entidade.nome, area: entidade.espacos_trabalho.nome }));

  return (
    <>
      <PageHeader
        trilha={[{ titulo: 'Minhas áreas', href: '/dashboard' }, { titulo: area.nome, href: `/dashboard/areas/${areaId}` }, { titulo: 'Nova entidade' }]}
      />
      <div className="flex flex-1 flex-col gap-6 p-4 pt-0 md:px-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Nova entidade</h1>
          <p className="text-muted-foreground text-sm">em {area.nome}</p>
        </div>
        <NovaEntidadeForm areaId={areaId.toString()} destinos={destinos} />
      </div>
    </>
  );
}
