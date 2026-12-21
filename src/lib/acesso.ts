import 'server-only';

import { prisma } from '@/lib/prisma';

/**
 * Papel do usuário em uma área de trabalho:
 * - `dono`: criou a área; único que altera a estrutura.
 * - `leitura` / `edicao`: recebeu a área inteira por compartilhamento.
 */
export type PapelArea = 'dono' | 'leitura' | 'edicao';

/**
 * Descobre o papel do usuário na área.
 *
 * @returns O papel, ou `null` se a área não existir ou o usuário não tiver acesso
 *          (os dois casos são tratados igual, para não revelar a existência da área).
 */
export async function papelNaArea(areaId: bigint, usuarioId: bigint): Promise<PapelArea | null> {
  const area = await prisma.espacos_trabalho.findUnique({
    where: { id: areaId },
    select: { Usuario_criador_id: true, membros_espaco: { where: { Usuario_id: usuarioId }, select: { permissao: true } } },
  });

  if (!area) return null;
  if (area.Usuario_criador_id === usuarioId) return 'dono';

  return area.membros_espaco[0]?.permissao ?? null;
}

/** Áreas das quais o usuário é dono, para a navegação. */
export async function areasDoUsuario(usuarioId: bigint) {
  return prisma.espacos_trabalho.findMany({ where: { Usuario_criador_id: usuarioId }, orderBy: { nome: 'asc' }, select: { id: true, nome: true } });
}
