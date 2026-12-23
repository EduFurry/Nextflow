import { textoOpcional } from '@/lib/schemas/comum';
import { z } from 'zod';

export const TIPOS_CAMPO = ['texto', 'texto_longo', 'numero', 'data', 'booleano', 'relacionamento'] as const;

export type TipoCampo = (typeof TIPOS_CAMPO)[number];

export const ROTULOS_TIPO_CAMPO: Record<TipoCampo, string> = {
  texto: 'Texto',
  texto_longo: 'Texto longo',
  numero: 'Número',
  data: 'Data',
  booleano: 'Sim/Não',
  relacionamento: 'Relacionamento',
};

/**
 * Forma normalizada do nome (sem acentos, minúsculas, sem pontuação), usada só para
 * detectar nomes repetidos — "Cidade" e "cidade" contam como o mesmo nome.
 * Não é a identidade do campo: a chave é um UUID gerado no servidor.
 */
export function normalizarNome(nome: string) {
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const campoSchema = z
  .object({
    /** ID do campo já existente (só na edição); ausente = campo novo. */
    id: z.string().nullish(),
    nome: z.string('Informe o nome do campo.').trim().min(1, 'Todos os campos precisam de um nome.').max(150, 'Nome de campo muito longo (máx. 150).'),
    tipo: z.enum(TIPOS_CAMPO, 'Tipo de campo inválido.'),
    obrigatorio: z.boolean(),
    Entidade_destino_id: z.string().nullish(),
  })
  .superRefine((campo, ctx) => {
    if (campo.tipo === 'relacionamento' && !campo.Entidade_destino_id)
      ctx.addIssue({ code: 'custom', message: `Escolha a entidade relacionada do campo "${campo.nome}".`, path: ['Entidade_destino_id'] });
  });

/** Nomes repetidos entre os campos visíveis. Campos ocultos não contam: um novo campo com o mesmo nome ganha outra identidade. */
function nomesUnicos(entidade: { campos: { nome: string }[] }, ctx: z.RefinementCtx) {
  const nomes = new Set<string>();

  entidade.campos.forEach((campo, indice) => {
    const nome = normalizarNome(campo.nome);

    if (nomes.has(nome)) ctx.addIssue({ code: 'custom', message: `Há mais de um campo com o nome "${campo.nome}".`, path: ['campos', indice, 'nome'] });
    nomes.add(nome);
  });
}

const nomeEntidade = z.string('Informe o nome da entidade.').trim().min(1, 'Informe o nome da entidade.').max(150, 'Nome muito longo (máx. 150 caracteres).');
const descricaoEntidade = textoOpcional(2000, 'Descrição muito longa (máx. 2000 caracteres).');
const listaDeCampos = z.array(campoSchema).min(1, 'A entidade precisa de pelo menos um campo.').max(100, 'Máximo de 100 campos.');

export const novaEntidadeSchema = z
  .object({ Espaco_trabalho_id: z.string('Área inválida.'), nome: nomeEntidade, descricao: descricaoEntidade, campos: listaDeCampos })
  .superRefine(nomesUnicos);

export type NovaEntidadeInput = z.input<typeof novaEntidadeSchema>;

/**
 * Edição: `campos` são os campos que continuam visíveis (existentes com `id`, novos sem);
 * `excluir` são os IDs dos campos existentes que serão ocultados. Todo campo visível precisa
 * aparecer em uma das duas listas — assim uma tela desatualizada não oculta nada sem querer.
 */
export const edicaoEntidadeSchema = z
  .object({ nome: nomeEntidade, descricao: descricaoEntidade, campos: listaDeCampos, excluir: z.array(z.string()).max(100) })
  .superRefine(nomesUnicos);

export type EdicaoEntidadeInput = z.input<typeof edicaoEntidadeSchema>;
