import 'server-only';

import type { EntidadeDisponivel, FormularioInicial } from '@/components/formularios/construtor-formulario';
import { prisma } from '@/lib/prisma';
import type { TipoCampo } from '@/lib/schemas/entidades';
import type { Largura } from '@/lib/schemas/formularios';

/** Entidades da área, com os campos, no formato que o construtor de formulários usa. */
export async function entidadesParaConstrutor(areaId: bigint): Promise<EntidadeDisponivel[]> {
  const entidades = await prisma.entidades.findMany({
    where: { Espaco_trabalho_id: areaId },
    orderBy: { nome: 'asc' },
    select: {
      id: true,
      nome: true,
      campos: {
        where: { excluido_em: null },
        orderBy: { ordem: 'asc' },
        select: { id: true, nome: true, tipo: true, obrigatorio: true, entidade_destino: { select: { nome: true } } },
      },
    },
  });

  return entidades.map((entidade) => ({
    id: entidade.id.toString(),
    nome: entidade.nome,
    campos: entidade.campos.map((campo) => ({
      id: campo.id.toString(),
      nome: campo.nome,
      tipo: campo.tipo as TipoCampo,
      obrigatorio: campo.obrigatorio,
      destino: campo.entidade_destino?.nome ?? null,
    })),
  }));
}

/**
 * Formulário salvo, no formato do construtor. Retorna `null` se ele não existir
 * ou não pertencer à área informada.
 */
export async function formularioParaConstrutor(formularioId: bigint, areaId: bigint): Promise<FormularioInicial | null> {
  const formulario = await prisma.formularios.findUnique({
    where: { id: formularioId },
    select: {
      id: true,
      nome: true,
      descricao: true,
      Entidade_id: true,
      entidades: { select: { Espaco_trabalho_id: true } },
      campos_formulario: {
        // Campos ocultos não aparecem (ao ocultar, eles já saem dos formulários; isto é só uma garantia).
        where: { campos_entidade: { excluido_em: null } },
        orderBy: [{ linha: 'asc' }, { ordem: 'asc' }],
        select: {
          Campo_entidade_id: true,
          rotulo: true,
          placeholder: true,
          descricao: true,
          obrigatorio: true,
          linha: true,
          largura: true,
          campos_entidade: { select: { nome: true, obrigatorio: true } },
        },
      },
    },
  });

  if (!formulario || formulario.entidades.Espaco_trabalho_id !== areaId) return null;

  // Agrupa por número de linha (já em ordem); lacunas na numeração são ignoradas.
  const linhas = new Map<number, FormularioInicial['linhas'][number]>();

  for (const campo of formulario.campos_formulario) {
    const itens = linhas.get(campo.linha) ?? [];

    itens.push({
      campoId: campo.Campo_entidade_id.toString(),
      largura: campo.largura as Largura,
      rotulo: campo.rotulo ?? campo.campos_entidade.nome,
      placeholder: campo.placeholder ?? '',
      descricao: campo.descricao ?? '',
      obrigatorio: campo.campos_entidade.obrigatorio || campo.obrigatorio === true,
    });
    linhas.set(campo.linha, itens);
  }

  return {
    id: formulario.id.toString(),
    nome: formulario.nome,
    descricao: formulario.descricao ?? '',
    entidadeId: formulario.Entidade_id.toString(),
    linhas: [...linhas.values()],
  };
}
