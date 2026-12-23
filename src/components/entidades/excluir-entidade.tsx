'use client';

import { excluirEntidade } from '@/app/actions/entidades';
import { Button } from '@/components/ui/button';
import { LoaderCircle, Trash2Icon } from 'lucide-react';
import { useTransition } from 'react';
import { toast } from 'sonner';

type Props = {
  entidadeId: string;
  nome: string;
  /** Motivo pelo qual a exclusão está bloqueada (referências de outras entidades), ou `null`. */
  bloqueio: string | null;
  totalRegistros: number;
  totalFormularios: number;
  /** Campos de outras entidades que apontam para esta e ficarão ocultos, ex.: "Venda › Cliente". */
  camposOcultados: string[];
};

const plural = (total: number, singular: string, plural: string) => `${total} ${total === 1 ? singular : plural}`;

/** Zona de perigo: exclui a entidade de fato (com confirmação digitando o nome). */
export function ExcluirEntidade({ entidadeId, nome, bloqueio, totalRegistros, totalFormularios, camposOcultados }: Props) {
  const [excluindo, startTransition] = useTransition();

  function excluir() {
    const confirmacao = window.prompt(`Esta ação não pode ser desfeita. Digite "${nome}" para excluir a entidade.`);

    if (confirmacao === null) return;
    if (confirmacao.trim() !== nome) return void toast.error('O nome digitado não confere. Nada foi excluído.');

    startTransition(async () => {
      const resultado = await excluirEntidade(entidadeId);

      if (resultado?.erro) toast.error(resultado.erro);
    });
  }

  return (
    <section className="border-destructive/40 grid max-w-4xl gap-3 rounded-xl border p-4">
      <div>
        <h2 className="text-destructive text-base font-semibold">Excluir entidade</h2>
        {bloqueio ? (
          <p className="text-sm">{bloqueio} Remova esses vínculos antes de excluir.</p>
        ) : (
          <div className="text-muted-foreground grid gap-1 text-sm">
            <p>
              Apaga de vez a entidade, {plural(totalRegistros, 'registro', 'registros')} e {plural(totalFormularios, 'formulário', 'formulários')}.
            </p>
            {camposOcultados.length > 0 && (
              <p>Os campos que apontam para ela em outras entidades ficarão ocultos (os dados deles são preservados): {camposOcultados.join(', ')}.</p>
            )}
          </div>
        )}
      </div>
      <Button type="button" variant="destructive" className="justify-self-start" onClick={excluir} disabled={excluindo || !!bloqueio}>
        {excluindo ? <LoaderCircle className="animate-spin" /> : <Trash2Icon />}
        Excluir entidade
      </Button>
    </section>
  );
}
