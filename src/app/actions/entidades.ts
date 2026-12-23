'use server';

import type { Prisma } from '@/../prisma/prisma/client';
import type { EstadoAcao } from '@/app/actions/areas';
import { papelNaArea, papelNaEntidade } from '@/lib/acesso';
import { verifySession } from '@/lib/dal';
import {
  camposQueApontamPara,
  conflitoDeConcorrencia,
  descreverReferencias,
  emTransacao,
  ErroIntegridade,
  MENSAGEM_CONFLITO,
  referenciasExternasAEntidade,
  travarEntidade,
  valoresPorCampo,
  violouChaveEstrangeira,
} from '@/lib/integridade';
import { prisma } from '@/lib/prisma';
import { parseId } from '@/lib/schemas/comum';
import { edicaoEntidadeSchema, novaEntidadeSchema } from '@/lib/schemas/entidades';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { randomUUID } from 'node:crypto';

const SEM_PERMISSAO = 'Você não tem permissão para alterar esta entidade.';
const TELA_DESATUALIZADA = 'A entidade foi alterada em outra tela. Recarregue a página e tente de novo.';

type CampoInformado = { tipo: string; Entidade_destino_id?: string | null };

/**
 * Destinos dos campos de relacionamento: só entidades de áreas do mesmo dono.
 *
 * @returns Os destinos convertidos (na ordem dos campos; `null` nos campos simples), ou `null` se algum for inválido.
 */
async function validarDestinos(campos: CampoInformado[], donoId: bigint, db: Prisma.TransactionClient | typeof prisma = prisma) {
  const destinos = campos.map((campo) => (campo.tipo === 'relacionamento' ? parseId(campo.Entidade_destino_id) : null));

  if (destinos.some((destino, i) => campos[i].tipo === 'relacionamento' && !destino)) return null;

  const unicos = [...new Set(destinos.filter((destino) => destino !== null))];

  if (unicos.length && (await db.entidades.count({ where: { id: { in: unicos }, espacos_trabalho: { Usuario_criador_id: donoId } } })) !== unicos.length)
    return null;

  return destinos;
}

/**
 * Cria uma entidade com seus campos, em uma única gravação.
 *
 * Regras:
 * - só o dono da área cria entidades nela;
 * - o nome da entidade não se repete na mesma área;
 * - cada campo recebe um UUID como chave (identidade imutável, independente do nome);
 * - campos de relacionamento só podem apontar para entidades de áreas do mesmo dono.
 */
export async function criarEntidade(dados: unknown): Promise<EstadoAcao> {
  const usuario = await verifySession();

  if (!usuario) return { erro: 'Sua sessão expirou. Entre novamente.' };

  const resultado = novaEntidadeSchema.safeParse(dados);

  if (!resultado.success) return { erro: resultado.error.issues[0]?.message ?? 'Dados inválidos.' };

  const { nome, descricao, campos } = resultado.data;
  const areaId = parseId(resultado.data.Espaco_trabalho_id);

  if (!areaId || (await papelNaArea(areaId, usuario.id)) !== 'dono') return { erro: 'Você não tem permissão para criar entidades nesta área.' };

  const destinos = await validarDestinos(campos, usuario.id);

  if (!destinos) return { erro: 'Uma das entidades relacionadas não existe ou não pertence a você.' };

  const existente = await prisma.entidades.findFirst({ where: { Espaco_trabalho_id: areaId, nome }, select: { id: true } });

  if (existente) return { erro: `Já existe uma entidade chamada "${nome}" nesta área.` };

  try {
    await prisma.entidades.create({
      data: {
        Espaco_trabalho_id: areaId,
        nome,
        descricao,
        Usuario_criador_id: usuario.id,
        campos: {
          create: campos.map((campo, ordem) => ({
            nome: campo.nome,
            chave: randomUUID(),
            tipo: campo.tipo,
            obrigatorio: campo.obrigatorio,
            Entidade_destino_id: destinos[ordem],
            ordem,
          })),
        },
      },
    });
  } catch (erro) {
    return { erro: violouChaveEstrangeira(erro) ? 'Uma das entidades relacionadas não existe mais.' : 'Não foi possível criar a entidade. Tente novamente.' };
  }

  revalidatePath(`/dashboard/areas/${areaId}`);
  redirect(`/dashboard/areas/${areaId}`);
}

/** Acrescenta campos que passaram a ser obrigatórios ao fim dos formulários que ainda não os têm (uma linha inteira cada). */
async function incluirNosFormularios(tx: Prisma.TransactionClient, entidadeId: bigint, camposIds: bigint[]) {
  const formularios = await tx.formularios.findMany({
    where: { Entidade_id: entidadeId },
    select: { id: true, campos_formulario: { select: { Campo_entidade_id: true, linha: true } } },
  });

  for (const formulario of formularios) {
    const presentes = new Set(formulario.campos_formulario.map((item) => item.Campo_entidade_id));
    const faltando = camposIds.filter((id) => !presentes.has(id));
    let linha = Math.max(-1, ...formulario.campos_formulario.map((item) => item.linha)) + 1;

    if (faltando.length)
      await tx.campos_formulario.createMany({
        data: faltando.map((campoId) => ({ Formulario_id: formulario.id, Campo_entidade_id: campoId, linha: linha++, ordem: 0, largura: 12 })),
      });
  }
}

/**
 * Salva a estrutura de uma entidade. Só o dono altera.
 *
 * - Renomear campos é livre: a chave (UUID) não muda, os valores continuam ligados.
 * - Campos novos ganham um UUID novo, mesmo que tenham o nome de um campo excluído.
 * - Excluir um campo = ocultá-lo: definição, chave e valores ficam guardados; ele sai dos formulários.
 * - O tipo de um campo com valores, e o destino de um relacionamento com vínculos, não mudam.
 * - Campo que passa a ser obrigatório entra nos formulários que ainda não o têm.
 *
 * Tudo numa transação com a entidade travada em modo exclusivo: nenhuma gravação de
 * registro acontece no meio da mudança.
 */
export async function editarEntidade(entidadeIdTexto: unknown, dados: unknown): Promise<EstadoAcao> {
  const usuario = await verifySession();

  if (!usuario) return { erro: 'Sua sessão expirou. Entre novamente.' };

  const entidadeId = parseId(entidadeIdTexto);
  const resultado = edicaoEntidadeSchema.safeParse(dados);
  const acesso = entidadeId ? await papelNaEntidade(entidadeId, usuario.id) : null;

  if (!entidadeId || acesso?.papel !== 'dono') return { erro: SEM_PERMISSAO };
  if (!resultado.success) return { erro: resultado.error.issues[0]?.message ?? 'Dados inválidos.' };

  const { nome, descricao, campos, excluir } = resultado.data;

  try {
    await emTransacao(async (tx) => {
      if (!(await travarEntidade(tx, entidadeId, 'exclusiva'))) throw new ErroIntegridade(SEM_PERMISSAO);

      const atuais = await tx.campos_entidade.findMany({
        where: { Entidade_id: entidadeId, excluido_em: null },
        select: { id: true, nome: true, tipo: true, obrigatorio: true, Entidade_destino_id: true },
      });
      const visiveis = new Map(atuais.map((campo) => [campo.id.toString(), campo]));
      const informados = [...campos.flatMap((campo) => (campo.id ? [campo.id] : [])), ...excluir];

      // Cada campo visível aparece exatamente uma vez: mantido ou excluído.
      if (new Set(informados).size !== informados.length || informados.length !== visiveis.size || informados.some((id) => !visiveis.has(id)))
        throw new ErroIntegridade(TELA_DESATUALIZADA);

      const destinos = await validarDestinos(campos, usuario.id, tx);

      if (!destinos) throw new ErroIntegridade('Uma das entidades relacionadas não existe ou não pertence a você.');

      // Mudanças que exigem campo sem valores.
      const mudaTipo = (i: number) => visiveis.get(campos[i].id!)!.tipo !== campos[i].tipo;
      const mudaDestino = (i: number) => campos[i].tipo === 'relacionamento' && visiveis.get(campos[i].id!)!.Entidade_destino_id !== destinos[i];
      const sensiveis = campos.flatMap((campo, i) => (campo.id && (mudaTipo(i) || mudaDestino(i)) ? [i] : []));
      const valores = sensiveis.length ? await valoresPorCampo(tx, entidadeId) : new Map<bigint, number>();

      for (const i of sensiveis) {
        const atual = visiveis.get(campos[i].id!)!;
        const total = valores.get(atual.id) ?? 0;

        if (total && mudaTipo(i))
          throw new ErroIntegridade(`O tipo do campo "${atual.nome}" não pode mudar: ${total} ${total === 1 ? 'registro tem' : 'registros têm'} valor nele.`);
        if (total && mudaDestino(i))
          throw new ErroIntegridade(`A entidade relacionada do campo "${atual.nome}" não pode mudar: há ${total} ${total === 1 ? 'vínculo' : 'vínculos'}.`);
      }

      if (await tx.entidades.findFirst({ where: { Espaco_trabalho_id: acesso.areaId, nome, id: { not: entidadeId } }, select: { id: true } }))
        throw new ErroIntegridade(`Já existe uma entidade chamada "${nome}" nesta área.`);

      // Excluir = ocultar. Os valores nos registros e os vínculos ficam intactos.
      const idsExcluir = excluir.map((id) => visiveis.get(id)!.id);

      if (idsExcluir.length) {
        await tx.campos_entidade.updateMany({ where: { id: { in: idsExcluir } }, data: { excluido_em: new Date() } });
        await tx.campos_formulario.deleteMany({ where: { Campo_entidade_id: { in: idsExcluir } } });
      }

      const novosObrigatorios: bigint[] = [];

      for (const [ordem, campo] of campos.entries()) {
        const definicao = { nome: campo.nome, tipo: campo.tipo, obrigatorio: campo.obrigatorio, Entidade_destino_id: destinos[ordem], ordem };

        if (campo.id) {
          const atual = visiveis.get(campo.id)!;

          // A chave nunca é alterada aqui.
          await tx.campos_entidade.update({ where: { id: atual.id }, data: definicao });
          if (campo.obrigatorio && !atual.obrigatorio) novosObrigatorios.push(atual.id);
        } else {
          const criado = await tx.campos_entidade.create({ data: { ...definicao, Entidade_id: entidadeId, chave: randomUUID() }, select: { id: true } });

          if (campo.obrigatorio) novosObrigatorios.push(criado.id);
        }
      }

      if (novosObrigatorios.length) await incluirNosFormularios(tx, entidadeId, novosObrigatorios);

      await tx.entidades.update({ where: { id: entidadeId }, data: { nome, descricao } });
    });
  } catch (erro) {
    if (erro instanceof ErroIntegridade) return { erro: erro.message };
    if (conflitoDeConcorrencia(erro)) return { erro: MENSAGEM_CONFLITO };
    if (violouChaveEstrangeira(erro)) return { erro: 'Uma das entidades relacionadas não existe mais. Recarregue a página.' };

    return { erro: 'Não foi possível salvar a entidade. Tente novamente.' };
  }

  revalidatePath('/dashboard', 'layout');
  redirect(`/dashboard/areas/${acesso.areaId}/entidades/${entidadeId}`);
}

/**
 * Exclui uma entidade de fato, com seus campos, formulários e registros.
 *
 * - Recusada enquanto registros de OUTRAS entidades apontarem para registros dela
 *   (todos os vínculos contam, inclusive de campos ocultos).
 * - Sem vínculos, os campos de outras entidades que apontam para ela ficam ocultos e sem
 *   destino: ninguém fica apontando para uma entidade que não existe.
 * - As chaves estrangeiras RESTRICT garantem a regra mesmo com gravações simultâneas.
 */
export async function excluirEntidade(entidadeIdTexto: unknown): Promise<EstadoAcao> {
  const usuario = await verifySession();

  if (!usuario) return { erro: 'Sua sessão expirou. Entre novamente.' };

  const entidadeId = parseId(entidadeIdTexto);
  const acesso = entidadeId ? await papelNaEntidade(entidadeId, usuario.id) : null;

  if (!entidadeId || acesso?.papel !== 'dono') return { erro: SEM_PERMISSAO };

  const bloqueio = (referencias: string) => `Não é possível excluir: ${referencias} para registros desta entidade.`;

  try {
    await emTransacao(async (tx) => {
      if (!(await travarEntidade(tx, entidadeId, 'exclusiva'))) throw new ErroIntegridade(SEM_PERMISSAO);

      const referencias = await referenciasExternasAEntidade(tx, entidadeId);

      if (referencias.length) throw new ErroIntegridade(bloqueio(descreverReferencias(referencias)));

      const apontam = (await camposQueApontamPara(tx, entidadeId)).map((campo) => campo.id);

      if (apontam.length) {
        await tx.campos_entidade.updateMany({ where: { id: { in: apontam }, excluido_em: null }, data: { excluido_em: new Date() } });
        await tx.campos_formulario.deleteMany({ where: { Campo_entidade_id: { in: apontam } } });
      }

      // Nenhum campo (de outra entidade ou desta, num auto-relacionamento) continua apontando para ela.
      await tx.campos_entidade.updateMany({ where: { Entidade_destino_id: entidadeId }, data: { Entidade_destino_id: null } });
      // Vínculos que saem dos registros desta entidade vão junto com eles.
      await tx.registros_relacionamentos.deleteMany({ where: { campos_entidade: { Entidade_id: entidadeId } } });
      await tx.entidades.delete({ where: { id: entidadeId } });
    });
  } catch (erro) {
    if (erro instanceof ErroIntegridade) return { erro: erro.message };
    if (conflitoDeConcorrencia(erro)) return { erro: MENSAGEM_CONFLITO };
    // Um vínculo surgiu entre a verificação e a exclusão: o banco recusou.
    if (violouChaveEstrangeira(erro)) return { erro: bloqueio('registros de outras entidades apontam') };

    return { erro: 'Não foi possível excluir a entidade. Tente novamente.' };
  }

  revalidatePath('/dashboard', 'layout');
  redirect(`/dashboard/areas/${acesso.areaId}`);
}
