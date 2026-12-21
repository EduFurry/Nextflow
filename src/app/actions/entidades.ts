'use server';

import type { EstadoAcao } from '@/app/actions/areas';
import { papelNaArea } from '@/lib/acesso';
import { verifySession } from '@/lib/dal';
import { prisma } from '@/lib/prisma';
import { parseId } from '@/lib/schemas/comum';
import { gerarChave, novaEntidadeSchema } from '@/lib/schemas/entidades';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

/**
 * Cria uma entidade com seus campos, em uma única gravação.
 *
 * Regras:
 * - só o dono da área cria entidades nela;
 * - o nome da entidade não se repete na mesma área;
 * - campos de relacionamento só podem apontar para entidades de áreas do mesmo dono.
 */
export async function criarEntidade(dados: unknown): Promise<EstadoAcao> {
  const usuario = await verifySession();

  if (!usuario) return { erro: 'Sua sessão expirou. Entre novamente.' };

  const resultado = novaEntidadeSchema.safeParse(dados);

  if (!resultado.success) return { erro: resultado.error.issues[0]?.message ?? 'Dados inválidos.' };

  const { nome, descricao, campos } = resultado.data;
  const areaId = parseId(resultado.data.Espaco_trabalho_id);

  if (!areaId || (await papelNaArea(areaId, usuario.id)) !== 'dono') return { erro: 'Você não tem permissão para criar entidades nesta área.' };

  const destinos = campos.map((campo) => (campo.tipo === 'relacionamento' ? parseId(campo.Entidade_destino_id) : null));

  if (destinos.some((destino, i) => campos[i].tipo === 'relacionamento' && !destino)) return { erro: 'Entidade relacionada inválida.' };

  const destinosUnicos = [...new Set(destinos.filter((destino) => destino !== null))];

  if (destinosUnicos.length) {
    const permitidos = await prisma.entidades.count({ where: { id: { in: destinosUnicos }, espacos_trabalho: { Usuario_criador_id: usuario.id } } });

    if (permitidos !== destinosUnicos.length) return { erro: 'Uma das entidades relacionadas não existe ou não pertence a você.' };
  }

  const existente = await prisma.entidades.findFirst({ where: { Espaco_trabalho_id: areaId, nome }, select: { id: true } });

  if (existente) return { erro: `Já existe uma entidade chamada "${nome}" nesta área.` };

  try {
    await prisma.entidades.create({
      data: {
        Espaco_trabalho_id: areaId,
        nome,
        descricao,
        Usuario_criador_id: usuario.id,
        campos: {
          create: campos.map((campo, ordem) => ({
            nome: campo.nome,
            chave: gerarChave(campo.nome),
            tipo: campo.tipo,
            obrigatorio: campo.obrigatorio,
            Entidade_destino_id: destinos[ordem],
            ordem,
          })),
        },
      },
    });
  } catch {
    return { erro: 'Não foi possível criar a entidade. Tente novamente.' };
  }

  revalidatePath(`/dashboard/areas/${areaId}`);
  redirect(`/dashboard/areas/${areaId}`);
}
