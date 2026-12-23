import 'server-only';

import type { Prisma } from '@/../prisma/prisma/client';
import { prisma } from '@/lib/prisma';

/**
 * Regras de integridade e concorrência:
 *
 * - **Travas por entidade.** Toda gravação de registro (e de layout de formulário) trava a
 *   linha da entidade em modo compartilhado; toda mudança de estrutura (editar ou excluir a
 *   entidade) trava em modo exclusivo. Assim, uma mudança de estrutura espera as gravações em
 *   andamento terminarem, e novas gravações esperam a estrutura mudar — nunca se misturam.
 * - **O banco é a última palavra.** As chaves estrangeiras de vínculos e de destino de
 *   relacionamento são RESTRICT: mesmo que uma verificação da aplicação perca uma corrida,
 *   o MariaDB recusa apagar o que ainda é referenciado (erro P2003).
 */

export type Banco = Prisma.TransactionClient | typeof prisma;

/** Erro de regra de negócio lançado dentro de uma transação: desfaz tudo e vira mensagem ao usuário. */
export class ErroIntegridade extends Error {}

/** Mensagem para quando as tentativas se esgotam por conflito com outra gravação simultânea. */
export const MENSAGEM_CONFLITO = 'Outra pessoa alterou estes dados ao mesmo tempo. Tente novamente.';

/**
 * Conflito de concorrência no MariaDB: a transação foi abortada e pode ser repetida.
 * 1020 = a linha mudou depois do início da transação (snapshot isolation, padrão desde o 11.8);
 * 1213 = deadlock; 1205 = tempo de espera por trava esgotado.
 */
export function conflitoDeConcorrencia(erro: unknown) {
  if (typeof erro !== 'object' || erro === null) return false;

  const { message, meta } = erro as { message?: unknown; meta?: { code?: unknown } };

  return ['1020', '1213', '1205'].includes(String(meta?.code)) || /Code: `(1020|1213|1205)`/.test(String(message));
}

/**
 * Executa uma transação interativa, repetindo-a (até 3 vezes) quando o banco a aborta por
 * conflito com outra gravação simultânea. Na repetição, as verificações enxergam o estado novo.
 */
export async function emTransacao<T>(operacao: (tx: Prisma.TransactionClient) => Promise<T>, tentativas = 3): Promise<T> {
  for (let tentativa = 1; ; tentativa++) {
    try {
      return await prisma.$transaction(operacao);
    } catch (erro) {
      if (tentativa >= tentativas || !conflitoDeConcorrencia(erro)) throw erro;
    }
  }
}

/** O banco recusou a operação por chave estrangeira (algo ainda é referenciado ou deixou de existir). */
export function violouChaveEstrangeira(erro: unknown) {
  return typeof erro === 'object' && erro !== null && 'code' in erro && erro.code === 'P2003';
}

/**
 * Trava a linha da entidade até o fim da transação.
 * `compartilhada` para gravar registros; `exclusiva` para mudar a estrutura.
 *
 * @returns `false` se a entidade não existir.
 */
export async function travarEntidade(tx: Prisma.TransactionClient, entidadeId: bigint, modo: 'compartilhada' | 'exclusiva') {
  const linhas =
    modo === 'exclusiva'
      ? await tx.$queryRaw<{ id: bigint }[]>`SELECT id FROM entidades WHERE id = ${entidadeId} FOR UPDATE`
      : await tx.$queryRaw<{ id: bigint }[]>`SELECT id FROM entidades WHERE id = ${entidadeId} LOCK IN SHARE MODE`;

  return linhas.length > 0;
}

/**
 * Quantos registros têm valor em cada campo da entidade, pelo ID do campo — inclusive
 * campos ocultos. Campos simples: chave presente em `registros.dados`. Relacionamentos:
 * vínculos em `registros_relacionamentos`.
 */
export async function valoresPorCampo(db: Banco, entidadeId: bigint): Promise<Map<bigint, number>> {
  const [campos, chavesUsadas] = await Promise.all([
    db.campos_entidade.findMany({ where: { Entidade_id: entidadeId }, select: { id: true, chave: true, tipo: true } }),
    db.$queryRaw<{ chave: string; total: bigint }[]>`
      SELECT k.chave, COUNT(*) AS total
      FROM registros r,
           JSON_TABLE(JSON_KEYS(r.dados), '$[*]' COLUMNS (chave VARCHAR(100) PATH '$')) AS k
      WHERE r.Entidade_id = ${entidadeId}
      GROUP BY k.chave`,
  ]);
  const vinculos = await db.registros_relacionamentos.groupBy({
    by: ['Campo_entidade_id'],
    where: { Campo_entidade_id: { in: campos.filter((campo) => campo.tipo === 'relacionamento').map((campo) => campo.id) } },
    _count: { _all: true },
  });

  const totalPorChave = new Map(chavesUsadas.map((linha) => [linha.chave, Number(linha.total)]));
  const totalPorVinculo = new Map(vinculos.map((linha) => [linha.Campo_entidade_id, linha._count._all]));

  return new Map(
    campos.map((campo) => [campo.id, campo.tipo === 'relacionamento' ? (totalPorVinculo.get(campo.id) ?? 0) : (totalPorChave.get(campo.chave) ?? 0)])
  );
}

export type Referencia = { entidade: string; total: number };

/**
 * Registros de OUTRAS entidades que apontam para registros desta entidade (todos os vínculos,
 * inclusive de campos ocultos). Se houver algum, a entidade não pode ser excluída.
 */
export async function referenciasExternasAEntidade(db: Banco, entidadeId: bigint): Promise<Referencia[]> {
  const linhas = await db.$queryRaw<{ entidade: string; total: bigint }[]>`
    SELECT e.nome AS entidade, COUNT(*) AS total
    FROM registros_relacionamentos rr
    JOIN registros destino ON destino.id = rr.Registro_destino_id
    JOIN campos_entidade c ON c.id = rr.Campo_entidade_id
    JOIN entidades e ON e.id = c.Entidade_id
    WHERE destino.Entidade_id = ${entidadeId} AND c.Entidade_id <> ${entidadeId}
    GROUP BY e.id, e.nome
    ORDER BY e.nome`;

  return linhas.map((linha) => ({ entidade: linha.entidade, total: Number(linha.total) }));
}

/** Registros de OUTRAS entidades que apontam para este registro. Se houver algum, ele não pode ser excluído. */
export async function referenciasExternasAoRegistro(db: Banco, registroId: bigint, entidadeId: bigint): Promise<Referencia[]> {
  const linhas = await db.$queryRaw<{ entidade: string; total: bigint }[]>`
    SELECT e.nome AS entidade, COUNT(*) AS total
    FROM registros_relacionamentos rr
    JOIN campos_entidade c ON c.id = rr.Campo_entidade_id
    JOIN entidades e ON e.id = c.Entidade_id
    WHERE rr.Registro_destino_id = ${registroId} AND c.Entidade_id <> ${entidadeId}
    GROUP BY e.id, e.nome
    ORDER BY e.nome`;

  return linhas.map((linha) => ({ entidade: linha.entidade, total: Number(linha.total) }));
}

/** "1 registro de Venda aponta" / "3 registros de Venda e 1 registro de Pedido apontam". */
export function descreverReferencias(referencias: Referencia[]) {
  const total = referencias.reduce((soma, referencia) => soma + referencia.total, 0);
  const partes = referencias.map(({ entidade, total }) => `${total} ${total === 1 ? 'registro' : 'registros'} de ${entidade}`).join(' e ');

  return `${partes} ${total === 1 ? 'aponta' : 'apontam'}`;
}

/** Campos de outras entidades que apontam para esta (inclusive ocultos), com a entidade de cada um. */
export async function camposQueApontamPara(db: Banco, entidadeId: bigint) {
  return db.campos_entidade.findMany({
    where: { Entidade_destino_id: entidadeId, Entidade_id: { not: entidadeId } },
    orderBy: [{ entidade: { nome: 'asc' } }, { nome: 'asc' }],
    select: { id: true, nome: true, excluido_em: true, entidade: { select: { nome: true } } },
  });
}
