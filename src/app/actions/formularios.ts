'use server';

import type { EstadoAcao } from '@/app/actions/areas';
import { verifySession } from '@/lib/dal';
import { prisma } from '@/lib/prisma';
import { parseId } from '@/lib/schemas/comum';
import { formularioSchema, type FormularioValidado } from '@/lib/schemas/formularios';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

type CampoDaEntidade = { id: bigint; nome: string; obrigatorio: boolean };

/**
 * Regras do layout em relação à entidade:
 * - todos os campos precisam pertencer à entidade;
 * - campos obrigatórios na entidade precisam estar no formulário.
 */
function validarCamposDoLayout(linhas: FormularioValidado['linhas'], campos: CampoDaEntidade[]): string | null {
  const camposDaEntidade = new Set(campos.map((campo) => campo.id.toString()));
  const idsUsados = new Set(linhas.flat().map((campo) => campo.Campo_entidade_id));

  if ([...idsUsados].some((id) => !camposDaEntidade.has(id))) return 'Um dos campos não pertence a esta entidade.';

  const obrigatoriosFaltando = campos.filter((campo) => campo.obrigatorio && !idsUsados.has(campo.id.toString()));

  if (obrigatoriosFaltando.length) return `Campos obrigatórios precisam estar no formulário: ${obrigatoriosFaltando.map((campo) => campo.nome).join(', ')}.`;

  return null;
}

/** Converte as linhas do construtor nas linhas de `campos_formulario` (linha, ordem e largura). */
function montarCamposFormulario(linhas: FormularioValidado['linhas'], campos: CampoDaEntidade[]) {
  const obrigatorioNaEntidade = new Map(campos.map((campo) => [campo.id.toString(), campo.obrigatorio]));

  return linhas.flatMap((itens, linha) =>
    itens.map((campo, ordem) => ({
      Campo_entidade_id: BigInt(campo.Campo_entidade_id),
      rotulo: campo.rotulo,
      placeholder: campo.placeholder,
      descricao: campo.descricao,
      // NULL herda da entidade; true exige só neste formulário. Nunca afrouxa a regra da entidade.
      obrigatorio: obrigatorioNaEntidade.get(campo.Campo_entidade_id) || !campo.obrigatorio ? null : true,
      linha,
      ordem,
      largura: campo.largura,
    }))
  );
}

const selecaoEntidade = {
  Espaco_trabalho_id: true,
  espacos_trabalho: { select: { Usuario_criador_id: true } },
  campos: { select: { id: true, nome: true, obrigatorio: true } },
} as const;

function concluir(areaId: bigint) {
  const caminho = `/dashboard/areas/${areaId}/formularios`;

  revalidatePath(caminho);
  redirect(caminho);
}

/**
 * Cria um formulário para uma entidade, com o layout (linhas, ordem e largura)
 * e a configuração de apresentação de cada campo. Só o dono da área cria.
 */
export async function criarFormulario(dados: unknown): Promise<EstadoAcao> {
  const usuario = await verifySession();

  if (!usuario) return { erro: 'Sua sessão expirou. Entre novamente.' };

  const resultado = formularioSchema.safeParse(dados);

  if (!resultado.success) return { erro: resultado.error.issues[0]?.message ?? 'Dados inválidos.' };

  const { nome, descricao, linhas } = resultado.data;
  const entidadeId = parseId(resultado.data.Entidade_id);
  const entidade = entidadeId ? await prisma.entidades.findUnique({ where: { id: entidadeId }, select: selecaoEntidade }) : null;

  if (!entidade || entidade.espacos_trabalho.Usuario_criador_id !== usuario.id)
    return { erro: 'Você não tem permissão para criar formulários nesta entidade.' };

  const erroLayout = validarCamposDoLayout(linhas, entidade.campos);

  if (erroLayout) return { erro: erroLayout };

  const existente = await prisma.formularios.findFirst({ where: { Entidade_id: entidadeId!, nome }, select: { id: true } });

  if (existente) return { erro: `Esta entidade já tem um formulário chamado "${nome}".` };

  try {
    await prisma.formularios.create({
      data: {
        Entidade_id: entidadeId!,
        nome,
        descricao,
        Usuario_criador_id: usuario.id,
        campos_formulario: { create: montarCamposFormulario(linhas, entidade.campos) },
      },
    });
  } catch {
    return { erro: 'Não foi possível criar o formulário. Tente novamente.' };
  }

  concluir(entidade.Espaco_trabalho_id);
}

/**
 * Salva as alterações de um formulário. A entidade não muda: o layout é
 * regravado por inteiro (os campos do formulário não são referenciados por
 * registros, então substituí-los é seguro). Só o dono da área edita.
 */
export async function editarFormulario(formularioId: unknown, dados: unknown): Promise<EstadoAcao> {
  const usuario = await verifySession();

  if (!usuario) return { erro: 'Sua sessão expirou. Entre novamente.' };

  const id = parseId(formularioId);
  const resultado = formularioSchema.safeParse(dados);

  if (!id) return { erro: 'Formulário não encontrado.' };
  if (!resultado.success) return { erro: resultado.error.issues[0]?.message ?? 'Dados inválidos.' };

  const { nome, descricao, linhas } = resultado.data;
  const formulario = await prisma.formularios.findUnique({ where: { id }, select: { Entidade_id: true, entidades: { select: selecaoEntidade } } });

  if (!formulario || formulario.entidades.espacos_trabalho.Usuario_criador_id !== usuario.id)
    return { erro: 'Você não tem permissão para editar este formulário.' };
  if (resultado.data.Entidade_id !== formulario.Entidade_id.toString()) return { erro: 'A entidade de um formulário não pode ser trocada.' };

  const erroLayout = validarCamposDoLayout(linhas, formulario.entidades.campos);

  if (erroLayout) return { erro: erroLayout };

  const existente = await prisma.formularios.findFirst({ where: { Entidade_id: formulario.Entidade_id, nome, id: { not: id } }, select: { id: true } });

  if (existente) return { erro: `Esta entidade já tem um formulário chamado "${nome}".` };

  try {
    await prisma.$transaction([
      prisma.campos_formulario.deleteMany({ where: { Formulario_id: id } }),
      prisma.formularios.update({
        where: { id },
        data: { nome, descricao, campos_formulario: { create: montarCamposFormulario(linhas, formulario.entidades.campos) } },
      }),
    ]);
  } catch {
    return { erro: 'Não foi possível salvar o formulário. Tente novamente.' };
  }

  concluir(formulario.entidades.Espaco_trabalho_id);
}
