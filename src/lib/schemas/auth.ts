import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string('Informe o e-mail.').trim().min(1, 'Informe o e-mail.').max(255, 'E-mail muito longo.'),
  senha: z.string('Informe a senha.').min(1, 'Informe a senha.').max(1024, 'Senha muito longa.'),
});

export type LoginInput = z.infer<typeof loginSchema>;
