import { ConstrutorFormulario } from '@/components/formularios/construtor-formulario';
import { PageHeader } from '@/components/page-header';
import { papelNaArea } from '@/lib/acesso';
import { requireSession } from '@/lib/dal';
import { entidadesParaConstrutor, formularioParaConstrutor } from '@/lib/formularios';
import { prisma } from '@/lib/prisma';
import { parseId } from '@/lib/schemas/comum';
import { notFound } from 'next/navigation';

type Props = { params: Promise<{ id: string; formularioId: string }> };

export default async function Page({ params }: Props) {
  const usuario = await requireSession();
  const { id, formularioId } = await params;
  const areaId = parseId(id);
  const idFormulario = parseId(formularioId);

  if (!areaId || !idFormulario) notFound();

  // Só o dono altera a estrutura da área.
  if ((await papelNaArea(areaId, usuario.id)) !== 'dono') notFound();

  const [area, entidades, formulario] = await Promise.all([
    prisma.espacos_trabalho.findUniqueOrThrow({ where: { id: areaId }, select: { nome: true } }),
    entidadesParaConstrutor(areaId),
    formularioParaConstrutor(idFormulario, areaId),
  ]);

  if (!formulario) notFound();

  return (
    <>
      <PageHeader
        trilha={[
          { titulo: 'Minhas áreas', href: '/dashboard' },
          { titulo: area.nome, href: `/dashboard/areas/${areaId}` },
          { titulo: 'Formulários', href: `/dashboard/areas/${areaId}/formularios` },
          { titulo: formulario.nome },
        ]}
      />
      <div className="flex flex-1 flex-col gap-6 p-4 pt-0 md:px-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Editar formulário</h1>
          <p className="text-muted-foreground text-sm">Mude a disposição, os rótulos e as regras dos campos. Os registros já salvos não são afetados.</p>
        </div>

        <ConstrutorFormulario areaId={areaId.toString()} entidades={entidades} formulario={formulario} />
      </div>
    </>
  );
}
