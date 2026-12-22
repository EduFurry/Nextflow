'use server';

import { papelNaEntidade, podeEditarRegistros } from '@/lib/acesso';
import { verifySession } from '@/lib/dal';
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

type Gravacao = {
  areaId: bigint;
  /** Valores dos campos simples do formulário (vão para `registros.dados`). */
  simples: [chave: string, valor: ValorRegistro][];
  /** Campos de relacionamento do formulário e o registro escolhido em cada um. */
  relacionais: { campoId: bigint; destinoId: bigint | null }[];
};

/**
 * Valida uma gravação: permissão na entidade, formulário usado e valores
 * (pelas regras da entidade + formulário, com o mesmo schema zod do navegador).
 * Também confere se cada registro relacionado existe e é da entidade certa.
 */
async function prepararGravacao(
  usuarioId: bigint,
  entidadeId: bigint,
  formularioId: string | null,
  valores: Record<string, unknown>
): Promise<Gravacao | { erro: string; errosCampos?: Record<string, string> }> {
  const acesso = await papelNaEntidade(entidadeId, usuarioId);

  if (!acesso || !podeEditarRegistros(acesso.papel)) return { erro: SEM_PERMISSAO };

  const idFormulario = formularioId === null ? null : parseId(formularioId);

  if (formularioId !== null && !idFormulario) return { erro: 'Formulário não encontrado.' };

  const campos = await camposDaEntidade(entidadeId);
  const layout = await layoutDoPreenchimento(entidadeId, idFormulario, campos);

  if (!layout) return { erro: 'Formulário não encontrado. Recarregue a página.' };

  const regras = layout.linhas.flat();
  const resultado = montarSchemaRegistro(regras).safeParse(valores);

  if (!resultado.success) return { erro: resultado.error.issues[0]?.message ?? 'Dados inválidos.', errosCampos: errosPorCampo(resultado.error) };

  const validados = resultado.data as Record<string, ValorRegistro>;
  const simples = regras.filter((regra) => regra.tipo !== 'relacionamento').map((regra) => [regra.chave, validados[regra.chave]] as [string, ValorRegistro]);
  const relacionais = regras
    .filter((regra) => regra.tipo === 'relacionamento')
    .map((regra) => ({ regra, campoId: BigInt(regra.campoId), destinoId: validados[regra.chave] ? BigInt(validados[regra.chave] as string) : null }));

  const idsDestino = relacionais.flatMap((item) => (item.destinoId ? [item.destinoId] : []));
  const destinos = idsDestino.length
    ? await prisma.registros.findMany({ where: { id: { in: idsDestino } }, select: { id: true, Entidade_id: true, excluido_em: true } })
    : [];
  const destinosPorId = new Map(destinos.map((destino) => [destino.id, destino]));

  for (const { regra, destinoId } of relacionais) {
    if (!destinoId) continue;

    const destino = destinosPorId.get(destinoId);

    if (!destino || destino.excluido_em || destino.Entidade_id.toString() !== regra.destinoId) {
      const mensagem = `O registro escolhido em "${regra.rotulo}" não existe mais. Escolha outro.`;

      return { erro: mensagem, errosCampos: { [regra.chave]: mensagem } };
    }
  }

  return { areaId: acesso.areaId, simples, relacionais: relacionais.map(({ campoId, destinoId }) => ({ campoId, destinoId })) };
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

  const gravacao = await prepararGravacao(usuario.id, entidadeId, resultado.data.Formulario_id, resultado.data.valores);

  if ('erro' in gravacao) return gravacao;

  const dados = Object.fromEntries(gravacao.simples.filter(([, valor]) => valor !== null));

  try {
    await prisma.registros.create({
      data: {
        Entidade_id: entidadeId,
        dados: JSON.stringify(dados),
        Usuario_criador_id: usuario.id,
        Usuario_atualizador_id: usuario.id,
        registros_relacionamentos_registros_relacionamentos_Registro_origem_idToregistros: {
          create: gravacao.relacionais.flatMap(({ campoId, destinoId }) => (destinoId ? [{ Campo_entidade_id: campoId, Registro_destino_id: destinoId }] : [])),
        },
      },
    });
  } catch {
    return { erro: 'Não foi possível cadastrar o registro. Tente novamente.' };
  }

  atualizarTelas(gravacao.areaId, entidadeId);

  return { ok: true };
}

/**
 * Salva a edição de um registro. O formulário é só uma "lente": os valores
 * dos campos que ele não mostra são preservados.
 */
export async function editarRegistro(entrada: unknown): Promise<ResultadoRegistro> {
  const usuario = await verifySession();

  if (!usuario) return { erro: 'Sua sessão expirou. Entre novamente.' };

  const resultado = edicaoRegistroSchema.safeParse(entrada);
  const registroId = resultado.success ? parseId(resultado.data.Registro_id) : null;

  if (!resultado.success || !registroId) return { erro: 'Dados inválidos.' };

  const registro = await prisma.registros.findUnique({ where: { id: registroId }, select: { Entidade_id: true, dados: true, excluido_em: true } });

  // Inexistente e sem acesso respondem igual, para não revelar quais registros existem.
  if (!registro) return { erro: SEM_PERMISSAO };

  const gravacao = await prepararGravacao(usuario.id, registro.Entidade_id, resultado.data.Formulario_id, resultado.data.valores);

  if ('erro' in gravacao) return gravacao;
  if (registro.excluido_em) return { erro: 'Este registro foi excluído.' };

  const dados = lerDados(registro.dados);

  for (const [chave, valor] of gravacao.simples)
    if (valor === null) delete dados[chave];
    else dados[chave] = valor;

  try {
    await prisma.$transaction([
      prisma.registros.update({ where: { id: registroId }, data: { dados: JSON.stringify(dados), Usuario_atualizador_id: usuario.id } }),
      prisma.registros_relacionamentos.deleteMany({
        where: { Registro_origem_id: registroId, Campo_entidade_id: { in: gravacao.relacionais.map(({ campoId }) => campoId) } },
      }),
      prisma.registros_relacionamentos.createMany({
        data: gravacao.relacionais.flatMap(({ campoId, destinoId }) =>
          destinoId ? [{ Campo_entidade_id: campoId, Registro_origem_id: registroId, Registro_destino_id: destinoId }] : []
        ),
      }),
    ]);
  } catch {
    return { erro: 'Não foi possível salvar o registro. Tente novamente.' };
  }

  atualizarTelas(gravacao.areaId, registro.Entidade_id);

  return { ok: true };
}

/** Exclusão lógica: preenche `excluido_em`; o registro some das listas. */
export async function excluirRegistro(registroIdTexto: unknown): Promise<ResultadoRegistro> {
  const usuario = await verifySession();

  if (!usuario) return { erro: 'Sua sessão expirou. Entre novamente.' };

  const registroId = parseId(registroIdTexto);
  const registro = registroId ? await prisma.registros.findUnique({ where: { id: registroId }, select: { Entidade_id: true, excluido_em: true } }) : null;

  // Inexistente e sem acesso respondem igual, para não revelar quais registros existem.
  if (!registro) return { erro: SEM_PERMISSAO };

  const acesso = await papelNaEntidade(registro.Entidade_id, usuario.id);

  if (!acesso || !podeEditarRegistros(acesso.papel)) return { erro: SEM_PERMISSAO };

  if (!registro.excluido_em) {
    try {
      await prisma.registros.update({ where: { id: registroId! }, data: { excluido_em: new Date(), Usuario_atualizador_id: usuario.id } });
    } catch {
      return { erro: 'Não foi possível excluir o registro. Tente novamente.' };
    }
  }

  atualizarTelas(acesso.areaId, registro.Entidade_id);

  return { ok: true };
}
