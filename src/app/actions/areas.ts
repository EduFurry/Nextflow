'use server';

import { verifySession } from '@/lib/dal';
import { prisma } from '@/lib/prisma';
import { novaAreaSchema } from '@/lib/schemas/areas';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

export type EstadoAcao = { erro: string } | undefined;

/**
 * Cria uma área de trabalho particular, tendo o usuário logado como dono,
 * e abre a área criada.
 */
export async function criarArea(_estado: EstadoAcao, formData: FormData): Promise<EstadoAcao> {
  const usuario = await verifySession();

  if (!usuario) return { erro: 'Sua sessão expirou. Entre novamente.' };

  const resultado = novaAreaSchema.safeParse({ nome: formData.get('nome'), descricao: formData.get('descricao') });

  if (!resultado.success) return { erro: resultado.error.issues[0]?.message ?? 'Dados inválidos.' };

  let areaId: bigint;

  try {
    const area = await prisma.espacos_trabalho.create({ data: { ...resultado.data, Usuario_criador_id: usuario.id }, select: { id: true } });
    areaId = area.id;
  } catch {
    return { erro: 'Não foi possível criar a área. Tente novamente.' };
  }

  revalidatePath('/dashboard', 'layout');
  redirect(`/dashboard/areas/${areaId}`);
}
