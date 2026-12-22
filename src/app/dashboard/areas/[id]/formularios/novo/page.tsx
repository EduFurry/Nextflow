import { ConstrutorFormulario } from '@/components/formularios/construtor-formulario';
import { PageHeader } from '@/components/page-header';
import { buttonVariants } from '@/components/ui/button';
import { papelNaArea } from '@/lib/acesso';
import { requireSession } from '@/lib/dal';
import { entidadesParaConstrutor } from '@/lib/formularios';
import { prisma } from '@/lib/prisma';
import { parseId } from '@/lib/schemas/comum';
import Link from 'next/link';
import { notFound } from 'next/navigation';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ entidade?: string }> };

export default async function Page({ params, searchParams }: Props) {
  const usuario = await requireSession();
  const areaId = parseId((await params).id);

  if (!areaId) notFound();

  // Só o dono altera a estrutura da área.
  if ((await papelNaArea(areaId, usuario.id)) !== 'dono') notFound();

  const [area, entidades] = await Promise.all([
    prisma.espacos_trabalho.findUniqueOrThrow({ where: { id: areaId }, select: { nome: true } }),
    entidadesParaConstrutor(areaId),
  ]);

  const entidadeSolicitada = (await searchParams).entidade;
  const entidadeInicial = entidades.some((entidade) => entidade.id === entidadeSolicitada) ? entidadeSolicitada : undefined;

  return (
    <>
      <PageHeader
        trilha={[
          { titulo: 'Minhas áreas', href: '/dashboard' },
          { titulo: area.nome, href: `/dashboard/areas/${areaId}` },
          { titulo: 'Formulários', href: `/dashboard/areas/${areaId}/formularios` },
          { titulo: 'Novo formulário' },
        ]}
      />
      <div className="flex flex-1 flex-col gap-6 p-4 pt-0 md:px-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Novo formulário</h1>
          <p className="text-muted-foreground text-sm">Monte o formulário arrastando os campos. A prévia mostra exatamente como ele vai ficar.</p>
        </div>

        {entidades.length ? (
          <ConstrutorFormulario areaId={areaId.toString()} entidades={entidades} entidadeInicial={entidadeInicial} />
        ) : (
          <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed p-10 text-center">
            <p className="text-muted-foreground text-sm">Esta área ainda não tem entidades. Crie uma para montar o formulário com os campos dela.</p>
            <Link href={`/dashboard/areas/${areaId}/entidades/nova`} className={buttonVariants()}>
              Nova entidade
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
