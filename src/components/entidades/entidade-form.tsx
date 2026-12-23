'use client';

import { criarEntidade, editarEntidade } from '@/app/actions/entidades';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ROTULOS_TIPO_CAMPO, TIPOS_CAMPO, type TipoCampo } from '@/lib/schemas/entidades';
import { cn } from '@/lib/utils_shadcn';
import { LoaderCircle, LockIcon, PlusIcon, Trash2Icon, Undo2Icon } from 'lucide-react';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';

/** Campo já salvo, para abrir o formulário em modo de edição. */
export type CampoExistente = { id: string; nome: string; tipo: TipoCampo; obrigatorio: boolean; Entidade_destino_id: string | null; valores: number };

export type EntidadeExistente = { id: string; nome: string; descricao: string; campos: CampoExistente[] };

type Campo = {
  uid: string;
  /** Presente nos campos já salvos. */
  id?: string;
  nome: string;
  tipo: TipoCampo;
  obrigatorio: boolean;
  Entidade_destino_id: string | null;
  /** Registros com valor (ou vínculos) neste campo, nos campos já salvos. */
  valores: number;
  /** Campo salvo marcado para exclusão (ocultação) ao salvar. */
  excluir: boolean;
};

type Destino = { id: string; nome: string; area: string };

const opcoesTipo = TIPOS_CAMPO.map((tipo) => ({ value: tipo, label: ROTULOS_TIPO_CAMPO[tipo] }));

const novoCampo = (): Campo => ({
  uid: crypto.randomUUID(),
  nome: '',
  tipo: 'texto',
  obrigatorio: false,
  Entidade_destino_id: null,
  valores: 0,
  excluir: false,
});

const plural = (total: number, singular: string, plural: string) => `${total} ${total === 1 ? singular : plural}`;

type Props = { areaId: string; destinos: Destino[]; entidade?: EntidadeExistente };

/** Cria uma entidade ou, recebendo `entidade`, edita a estrutura de uma existente. */
export function EntidadeForm({ areaId, destinos, entidade }: Props) {
  const [nome, setNome] = useState(entidade?.nome ?? '');
  const [descricao, setDescricao] = useState(entidade?.descricao ?? '');
  const [campos, setCampos] = useState<Campo[]>(() => entidade?.campos.map((campo) => ({ ...campo, uid: campo.id, excluir: false })) ?? [novoCampo()]);
  const [salvando, startTransition] = useTransition();

  const opcoesDestino = destinos.map((destino) => ({ value: destino.id, label: `${destino.nome} (${destino.area})` }));
  const ativos = campos.filter((campo) => !campo.excluir);
  const original = new Map(entidade?.campos.map((campo) => [campo.id, campo]));

  function alterarCampo(uid: string, alteracao: Partial<Campo>) {
    setCampos((atuais) => atuais.map((campo) => (campo.uid === uid ? { ...campo, ...alteracao } : campo)));
  }

  // Campo novo some da lista; campo salvo fica marcado (pode desfazer até salvar).
  function removerCampo(campo: Campo) {
    if (campo.id) alterarCampo(campo.uid, { excluir: true });
    else setCampos((atuais) => atuais.filter((item) => item.uid !== campo.uid));
  }

  function salvar(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const definicao = ({ id, nome, tipo, obrigatorio, Entidade_destino_id }: Campo) => ({ id, nome, tipo, obrigatorio, Entidade_destino_id });

    startTransition(async () => {
      const resultado = entidade
        ? await editarEntidade(entidade.id, {
            nome,
            descricao,
            campos: ativos.map(definicao),
            excluir: campos.filter((campo) => campo.excluir).map((campo) => campo.id!),
          })
        : await criarEntidade({ Espaco_trabalho_id: areaId, nome, descricao, campos: ativos.map(definicao) });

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
          <p className="text-muted-foreground text-sm">
            {entidade
              ? 'Renomear um campo não afeta os dados: cada campo tem uma identidade própria, independente do nome.'
              : 'Defina as informações que cada registro vai ter.'}
          </p>
        </div>

        <ul className="grid gap-3">
          {campos.map((campo, indice) => {
            const travado = !!campo.id && campo.valores > 0;
            const tipoOriginal = campo.id ? original.get(campo.id)?.tipo : undefined;

            if (campo.excluir)
              return (
                <li key={campo.uid} className="border-destructive/40 bg-destructive/5 flex flex-wrap items-center gap-3 rounded-xl border border-dashed p-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium line-through">{campo.nome}</p>
                    <p className="text-muted-foreground text-xs">
                      Será excluído ao salvar: some das telas e dos formulários.
                      {campo.valores > 0 && ` Os valores de ${plural(campo.valores, 'registro', 'registros')} ficam guardados.`}
                    </p>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={() => alterarCampo(campo.uid, { excluir: false })} disabled={salvando}>
                    <Undo2Icon />
                    Desfazer
                  </Button>
                </li>
              );

            return (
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
                  {campo.id ? (
                    <span className="text-muted-foreground text-xs">
                      {campo.valores ? `${plural(campo.valores, 'registro', 'registros')} com valor` : 'Nenhum valor cadastrado ainda'}
                    </span>
                  ) : (
                    entidade && <span className="text-xs text-emerald-700 dark:text-emerald-400">Campo novo</span>
                  )}
                </div>

                <div className="grid gap-2">
                  <Select
                    items={opcoesTipo}
                    value={campo.tipo}
                    onValueChange={(tipo) =>
                      alterarCampo(campo.uid, {
                        tipo: tipo as TipoCampo,
                        Entidade_destino_id: tipo === tipoOriginal ? (original.get(campo.id!)?.Entidade_destino_id ?? null) : null,
                      })
                    }
                    disabled={salvando || travado}>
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
                        disabled={salvando || travado}>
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

                  {travado && (
                    <span className="text-muted-foreground flex items-start gap-1 text-xs">
                      <LockIcon className="mt-0.5 size-3 shrink-0" />
                      {campo.tipo === 'relacionamento' ? 'Tipo e destino travados: há vínculos.' : 'Tipo travado: há valores cadastrados.'}
                    </span>
                  )}
                </div>

                <Label className="flex h-8 items-center gap-2 font-normal">
                  <Checkbox checked={campo.obrigatorio} onCheckedChange={(marcado) => alterarCampo(campo.uid, { obrigatorio: marcado })} disabled={salvando} />
                  Obrigatório
                </Label>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className={cn(campo.id && 'hover:text-destructive')}
                  onClick={() => removerCampo(campo)}
                  disabled={salvando || ativos.length === 1}
                  aria-label={`${campo.id ? 'Excluir' : 'Remover'} campo ${indice + 1}`}
                  title={campo.id ? 'Excluir campo (os valores ficam guardados)' : 'Remover campo'}>
                  <Trash2Icon />
                </Button>
              </li>
            );
          })}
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
          {entidade ? 'Salvar alterações' : 'Criar entidade'}
        </Button>
        <Link
          href={entidade ? `/dashboard/areas/${areaId}/entidades/${entidade.id}` : `/dashboard/areas/${areaId}`}
          className={buttonVariants({ variant: 'outline' })}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}
