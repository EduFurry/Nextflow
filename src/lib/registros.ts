import 'server-only';

import type { Prisma } from '@/../prisma/prisma/client';
import type { CampoPreenchimento, LayoutPreenchimento, Opcao, RegistroTabela } from '@/components/registros/tipos';
import { formatarDataHora } from '@/lib/helpers';
import type { Banco } from '@/lib/integridade';
import { prisma } from '@/lib/prisma';
import type { TipoCampo } from '@/lib/schemas/entidades';
import { COLUNAS_GRADE, type Largura } from '@/lib/schemas/formularios';

export const REGISTROS_POR_PAGINA = 20;

/** Máximo de opções carregadas na lista de um campo de relacionamento. */
const LIMITE_OPCOES = 500;

export type CampoEntidade = {
  id: bigint;
  chave: string;
  nome: string;
  tipo: TipoCampo;
  obrigatorio: boolean;
  Entidade_destino_id: bigint | null;
  destinoNome: string | null;
};

/** Lê `registros.dados`; qualquer coisa que não seja um objeto JSON vira `{}`. */
export function lerDados(texto: string): Record<string, unknown> {
  try {
    const dados = JSON.parse(texto);

    return dados && typeof dados === 'object' && !Array.isArray(dados) ? dados : {};
  } catch {
    return {};
  }
}

/** Campos visíveis da entidade (os excluídos ficam ocultos), na ordem definida pelo dono. */
export async function camposDaEntidade(entidadeId: bigint, db: Banco = prisma): Promise<CampoEntidade[]> {
  const campos = await db.campos_entidade.findMany({
    where: { Entidade_id: entidadeId, excluido_em: null },
    orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
    select: { id: true, chave: true, nome: true, tipo: true, obrigatorio: true, Entidade_destino_id: true, entidade_destino: { select: { nome: true } } },
  });

  return campos.map(({ entidade_destino, ...campo }) => ({ ...campo, tipo: campo.tipo as TipoCampo, destinoNome: entidade_destino?.nome ?? null }));
}

function paraPreenchimento(campo: CampoEntidade, apresentacao: Partial<CampoPreenchimento> = {}): CampoPreenchimento {
  return {
    campoId: campo.id.toString(),
    chave: campo.chave,
    tipo: campo.tipo,
    rotulo: campo.nome,
    obrigatorio: campo.obrigatorio,
    largura: 12,
    placeholder: '',
    descricao: '',
    destinoId: campo.Entidade_destino_id?.toString() ?? null,
    destinoNome: campo.destinoNome,
    ...apresentacao,
  };
}

/**
 * Layout usado enquanto a entidade não tem formulário: todos os campos, dois por
 * linha; texto longo (e quem sobrar sozinho na linha) ocupa a linha inteira.
 */
export function layoutPadrao(campos: CampoEntidade[]): LayoutPreenchimento {
  const linhas: CampoPreenchimento[][] = [];
  let atual: CampoPreenchimento[] = [];
  let ocupado = 0;

  for (const campo of campos) {
    const largura: Largura = campo.tipo === 'texto_longo' ? 12 : 6;

    if (ocupado + largura > COLUNAS_GRADE) {
      linhas.push(atual);
      atual = [];
      ocupado = 0;
    }

    atual.push(paraPreenchimento(campo, { largura }));
    ocupado += largura;
  }

  if (atual.length) linhas.push(atual);

  return { id: null, nome: 'Formulário padrão', descricao: '', linhas: linhas.map((linha) => (linha.length === 1 ? [{ ...linha[0], largura: 12 }] : linha)) };
}

const selecaoFormulario = {
  id: true,
  nome: true,
  descricao: true,
  campos_formulario: {
    orderBy: [{ linha: 'asc' }, { ordem: 'asc' }],
    select: { Campo_entidade_id: true, rotulo: true, placeholder: true, descricao: true, obrigatorio: true, linha: true, largura: true },
  },
} satisfies Prisma.formulariosSelect;

type FormularioSalvo = {
  id: bigint;
  nome: string;
  descricao: string | null;
  campos_formulario: {
    Campo_entidade_id: bigint;
    rotulo: string | null;
    placeholder: string | null;
    descricao: string | null;
    obrigatorio: boolean | null;
    linha: number;
    largura: number;
  }[];
};

function montarLayout(formulario: FormularioSalvo, campos: CampoEntidade[]): LayoutPreenchimento {
  const camposPorId = new Map(campos.map((campo) => [campo.id, campo]));
  const linhas = new Map<number, CampoPreenchimento[]>();

  for (const item of formulario.campos_formulario) {
    const campo = camposPorId.get(item.Campo_entidade_id);

    if (!campo) continue;

    const itens = linhas.get(item.linha) ?? [];

    itens.push(
      paraPreenchimento(campo, {
        rotulo: item.rotulo ?? campo.nome,
        placeholder: item.placeholder ?? '',
        descricao: item.descricao ?? '',
        // O formulário só pode endurecer a regra da entidade, nunca afrouxar.
        obrigatorio: campo.obrigatorio || item.obrigatorio === true,
        largura: item.largura as Largura,
      })
    );
    linhas.set(item.linha, itens);
  }

  return { id: formulario.id.toString(), nome: formulario.nome, descricao: formulario.descricao ?? '', linhas: [...linhas.values()] };
}

/** Formulários da entidade prontos para preencher; sem nenhum, o layout padrão. */
export async function layoutsDaEntidade(entidadeId: bigint, campos: CampoEntidade[]): Promise<LayoutPreenchimento[]> {
  const formularios = await prisma.formularios.findMany({ where: { Entidade_id: entidadeId }, orderBy: { id: 'asc' }, select: selecaoFormulario });

  return formularios.length ? formularios.map((formulario) => montarLayout(formulario, campos)) : [layoutPadrao(campos)];
}

/**
 * Layout usado numa gravação. Sem `formularioId`, só vale o layout padrão quando a
 * entidade não tem formulário — assim ninguém contorna as regras de um formulário.
 *
 * @returns `null` se o formulário não existir ou não for da entidade.
 */
export async function layoutDoPreenchimento(entidadeId: bigint, formularioId: bigint | null, campos: CampoEntidade[], db: Banco = prisma) {
  if (!formularioId) return (await db.formularios.count({ where: { Entidade_id: entidadeId } })) ? null : layoutPadrao(campos);

  const formulario = await db.formularios.findFirst({ where: { id: formularioId, Entidade_id: entidadeId }, select: selecaoFormulario });

  return formulario ? montarLayout(formulario, campos) : null;
}

/**
 * Campo usado para identificar os registros de cada entidade nas listas de
 * relacionamento: o primeiro campo de texto; sem nenhum, o primeiro campo simples.
 */
export async function chavesDeExibicao(entidadeIds: bigint[]): Promise<Map<bigint, string>> {
  if (!entidadeIds.length) return new Map();

  const campos = await prisma.campos_entidade.findMany({
    where: { Entidade_id: { in: entidadeIds }, tipo: { not: 'relacionamento' }, excluido_em: null },
    orderBy: [{ ordem: 'asc' }, { id: 'asc' }],
    select: { Entidade_id: true, chave: true, tipo: true },
  });
  const chaves = new Map<bigint, string>();

  for (const campo of campos) if (campo.tipo === 'texto' && !chaves.has(campo.Entidade_id)) chaves.set(campo.Entidade_id, campo.chave);
  for (const campo of campos) if (!chaves.has(campo.Entidade_id)) chaves.set(campo.Entidade_id, campo.chave);

  return chaves;
}

function rotuloDoRegistro(id: bigint, dados: string, chave: string | undefined) {
  const valor = chave ? lerDados(dados)[chave] : null;

  return valor === null || valor === undefined || valor === '' ? `Registro #${id}` : String(valor);
}

/** Opções das listas de relacionamento, por entidade de destino. */
export async function opcoesDeRelacionamento(destinoIds: bigint[], chaves: Map<bigint, string>): Promise<Record<string, Opcao[]>> {
  const listas = await Promise.all(
    destinoIds.map(async (destinoId) => {
      const registros = await prisma.registros.findMany({
        where: { Entidade_id: destinoId },
        orderBy: { id: 'desc' },
        take: LIMITE_OPCOES,
        select: { id: true, dados: true },
      });
      const opcoes = registros
        .map((registro) => ({ value: registro.id.toString(), label: rotuloDoRegistro(registro.id, registro.dados, chaves.get(destinoId)) }))
        .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR', { numeric: true }));

      return [destinoId.toString(), opcoes] as const;
    })
  );

  return Object.fromEntries(listas);
}

/** Uma página de registros da entidade, do mais recente ao mais antigo. */
export async function paginaDeRegistros(entidadeId: bigint, campos: CampoEntidade[], chaves: Map<bigint, string>, paginaSolicitada: number) {
  const where = { Entidade_id: entidadeId };
  const total = await prisma.registros.count({ where });
  const totalPaginas = Math.max(1, Math.ceil(total / REGISTROS_POR_PAGINA));
  const pagina = Math.min(Math.max(1, paginaSolicitada), totalPaginas);

  const registros = await prisma.registros.findMany({
    where,
    orderBy: { id: 'desc' },
    skip: (pagina - 1) * REGISTROS_POR_PAGINA,
    take: REGISTROS_POR_PAGINA,
    select: {
      id: true,
      dados: true,
      atualizado_em: true,
      registros_relacionamentos_registros_relacionamentos_Registro_origem_idToregistros: {
        orderBy: { ordem: 'asc' },
        select: {
          Campo_entidade_id: true,
          Registro_destino_id: true,
          registros_registros_relacionamentos_Registro_destino_idToregistros: { select: { Entidade_id: true, dados: true } },
        },
      },
    },
  });

  const chavePorCampo = new Map(campos.map((campo) => [campo.id, campo.chave]));

  const linhas: RegistroTabela[] = registros.map((registro) => {
    const relacionamentos: RegistroTabela['relacionamentos'] = {};

    for (const vinculo of registro.registros_relacionamentos_registros_relacionamentos_Registro_origem_idToregistros) {
      const chave = chavePorCampo.get(vinculo.Campo_entidade_id);
      const destino = vinculo.registros_registros_relacionamentos_Registro_destino_idToregistros;

      if (!chave || relacionamentos[chave]) continue;

      relacionamentos[chave] = {
        id: vinculo.Registro_destino_id.toString(),
        rotulo: rotuloDoRegistro(vinculo.Registro_destino_id, destino.dados, chaves.get(destino.Entidade_id)),
      };
    }

    return { id: registro.id.toString(), valores: lerDados(registro.dados), relacionamentos, atualizadoEm: formatarDataHora(registro.atualizado_em) };
  });

  return { registros: linhas, pagina, totalPaginas, total };
}
