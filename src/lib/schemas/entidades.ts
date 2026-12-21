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
 * Gera a `chave` de um campo a partir do nome: sem acentos, minúsculas
 * e `snake_case`. Ex.: "Data de Nascimento" → "data_de_nascimento".
 */
export function gerarChave(nome: string) {
  const chave = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 100);

  return chave || 'campo';
}

const campoSchema = z
  .object({
    nome: z.string('Informe o nome do campo.').trim().min(1, 'Todos os campos precisam de um nome.').max(150, 'Nome de campo muito longo (máx. 150).'),
    tipo: z.enum(TIPOS_CAMPO, 'Tipo de campo inválido.'),
    obrigatorio: z.boolean(),
    Entidade_destino_id: z.string().nullish(),
  })
  .superRefine((campo, ctx) => {
    if (campo.tipo === 'relacionamento' && !campo.Entidade_destino_id)
      ctx.addIssue({ code: 'custom', message: `Escolha a entidade relacionada do campo "${campo.nome}".`, path: ['Entidade_destino_id'] });
  });

export const novaEntidadeSchema = z
  .object({
    Espaco_trabalho_id: z.string('Área inválida.'),
    nome: z.string('Informe o nome da entidade.').trim().min(1, 'Informe o nome da entidade.').max(150, 'Nome muito longo (máx. 150 caracteres).'),
    descricao: textoOpcional(2000, 'Descrição muito longa (máx. 2000 caracteres).'),
    campos: z.array(campoSchema).min(1, 'Adicione pelo menos um campo.').max(100, 'Máximo de 100 campos.'),
  })
  .superRefine((entidade, ctx) => {
    const chaves = new Set<string>();

    entidade.campos.forEach((campo, indice) => {
      const chave = gerarChave(campo.nome);

      if (chaves.has(chave)) ctx.addIssue({ code: 'custom', message: `Há mais de um campo com o nome "${campo.nome}".`, path: ['campos', indice, 'nome'] });
      chaves.add(chave);
    });
  });

export type NovaEntidadeInput = z.input<typeof novaEntidadeSchema>;
