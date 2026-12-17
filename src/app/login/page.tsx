'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ArrowRight, Eye, EyeOff, LoaderCircle } from 'lucide-react';
import Link from 'next/link';
import type { SubmitEvent } from 'react';
import { useState } from 'react';

export default function Page() {
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [carregando, setCarregando] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setCarregando(true);

    try {
      const formData = new FormData(event.currentTarget);

      const response = await fetch('/api/usuario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: formData.get('email'), senha: formData.get('senha') }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Erro ao realizar login.');
      }
    } catch (error) {
      console.error(error);
    } finally {
      setCarregando(false);
    }
  }

  return (
    <>
      <div className="relative z-10 w-full max-w-[420px]">
        {/* Logo */}
        <div className="mb-8 flex items-center justify-center gap-2">
          <div className="bg-primary text-primary-foreground flex size-10 items-center justify-center rounded-xl">
            <span className="text-xl font-bold">F</span>
          </div>

          <span className="text-2xl font-bold tracking-tight">fluxora</span>
        </div>

        {/* Formulário */}
        <div className="bg-card rounded-2xl border p-7 shadow-sm sm:p-9">
          <div className="mb-8 space-y-2 text-center">
            <h1 className="text-2xl font-semibold tracking-tight">Bem-vindo de volta</h1>

            <p className="text-muted-foreground text-sm">Entre na sua conta para continuar.</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* E-mail */}
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>

              <Input id="email" name="email" type="email" placeholder="seu@email.com" autoComplete="email" required disabled={carregando} className="h-11" />
            </div>

            {/* Senha */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="senha">Senha</Label>

                <Link href="/recuperar-senha" className="text-muted-foreground hover:text-primary text-xs transition-colors">
                  Esqueceu a senha?
                </Link>
              </div>

              <div className="relative">
                <Input
                  id="senha"
                  name="senha"
                  type={mostrarSenha ? 'text' : 'password'}
                  placeholder="Digite sua senha"
                  autoComplete="current-password"
                  required
                  disabled={carregando}
                  className="h-11 pr-11"
                />

                <button
                  type="button"
                  onClick={() => setMostrarSenha(!mostrarSenha)}
                  className="text-muted-foreground hover:text-foreground absolute top-1/2 right-3 -translate-y-1/2 transition-colors"
                  aria-label={mostrarSenha ? 'Ocultar senha' : 'Mostrar senha'}>
                  {mostrarSenha ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {/* Entrar */}
            <Button type="submit" className="h-11 w-full" disabled={carregando}>
              {carregando ? (
                <>
                  <LoaderCircle className="animate-spin" />
                  Entrando...
                </>
              ) : (
                <>
                  Entrar na plataforma
                  <ArrowRight />
                </>
              )}
            </Button>

            {/* Cadastro */}
            <div className="text-muted-foreground pt-2 text-center text-sm">
              Ainda não tem uma conta?{' '}
              <Link href="/cadastro" className="text-foreground font-medium underline-offset-4 hover:underline">
                Criar conta
              </Link>
            </div>
          </form>
        </div>

        <p className="text-muted-foreground mt-8 text-center text-xs">© {new Date().getFullYear()} Fluxora. Todos os direitos reservados.</p>
      </div>
    </>
  );
}
