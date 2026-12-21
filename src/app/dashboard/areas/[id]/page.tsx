import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { papelNaArea } from '@/lib/acesso';
import { requireSession } from '@/lib/dal';
import { formatarData } from '@/lib/helpers';
import { prisma } from '@/lib/prisma';
import { parseId } from '@/lib/schemas/comum';
import { DatabaseIcon, PlusIcon } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await requireSession();
  const areaId = parseId((await params).id);

  if (!areaId) notFound();

  const papel = await papelNaArea(areaId, usuario.id);

  // Sem acesso e inexistente respondem igual, para não revelar que a área existe.
  if (!papel) notFound();

  const area = await prisma.espacos_trabalho.findUniqueOrThrow({
    where: { id: areaId },
    select: {
      nome: true,
      descricao: true,
      entidades: {
        orderBy: { nome: 'asc' },
        select: {
          id: true,
          nome: true,
          descricao: true,
          criado_em: true,
          campos: { orderBy: { ordem: 'asc' }, select: { entidade_destino: { select: { nome: true } } } },
        },
      },
    },
  });

  const dono = papel === 'dono';
  const novaEntidadeHref = `/dashboard/areas/${areaId}/entidades/nova`;

  return (
    <>
      <PageHeader
        trilha={[
          dono ? { titulo: 'Minhas áreas', href: '/dashboard' } : { titulo: 'Compartilhados comigo', href: '/dashboard/compartilhados' },
          { titulo: area.nome },
        ]}
      />
      <div className="flex flex-1 flex-col gap-6 p-4 pt-0 md:px-8">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight">{area.nome}</h1>
            {area.descricao && <p className="text-muted-foreground text-sm">{area.descricao}</p>}
          </div>
          {!dono && <Badge variant="secondary">{papel === 'edicao' ? 'Pode editar' : 'Pode ver'}</Badge>}
        </div>

        <nav className="flex gap-1 border-b" aria-label="Seções da área">
          <span className="border-primary -mb-px border-b-2 px-3 py-2 text-sm font-medium" aria-current="page">
            Entidades
          </span>
          <span className="text-muted-foreground px-3 py-2 text-sm" title="Em breve">
            Formulários
          </span>
        </nav>

        {area.entidades.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed p-10 text-center">
            <DatabaseIcon className="text-muted-foreground size-10" />
            <div className="space-y-1">
              <p className="font-medium">Nenhuma entidade nesta área</p>
              <p className="text-muted-foreground max-w-sm text-sm">
                {dono
                  ? 'Entidades são como planilhas: defina os campos (colunas) e depois cadastre os registros.'
                  : 'O dono da área ainda não criou entidades.'}
              </p>
            </div>
            {dono && (
              <Link href={novaEntidadeHref} className={buttonVariants()}>
                <PlusIcon />
                Nova entidade
              </Link>
            )}
          </div>
        ) : (
          <div className="grid gap-3">
            {dono && (
              <Link href={novaEntidadeHref} className={buttonVariants({ className: 'justify-self-end' })}>
                <PlusIcon />
                Nova entidade
              </Link>
            )}
            <div className="rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead className="text-right">Campos</TableHead>
                    <TableHead className="hidden md:table-cell">Relaciona com</TableHead>
                    <TableHead className="hidden sm:table-cell">Criada em</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {area.entidades.map((entidade) => {
                    const relacionadas = [...new Set(entidade.campos.flatMap((campo) => (campo.entidade_destino ? [campo.entidade_destino.nome] : [])))];

                    return (
                      <TableRow key={entidade.id}>
                        <TableCell className="max-w-xs">
                          <p className="truncate font-medium">{entidade.nome}</p>
                          {entidade.descricao && <p className="text-muted-foreground truncate text-xs">{entidade.descricao}</p>}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{entidade.campos.length}</TableCell>
                        <TableCell className="hidden md:table-cell">
                          {relacionadas.length ? (
                            <div className="flex flex-wrap gap-1">
                              {relacionadas.map((nome) => (
                                <Badge key={nome} variant="outline">
                                  {nome}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="text-muted-foreground hidden sm:table-cell">{formatarData(entidade.criado_em)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
