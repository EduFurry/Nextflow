'use server';

import { deleteSession } from '@/lib/session';
import { redirect } from 'next/navigation';

/**
 * Encerra a sessão atual (banco + cookie) e redireciona para o login.
 */
export async function logout() {
  await deleteSession();
  redirect('/login');
}
