'use client';

import { criarEntidade } from '@/app/actions/entidades';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { gerarChave, ROTULOS_TIPO_CAMPO, TIPOS_CAMPO, type TipoCampo } from '@/lib/schemas/entidades';
import { LoaderCircle, PlusIcon, Trash2Icon } from 'lucide-react';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

type Campo = { uid: string; nome: string; tipo: TipoCampo; obrigatorio: boolean; Entidade_destino_id: string | null };

type Destino = { id: string; nome: string; area: string };

const opcoesTipo = TIPOS_CAMPO.map((tipo) => ({ value: tipo, label: ROTULOS_TIPO_CAMPO[tipo] }));

const novoCampo = (): Campo => ({ uid: crypto.randomUUID(), nome: '', tipo: 'texto', obrigatorio: false, Entidade_destino_id: null });

export function NovaEntidadeForm({ areaId, destinos }: { areaId: string; destinos: Destino[] }) {
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [campos, setCampos] = useState<Campo[]>(() => [novoCampo()]);
  const [salvando, startTransition] = useTransition();

  const opcoesDestino = destinos.map((destino) => ({ value: destino.id, label: `${destino.nome} (${destino.area})` }));

  function alterarCampo(uid: string, alteracao: Partial<Campo>) {
    setCampos((atuais) => atuais.map((campo) => (campo.uid === uid ? { ...campo, ...alteracao } : campo)));
  }

  function removerCampo(uid: string) {
    setCampos((atuais) => atuais.filter((campo) => campo.uid !== uid));
  }

  function salvar(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    startTransition(async () => {
      const resultado = await criarEntidade({ Espaco_trabalho_id: areaId, nome, descricao, campos: campos.map(({ uid: _uid, ...campo }) => campo) });

      if (resultado?.erro) toast.error(resultado.erro);
    });
  }

  return (
    <form onSubmit={salvar} className="grid max-w-4xl gap-8">
      <section className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="entidade-nome">Nome da entidade</Label>
          <Input
            id="entidade-nome"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex.: Cliente"
            maxLength={150}
            required
            disabled={salvando}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="entidade-descricao">Descrição (opcional)</Label>
          <Textarea
            id="entidade-descricao"
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="O que esta entidade representa?"
            maxLength={2000}
            disabled={salvando}
          />
        </div>
      </section>

      <section className="grid gap-3">
        <div>
          <h2 className="text-base font-semibold">Campos</h2>
          <p className="text-muted-foreground text-sm">Defina as informações que cada registro vai ter.</p>
        </div>

        <ul className="grid gap-3">
          {campos.map((campo, indice) => (
            <li key={campo.uid} className="bg-card grid gap-3 rounded-xl border p-4 md:grid-cols-[1fr_11rem_auto_auto] md:items-start">
              <div className="grid gap-1.5">
                <Label htmlFor={`campo-nome-${campo.uid}`} className="md:sr-only">
                  Nome do campo {indice + 1}
                </Label>
                <Input
                  id={`campo-nome-${campo.uid}`}
                  value={campo.nome}
                  onChange={(e) => alterarCampo(campo.uid, { nome: e.target.value })}
                  placeholder="Nome do campo, ex.: CPF"
                  maxLength={150}
                  required
                  disabled={salvando}
                />
                {campo.nome.trim() && <span className="text-muted-foreground text-xs">Chave: {gerarChave(campo.nome)}</span>}
              </div>

              <div className="grid gap-2">
                <Select
                  items={opcoesTipo}
                  value={campo.tipo}
                  onValueChange={(tipo) => alterarCampo(campo.uid, { tipo: tipo as TipoCampo, Entidade_destino_id: null })}
                  disabled={salvando}>
                  <SelectTrigger className="w-full" aria-label={`Tipo do campo ${indice + 1}`}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {opcoesTipo.map((opcao) => (
                      <SelectItem key={opcao.value} value={opcao.value}>
                        {opcao.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {campo.tipo === 'relacionamento' &&
                  (opcoesDestino.length ? (
                    <Select
                      items={opcoesDestino}
                      value={campo.Entidade_destino_id}
                      onValueChange={(destino) => alterarCampo(campo.uid, { Entidade_destino_id: destino as string | null })}
                      disabled={salvando}>
                      <SelectTrigger className="w-full" aria-label={`Entidade relacionada do campo ${indice + 1}`}>
                        <SelectValue placeholder="Relaciona com..." />
                      </SelectTrigger>
                      <SelectContent>
                        {opcoesDestino.map((opcao) => (
                          <SelectItem key={opcao.value} value={opcao.value}>
                            {opcao.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className="text-muted-foreground text-xs">Crie outra entidade antes para poder relacionar.</span>
                  ))}
              </div>

              <Label className="flex h-8 items-center gap-2 font-normal">
                <Checkbox checked={campo.obrigatorio} onCheckedChange={(marcado) => alterarCampo(campo.uid, { obrigatorio: marcado })} disabled={salvando} />
                Obrigatório
              </Label>

              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => removerCampo(campo.uid)}
                disabled={salvando || campos.length === 1}
                aria-label={`Remover campo ${indice + 1}`}>
                <Trash2Icon />
              </Button>
            </li>
          ))}
        </ul>

        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() => setCampos((atuais) => [...atuais, novoCampo()])}
          disabled={salvando}>
          <PlusIcon />
          Adicionar campo
        </Button>
      </section>

      <div className="flex gap-2 border-t pt-6">
        <Button type="submit" disabled={salvando}>
          {salvando && <LoaderCircle className="animate-spin" />}
          Criar entidade
        </Button>
        <Link href={`/dashboard/areas/${areaId}`} className={buttonVariants({ variant: 'outline' })}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
