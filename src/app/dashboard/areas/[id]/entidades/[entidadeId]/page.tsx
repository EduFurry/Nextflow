import { PageHeader } from '@/components/page-header';
import { TelaRegistros } from '@/components/registros/tela-registros';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { papelNaArea, podeEditarRegistros } from '@/lib/acesso';
import { requireSession } from '@/lib/dal';
import { prisma } from '@/lib/prisma';
import { camposDaEntidade, chavesDeExibicao, layoutsDaEntidade, opcoesDeRelacionamento, paginaDeRegistros } from '@/lib/registros';
import { parseId } from '@/lib/schemas/comum';
import { Settings2Icon } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';

type Props = { params: Promise<{ id: string; entidadeId: string }>; searchParams: Promise<{ pagina?: string; formulario?: string }> };

export default async function Page({ params, searchParams }: Props) {
  const usuario = await requireSession();
  const { id, entidadeId: entidadeTexto } = await params;
  const areaId = parseId(id);
  const entidadeId = parseId(entidadeTexto);

  if (!areaId || !entidadeId) notFound();

  const papel = await papelNaArea(areaId, usuario.id);

  // Sem acesso e inexistente respondem igual, para não revelar que a área existe.
  if (!papel) notFound();

  const entidade = await prisma.entidades.findFirst({
    where: { id: entidadeId, Espaco_trabalho_id: areaId },
    select: { nome: true, descricao: true, espacos_trabalho: { select: { nome: true } } },
  });

  if (!entidade) notFound();

  const { pagina: paginaTexto, formulario } = await searchParams;
  const podeEditar = podeEditarRegistros(papel);
  const campos = await camposDaEntidade(entidadeId);
  const destinos = [...new Set(campos.flatMap((campo) => (campo.Entidade_destino_id ? [campo.Entidade_destino_id] : [])))];
  const chaves = await chavesDeExibicao(destinos);

  const [layouts, pagina, opcoes] = await Promise.all([
    // Quem só lê também recebe os layouts: a tabela usa os rótulos do formulário.
    layoutsDaEntidade(entidadeId, campos),
    paginaDeRegistros(entidadeId, campos, chaves, Number.parseInt(paginaTexto ?? '1', 10) || 1),
    podeEditar ? opcoesDeRelacionamento(destinos, chaves) : {},
  ]);

  const dono = papel === 'dono';

  return (
    <>
      <PageHeader
        trilha={[
          dono ? { titulo: 'Minhas áreas', href: '/dashboard' } : { titulo: 'Compartilhados comigo', href: '/dashboard/compartilhados' },
          { titulo: entidade.espacos_trabalho.nome, href: `/dashboard/areas/${areaId}` },
          { titulo: entidade.nome },
        ]}
      />
      <div className="flex flex-1 flex-col gap-6 p-4 pt-0 md:px-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{entidade.nome}</h1>
            {entidade.descricao && <p className="text-muted-foreground text-sm">{entidade.descricao}</p>}
          </div>
          {!podeEditar && <Badge variant="secondary">Pode ver</Badge>}
          {dono && (
            <Link href={`/dashboard/areas/${areaId}/entidades/${entidadeId}/editar`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              <Settings2Icon />
              Editar entidade
            </Link>
          )}
        </div>

        <TelaRegistros
          areaId={areaId.toString()}
          entidadeId={entidadeId.toString()}
          dono={dono}
          podeEditar={podeEditar}
          layouts={layouts}
          layoutInicial={formulario ?? null}
          colunas={campos.map((campo) => ({ chave: campo.chave, nome: campo.nome, tipo: campo.tipo }))}
          registros={pagina.registros}
          opcoes={opcoes}
          pagina={pagina.pagina}
          totalPaginas={pagina.totalPaginas}
          total={pagina.total}
        />
      </div>
    </>
  );
}
