import "server-only";

import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";

import { prisma } from "@/lib/prisma";

const secret = process.env.SESSION_SECRET;

if (!secret) throw new Error("secret não foi configurada.");

const encodedKey = new TextEncoder().encode(secret);

/**
 * Assina um JWT (HS256) com o `sessionId` no payload. Expira em 7 dias.
 *
 * @param sessionId - ID da sessão a ser embutido no token.
 * @returns JWT assinado.
 */
async function encrypt(sessionId: string) {
  return new SignJWT({ sessionId }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("7d").sign(encodedKey);
}

/**
 * Valida e decodifica um JWT, retornando o `sessionId` do payload.
 *
 * @param token - JWT a ser verificado.
 * @returns O `sessionId` ou `null` se o token for inválido/expirado.
 */
async function decrypt(token: string) {
  try {
    const { payload } = await jwtVerify(token, encodedKey, {
      algorithms: ["HS256"],
    });

    if (typeof payload.sessionId !== "string") return null;

    return payload.sessionId;
  } catch {
    return null;
  }
}

/**
 * Cria uma sessão para o usuário: persiste no banco, gera o JWT e
 * grava o cookie `httpOnly` no cliente.
 *
 * @param userId - ID do usuário dono da sessão.
 */
export async function createSession(userId: bigint) {
  const expiresAt = new Date(Date.now() + Number(process.env.SESSION_DURATION));
  const sessionId = randomUUID();

  await prisma.sessoes.create({
    data: {
      id: sessionId,
      Usuario_id: userId,
      expira_em: expiresAt,
    },
  });

  const token = await encrypt(sessionId);
  const cookieStore = await cookies();

  cookieStore.set(process.env.COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    expires: expiresAt,
    sameSite: "lax",
    path: "/",
  });
}

/**
 * Lê o cookie de sessão, valida o JWT e busca a sessão no banco.
 *
 * @returns A sessão (`{ id, Usuario_id, expira_em }`) ou `null` se
 *          não houver cookie, token inválido ou sessão expirada.
 */
export async function getSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(process.env.COOKIE_NAME)?.value;

  if (!token) return null;

  const sessionId = await decrypt(token);

  if (!sessionId) return null;

  const session = await prisma.sessoes.findFirst({
    where: {
      id: sessionId,
      expira_em: {
        gt: new Date(),
      },
    },
    select: {
      id: true,
      Usuario_id: true,
      expira_em: true,
    },
  });

  return session ?? null;
}

/**
 * Remove a sessão atual: apaga o registro no banco (se houver token válido)
 * e limpa o cookie de sessão.
 */
export async function deleteSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(process.env.COOKIE_NAME)?.value;

  if (token) {
    const sessionId = await decrypt(token);

    if (sessionId) {
      await prisma.sessoes.deleteMany({
        where: { id: sessionId },
      });
    }
  }

  cookieStore.delete(process.env.COOKIE_NAME);
}