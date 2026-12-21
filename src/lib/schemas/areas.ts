import { textoOpcional } from '@/lib/schemas/comum';
import { z } from 'zod';

export const novaAreaSchema = z.object({
  nome: z.string('Informe o nome da área.').trim().min(1, 'Informe o nome da área.').max(150, 'Nome muito longo (máx. 150 caracteres).'),
  descricao: textoOpcional(2000, 'Descrição muito longa (máx. 2000 caracteres).'),
});
