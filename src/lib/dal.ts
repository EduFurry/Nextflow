import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";

import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";

/**
 * Verifica a sessão atual e retorna o usuário autenticado.
 *
 * Memoizado por requisição via `cache` do React, evitando consultas
 * repetidas ao banco no mesmo render.
 *
 * @returns O usuário (`{ id, nome, email }`) ou `null` se não houver
 *          sessão válida ou o usuário não existir.
 */
export const verifySession = cache(async () => {
  const session = await getSession();

  if (!session) return null;

  const usuario = await prisma.usuarios.findUnique({
    where: {
      id: session.Usuario_id,
    },
    select: {
      id: true,
      nome: true,
      email: true,
    },
  });

  if (!usuario) return null;
  else return usuario;
});

/**
 * Garante que há um usuário autenticado; caso contrário, redireciona
 * para `/login`.
 *
 * @returns O usuário autenticado (`{ id, nome, email }`).
 */
export async function requireSession() {
  const session = await verifySession();

  if (!session) redirect("/login");

  return session;
}