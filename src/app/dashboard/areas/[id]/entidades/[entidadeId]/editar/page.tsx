import { EntidadeForm } from '@/components/entidades/entidade-form';
import { ExcluirEntidade } from '@/components/entidades/excluir-entidade';
import { PageHeader } from '@/components/page-header';
import { papelNaArea } from '@/lib/acesso';
import { requireSession } from '@/lib/dal';
import { camposQueApontamPara, descreverReferencias, referenciasExternasAEntidade, valoresPorCampo } from '@/lib/integridade';
import { prisma } from '@/lib/prisma';
import { parseId } from '@/lib/schemas/comum';
import type { TipoCampo } from '@/lib/schemas/entidades';
import { notFound } from 'next/navigation';

type Props = { params: Promise<{ id: string; entidadeId: string }> };

export default async function Page({ params }: Props) {
  const usuario = await requireSession();
  const { id, entidadeId: entidadeTexto } = await params;
  const areaId = parseId(id);
  const entidadeId = parseId(entidadeTexto);

  if (!areaId || !entidadeId) notFound();

  // Só o dono altera a estrutura da área.
  if ((await papelNaArea(areaId, usuario.id)) !== 'dono') notFound();

  const entidade = await prisma.entidades.findFirst({
    where: { id: entidadeId, Espaco_trabalho_id: areaId },
    select: {
      nome: true,
      descricao: true,
      espacos_trabalho: { select: { nome: true } },
      campos: {
        where: { excluido_em: null },
        orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
        select: { id: true, nome: true, tipo: true, obrigatorio: true, Entidade_destino_id: true },
      },
      _count: { select: { registros: true, formularios: true, campos: { where: { excluido_em: { not: null } } } } },
    },
  });

  if (!entidade) notFound();

  const [valores, referencias, apontam, entidadesDoDono] = await Promise.all([
    valoresPorCampo(prisma, entidadeId),
    referenciasExternasAEntidade(prisma, entidadeId),
    camposQueApontamPara(prisma, entidadeId),
    // Relacionamentos podem apontar para entidades de qualquer área do mesmo dono.
    prisma.entidades.findMany({
      where: { espacos_trabalho: { Usuario_criador_id: usuario.id } },
      orderBy: [{ espacos_trabalho: { nome: 'asc' } }, { nome: 'asc' }],
      select: { id: true, nome: true, espacos_trabalho: { select: { nome: true } } },
    }),
  ]);

  const destinos = entidadesDoDono.map((item) => ({ id: item.id.toString(), nome: item.nome, area: item.espacos_trabalho.nome }));
  const camposOcultos = entidade._count.campos;

  return (
    <>
      <PageHeader
        trilha={[
          { titulo: 'Minhas áreas', href: '/dashboard' },
          { titulo: entidade.espacos_trabalho.nome, href: `/dashboard/areas/${areaId}` },
          { titulo: entidade.nome, href: `/dashboard/areas/${areaId}/entidades/${entidadeId}` },
          { titulo: 'Editar' },
        ]}
      />
      <div className="flex flex-1 flex-col gap-8 p-4 pt-0 md:px-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Editar entidade</h1>
          <p className="text-muted-foreground text-sm">
            Alterar a estrutura não apaga dados: campos excluídos ficam ocultos e seus valores continuam guardados.
            {camposOcultos > 0 && ` Esta entidade tem ${camposOcultos} ${camposOcultos === 1 ? 'campo oculto' : 'campos ocultos'}.`}
          </p>
        </div>

        <EntidadeForm
          areaId={areaId.toString()}
          destinos={destinos}
          entidade={{
            id: entidadeId.toString(),
            nome: entidade.nome,
            descricao: entidade.descricao ?? '',
            campos: entidade.campos.map((campo) => ({
              id: campo.id.toString(),
              nome: campo.nome,
              tipo: campo.tipo as TipoCampo,
              obrigatorio: campo.obrigatorio,
              Entidade_destino_id: campo.Entidade_destino_id?.toString() ?? null,
              valores: valores.get(campo.id) ?? 0,
            })),
          }}
        />

        <ExcluirEntidade
          entidadeId={entidadeId.toString()}
          nome={entidade.nome}
          bloqueio={referencias.length ? `${descreverReferencias(referencias)} para registros desta entidade.` : null}
          totalRegistros={entidade._count.registros}
          totalFormularios={entidade._count.formularios}
          camposOcultados={apontam.filter((campo) => !campo.excluido_em).map((campo) => `${campo.entidade.nome} › ${campo.nome}`)}
        />
      </div>
    </>
  );
}
