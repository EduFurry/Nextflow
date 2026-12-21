import { z } from 'zod';

/** ID numérico vindo do cliente/URL como texto, convertido para BigInt. */
export const idSchema = z
  .string()
  .regex(/^[1-9]\d{0,18}$/, 'Identificador inválido.')
  .transform((valor) => BigInt(valor));

/** Converte um ID recebido do cliente/URL; retorna `null` se inválido. */
export function parseId(valor: unknown) {
  const resultado = idSchema.safeParse(valor);

  return resultado.success ? resultado.data : null;
}

/** Texto opcional: vazio, `null` ou ausente vira `null`. */
export const textoOpcional = (max: number, mensagem: string) =>
  z
    .string()
    .trim()
    .max(max, mensagem)
    .nullish()
    .transform((valor) => valor || null);
