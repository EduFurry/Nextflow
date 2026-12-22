import type { TipoCampo } from '@/lib/schemas/entidades';
import { z } from 'zod';

/** Regra de preenchimento de um campo, já combinando a entidade e o formulário. */
export type RegraCampo = { chave: string; rotulo: string; tipo: TipoCampo; obrigatorio: boolean };

/** Valor como está no formulário: texto em quase tudo; sim/não é booleano. */
export type ValorEntrada = string | boolean;

export type ValoresEntrada = Record<string, ValorEntrada>;

/**
 * Valor validado e normalizado. Número vira `number`; data fica `AAAA-MM-DD`;
 * relacionamento é o ID do registro de destino (texto); vazio vira `null`.
 */
export type ValorRegistro = string | number | boolean | null;

const LIMITES_TEXTO: Partial<Record<TipoCampo, number>> = { texto: 255, texto_longo: 10_000 };

/** Lê um número digitado: aceita "1234.5", "1234,5" e "1.234,5". Retorna `null` se não for número. */
export function lerNumero(texto: string): number | null {
  const semEspacos = texto.replace(/\s/g, '');
  const normalizado = semEspacos.includes(',') ? semEspacos.replace(/\./g, '').replace(',', '.') : semEspacos;

  if (!/^-?\d+(\.\d+)?$/.test(normalizado)) return null;

  const numero = Number(normalizado);

  return Number.isFinite(numero) ? numero : null;
}

/** Confere se o texto é uma data real no formato `AAAA-MM-DD` (o do `<input type="date">`). */
export function dataValida(texto: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return false;

  const data = new Date(`${texto}T00:00:00Z`);

  return !Number.isNaN(data.getTime()) && data.toISOString().startsWith(texto);
}

function schemaDoCampo({ rotulo, tipo, obrigatorio }: RegraCampo) {
  // Sim/não sempre tem valor: desmarcado é "não".
  if (tipo === 'booleano') return z.boolean(`Valor inválido em "${rotulo}".`).default(false);

  return z
    .string(`Valor inválido em "${rotulo}".`)
    .default('')
    .transform((bruto, ctx): ValorRegistro => {
      const texto = bruto.trim();
      const erro = (message: string) => ctx.addIssue({ code: 'custom', message });

      if (!texto) {
        if (obrigatorio) erro(`Preencha "${rotulo}".`);
        return null;
      }

      switch (tipo) {
        case 'numero': {
          const numero = lerNumero(texto);

          if (numero === null) erro(`"${rotulo}" precisa ser um número.`);
          return numero;
        }
        case 'data':
          if (!dataValida(texto)) erro(`"${rotulo}" precisa ser uma data válida.`);
          return texto;
        case 'relacionamento':
          if (!/^[1-9]\d{0,18}$/.test(texto)) erro(`Escolha um registro válido em "${rotulo}".`);
          return texto;
        default: {
          const limite = LIMITES_TEXTO[tipo] ?? 255;

          if (texto.length > limite) erro(`"${rotulo}" passa do limite de ${limite} caracteres.`);
          return texto;
        }
      }
    });
}

/**
 * Monta o schema zod de um registro a partir das regras dos campos do formulário.
 * Chaves que não estão no formulário são descartadas.
 */
export function montarSchemaRegistro(regras: RegraCampo[]) {
  return z.object(Object.fromEntries(regras.map((regra) => [regra.chave, schemaDoCampo(regra)])));
}

/** Primeira mensagem de erro de cada campo, pela chave. */
export function errosPorCampo(erro: z.ZodError): Record<string, string> {
  const erros: Record<string, string> = {};

  for (const issue of erro.issues) {
    const chave = String(issue.path[0] ?? '');

    if (chave && !erros[chave]) erros[chave] = issue.message;
  }

  return erros;
}

/** Converte o valor guardado em `registros.dados` no valor que o input do formulário usa. */
export function valorParaEntrada(tipo: TipoCampo, valor: unknown): ValorEntrada {
  if (tipo === 'booleano') return valor === true;
  if (valor === null || valor === undefined) return '';
  if (tipo === 'numero' && typeof valor === 'number') return String(valor).replace('.', ',');

  return String(valor);
}
