'use server';

import type { Prisma } from '@/../prisma/prisma/client';
import { papelNaEntidade, podeEditarRegistros } from '@/lib/acesso';
import { verifySession } from '@/lib/dal';
import {
  conflitoDeConcorrencia,
  descreverReferencias,
  emTransacao,
  ErroIntegridade,
  MENSAGEM_CONFLITO,
  referenciasExternasAoRegistro,
  travarEntidade,
  violouChaveEstrangeira,
} from '@/lib/integridade';
import { prisma } from '@/lib/prisma';
import { camposDaEntidade, layoutDoPreenchimento, lerDados } from '@/lib/registros';
import { parseId } from '@/lib/schemas/comum';
import { errosPorCampo, montarSchemaRegistro, type ValorRegistro } from '@/lib/schemas/registros';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';

export type ResultadoRegistro = { erro: string; errosCampos?: Record<string, string> } | { ok: true };

const entradaSchema = z.object({ Formulario_id: z.string().nullable(), valores: z.record(z.string(), z.union([z.string(), z.boolean()])) });

const novoRegistroSchema = entradaSchema.extend({ Entidade_id: z.string() });

const edicaoRegistroSchema = entradaSchema.extend({ Registro_id: z.string() });

const SEM_PERMISSAO = 'Você não tem permissão para alterar registros desta entidade.';
const DESTINO_SUMIU = 'Um dos registros escolhidos não existe mais. Recarregue a página e escolha outro.';

/** Erro de validação de campo, para destacar o campo no formulário. */
class ErroDeCampo extends ErroIntegridade {
  constructor(
    mensagem: string,
    readonly errosCampos: Record<string, string>
  ) {
    super(mensagem);
  }
}

type Gravacao = {
  /** Valores dos campos simples do formulário (vão para `registros.dados`). */
  simples: [chave: string, valor: ValorRegistro][];
  /** Campos de relacionamento do formulário e o registro escolhido em cada um. */
  relacionais: { campoId: bigint; destinoId: bigint | null }[];
};

/**
 * Valida uma gravação DENTRO da transação (com a entidade já travada): formulário usado e
 * valores, pelas regras da entidade + formulário, com o mesmo schema zod do navegador.
 * Confere também se cada registro relacionado é da entidade certa; se ele for apagado ao
 * mesmo tempo, a chave estrangeira recusa o vínculo.
 */
async function validarGravacao(
  tx: Prisma.TransactionClient,
  entidadeId: bigint,
  formularioId: string | null,
  valores: Record<string, unknown>
): Promise<Gravacao> {
  const idFormulario = formularioId === null ? null : parseId(formularioId);

  if (formularioId !== null && !idFormulario) throw new ErroIntegridade('Formulário não encontrado.');

  const campos = await camposDaEntidade(entidadeId, tx);
  const layout = await layoutDoPreenchimento(entidadeId, idFormulario, campos, tx);

  if (!layout) throw new ErroIntegridade('Formulário não encontrado. Recarregue a página.');

  const regras = layout.linhas.flat();
  const resultado = montarSchemaRegistro(regras).safeParse(valores);

  if (!resultado.success) throw new ErroDeCampo(resultado.error.issues[0]?.message ?? 'Dados inválidos.', errosPorCampo(resultado.error));

  const validados = resultado.data as Record<string, ValorRegistro>;
  const simples = regras.filter((regra) => regra.tipo !== 'relacionamento').map((regra) => [regra.chave, validados[regra.chave]] as [string, ValorRegistro]);
  const relacionais = regras
    .filter((regra) => regra.tipo === 'relacionamento')
    .map((regra) => ({ regra, campoId: BigInt(regra.campoId), destinoId: validados[regra.chave] ? BigInt(validados[regra.chave] as string) : null }));

  const idsDestino = relacionais.flatMap((item) => (item.destinoId ? [item.destinoId] : []));
  const destinos = idsDestino.length ? await tx.registros.findMany({ where: { id: { in: idsDestino } }, select: { id: true, Entidade_id: true } }) : [];
  const entidadePorRegistro = new Map(destinos.map((destino) => [destino.id, destino.Entidade_id.toString()]));

  for (const { regra, destinoId } of relacionais) {
    if (destinoId && entidadePorRegistro.get(destinoId) !== regra.destinoId) {
      const mensagem = `O registro escolhido em "${regra.rotulo}" não existe mais. Escolha outro.`;

      throw new ErroDeCampo(mensagem, { [regra.chave]: mensagem });
    }
  }

  return { simples, relacionais: relacionais.map(({ campoId, destinoId }) => ({ campoId, destinoId })) };
}

/** Converte os erros de uma transação de registro na resposta da action. */
function respostaDeErro(erro: unknown, padrao: string): ResultadoRegistro {
  if (erro instanceof ErroDeCampo) return { erro: erro.message, errosCampos: erro.errosCampos };
  if (erro instanceof ErroIntegridade) return { erro: erro.message };
  if (conflitoDeConcorrencia(erro)) return { erro: MENSAGEM_CONFLITO };

  return { erro: padrao };
}

function atualizarTelas(areaId: bigint, entidadeId: bigint) {
  revalidatePath(`/dashboard/areas/${areaId}/entidades/${entidadeId}`);
  revalidatePath(`/dashboard/areas/${areaId}`);
}

/** Cadastra um registro pela entidade e formulário informados. */
export async function criarRegistro(entrada: unknown): Promise<ResultadoRegistro> {
  const usuario = await verifySession();

  if (!usuario) return { erro: 'Sua sessão expirou. Entre novamente.' };

  const resultado = novoRegistroSchema.safeParse(entrada);
  const entidadeId = resultado.success ? parseId(resultado.data.Entidade_id) : null;

  if (!resultado.success || !entidadeId) return { erro: 'Dados inválidos.' };

  const acesso = await papelNaEntidade(entidadeId, usuario.id);

  if (!acesso || !podeEditarRegistros(acesso.papel)) return { erro: SEM_PERMISSAO };

  try {
    await emTransacao(async (tx) => {
      if (!(await travarEntidade(tx, entidadeId, 'compartilhada'))) throw new ErroIntegridade(SEM_PERMISSAO);

      const { simples, relacionais } = await validarGravacao(tx, entidadeId, resultado.data.Formulario_id, resultado.data.valores);

      await tx.registros.create({
        data: {
          Entidade_id: entidadeId,
          dados: JSON.stringify(Object.fromEntries(simples.filter(([, valor]) => valor !== null))),
          Usuario_criador_id: usuario.id,
          Usuario_atualizador_id: usuario.id,
          registros_relacionamentos_registros_relacionamentos_Registro_origem_idToregistros: {
            create: relacionais.flatMap(({ campoId, destinoId }) => (destinoId ? [{ Campo_entidade_id: campoId, Registro_destino_id: destinoId }] : [])),
          },
        },
      });
    });
  } catch (erro) {
    if (violouChaveEstrangeira(erro)) return { erro: DESTINO_SUMIU };

    return respostaDeErro(erro, 'Não foi possível cadastrar o registro. Tente novamente.');
  }

  atualizarTelas(acesso.areaId, entidadeId);

  return { ok: true };
}

/**
 * Salva a edição de um registro. O formulário é só uma "lente": só os campos que ele mostra
 * mudam; os demais valores — inclusive de campos ocultos — e os vínculos de relacionamentos
 * fora do formulário são preservados.
 */
export async function editarRegistro(entrada: unknown): Promise<ResultadoRegistro> {
  const usuario = await verifySession();

  if (!usuario) return { erro: 'Sua sessão expirou. Entre novamente.' };

  const resultado = edicaoRegistroSchema.safeParse(entrada);
  const registroId = resultado.success ? parseId(resultado.data.Registro_id) : null;

  if (!resultado.success || !registroId) return { erro: 'Dados inválidos.' };

  const registro = await prisma.registros.findUnique({ where: { id: registroId }, select: { Entidade_id: true } });
  const acesso = registro ? await papelNaEntidade(registro.Entidade_id, usuario.id) : null;

  // Inexistente e sem acesso respondem igual, para não revelar quais registros existem.
  if (!registro || !acesso || !podeEditarRegistros(acesso.papel)) return { erro: SEM_PERMISSAO };

  try {
    await emTransacao(async (tx) => {
      await travarEntidade(tx, registro.Entidade_id, 'compartilhada');

      // Trava o registro: duas edições ao mesmo tempo (por formulários diferentes) não se sobrescrevem.
      const [atual] = await tx.$queryRaw<{ dados: string }[]>`SELECT dados FROM registros WHERE id = ${registroId} FOR UPDATE`;

      if (!atual) throw new ErroIntegridade('Este registro foi excluído. Recarregue a página.');

      const { simples, relacionais } = await validarGravacao(tx, registro.Entidade_id, resultado.data.Formulario_id, resultado.data.valores);
      const dados = lerDados(atual.dados);

      for (const [chave, valor] of simples)
        if (valor === null) delete dados[chave];
        else dados[chave] = valor;

      await tx.registros.update({ where: { id: registroId }, data: { dados: JSON.stringify(dados), Usuario_atualizador_id: usuario.id } });
      await tx.registros_relacionamentos.deleteMany({
        where: { Registro_origem_id: registroId, Campo_entidade_id: { in: relacionais.map(({ campoId }) => campoId) } },
      });
      await tx.registros_relacionamentos.createMany({
        data: relacionais.flatMap(({ campoId, destinoId }) =>
          destinoId ? [{ Campo_entidade_id: campoId, Registro_origem_id: registroId, Registro_destino_id: destinoId }] : []
        ),
      });
    });
  } catch (erro) {
    if (violouChaveEstrangeira(erro)) return { erro: DESTINO_SUMIU };

    return respostaDeErro(erro, 'Não foi possível salvar o registro. Tente novamente.');
  }

  atualizarTelas(acesso.areaId, registro.Entidade_id);

  return { ok: true };
}

/**
 * Exclui um registro de fato. É recusado enquanto registros de OUTRAS entidades apontarem
 * para ele; vínculos vindos da própria entidade são removidos junto (o campo fica vazio
 * nesses registros). A chave estrangeira RESTRICT garante a regra mesmo com gravações
 * simultâneas.
 */
export async function excluirRegistro(registroIdTexto: unknown): Promise<ResultadoRegistro> {
  const usuario = await verifySession();

  if (!usuario) return { erro: 'Sua sessão expirou. Entre novamente.' };

  const registroId = parseId(registroIdTexto);
  const registro = registroId ? await prisma.registros.findUnique({ where: { id: registroId }, select: { Entidade_id: true } }) : null;
  const acesso = registro ? await papelNaEntidade(registro.Entidade_id, usuario.id) : null;

  // Inexistente e sem acesso respondem igual, para não revelar quais registros existem.
  if (!registro || !acesso || !podeEditarRegistros(acesso.papel)) return { erro: SEM_PERMISSAO };

  const entidadeId = registro.Entidade_id;
  const bloqueio = (referencias: string) => `Não é possível excluir: ${referencias} para este registro. Remova esses vínculos antes.`;

  try {
    await emTransacao(async (tx) => {
      await travarEntidade(tx, entidadeId, 'compartilhada');

      const referencias = await referenciasExternasAoRegistro(tx, registroId!, entidadeId);

      if (referencias.length) throw new ErroIntegridade(bloqueio(descreverReferencias(referencias)));

      // Vínculos vindos da própria entidade (inclusive do registro para si mesmo) saem junto.
      await tx.registros_relacionamentos.deleteMany({ where: { Registro_destino_id: registroId!, campos_entidade: { Entidade_id: entidadeId } } });
      await tx.registros.delete({ where: { id: registroId! } });
    });
  } catch (erro) {
    // Um vínculo de outra entidade surgiu entre a verificação e a exclusão: o banco recusou.
    if (violouChaveEstrangeira(erro)) return { erro: bloqueio('registros de outras entidades apontam') };

    return respostaDeErro(erro, 'Não foi possível excluir o registro. Tente novamente.');
  }

  atualizarTelas(acesso.areaId, entidadeId);

  return { ok: true };
}
