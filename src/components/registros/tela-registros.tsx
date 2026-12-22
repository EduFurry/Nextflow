'use client';

import { criarRegistro, editarRegistro, excluirRegistro, type ResultadoRegistro } from '@/app/actions/registros';
import type { CampoPreenchimento, ColunaTabela, LayoutPreenchimento, Opcao, RegistroTabela } from '@/components/registros/tipos';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import type { TipoCampo } from '@/lib/schemas/entidades';
import { CLASSES_LARGURA } from '@/lib/schemas/formularios';
import { errosPorCampo, montarSchemaRegistro, valorParaEntrada, type ValorEntrada, type ValoresEntrada } from '@/lib/schemas/registros';
import { cn } from '@/lib/utils_shadcn';
import { ChevronLeftIcon, ChevronRightIcon, LoaderCircle, PencilIcon, PencilRulerIcon, PlusIcon, Trash2Icon, XIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMemo, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';

type Props = {
  areaId: string;
  entidadeId: string;
  dono: boolean;
  podeEditar: boolean;
  layouts: LayoutPreenchimento[];
  layoutInicial: string | null;
  colunas: ColunaTabela[];
  registros: RegistroTabela[];
  /** Opções dos campos de relacionamento, pelo ID da entidade de destino. */
  opcoes: Record<string, Opcao[]>;
  pagina: number;
  totalPaginas: number;
  total: number;
};

const chaveLayout = (layout: LayoutPreenchimento) => layout.id ?? 'padrao';

const valoresVazios = (colunas: ColunaTabela[]): ValoresEntrada =>
  Object.fromEntries(colunas.map((coluna) => [coluna.chave, coluna.tipo === 'booleano' ? false : '']));

function valoresDoRegistro(colunas: ColunaTabela[], registro: RegistroTabela): ValoresEntrada {
  return Object.fromEntries(
    colunas.map((coluna) => [
      coluna.chave,
      coluna.tipo === 'relacionamento' ? (registro.relacionamentos[coluna.chave]?.id ?? '') : valorParaEntrada(coluna.tipo, registro.valores[coluna.chave]),
    ])
  );
}

/** Nome curto de um registro: o primeiro campo de texto preenchido, ou o número. */
function nomeDoRegistro(colunas: ColunaTabela[], registro: RegistroTabela) {
  const coluna = colunas.find((item) => item.tipo === 'texto' && registro.valores[item.chave]);

  return coluna ? String(registro.valores[coluna.chave]) : `Registro #${registro.id}`;
}

/**
 * Tela de dados da entidade: formulário de preenchimento + tabela paginada.
 * Clicar numa linha da tabela coloca o formulário em modo de edição daquele registro.
 */
export function TelaRegistros({
  areaId,
  entidadeId,
  dono,
  podeEditar,
  layouts,
  layoutInicial,
  colunas,
  registros,
  opcoes,
  pagina,
  totalPaginas,
  total,
}: Props) {
  // Sem permissão de edição não há layouts (só a tabela é exibida).
  const [layoutId, setLayoutId] = useState(() => layouts.find((layout) => layout.id === layoutInicial)?.id ?? (layouts[0] ? chaveLayout(layouts[0]) : null));
  const [emEdicao, setEmEdicao] = useState<RegistroTabela | null>(null);
  const [valores, setValores] = useState<ValoresEntrada>(() => valoresVazios(colunas));
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, startTransition] = useTransition();
  const formularioRef = useRef<HTMLFormElement>(null);

  const layout = layouts.find((item) => chaveLayout(item) === layoutId) ?? layouts[0] ?? null;
  const mostrarFormulario = podeEditar && !!layout;

  // A tabela usa os rótulos e a ordem do formulário escolhido; campos fora dele vêm no fim, com o nome da entidade.
  const colunasDaTabela = useMemo(() => {
    if (!layout) return colunas;

    const doFormulario = layout.linhas.flat();
    const chavesDoFormulario = new Set(doFormulario.map((campo) => campo.chave));
    const colunaPorChave = new Map(colunas.map((coluna) => [coluna.chave, coluna]));

    return [
      ...doFormulario.flatMap((campo) => (colunaPorChave.has(campo.chave) ? [{ ...colunaPorChave.get(campo.chave)!, nome: campo.rotulo }] : [])),
      ...colunas.filter((coluna) => !chavesDoFormulario.has(coluna.chave)),
    ];
  }, [layout, colunas]);

  function focarPrimeiroCampo() {
    formularioRef.current?.querySelector<HTMLElement>('[data-campo]')?.focus();
  }

  function editar(registro: RegistroTabela) {
    if (emEdicao?.id === registro.id) return cancelarEdicao();

    setEmEdicao(registro);
    setValores(valoresDoRegistro(colunas, registro));
    setErros({});

    // Com o formulário acima da tabela, rola até ele para mostrar que entrou em edição.
    const formulario = formularioRef.current;

    if (formulario && formulario.getBoundingClientRect().top < 0) formulario.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function cancelarEdicao() {
    setEmEdicao(null);
    setValores(valoresVazios(colunas));
    setErros({});
  }

  function alterarValor(chave: string, valor: ValorEntrada) {
    setValores((atuais) => ({ ...atuais, [chave]: valor }));
    if (erros[chave]) setErros(({ [chave]: _removido, ...outros }) => outros);
  }

  function tratarResultado(resultado: ResultadoRegistro, sucesso: string) {
    if ('erro' in resultado) {
      toast.error(resultado.erro);
      setErros(resultado.errosCampos ?? {});
      return;
    }

    toast.success(sucesso);
    cancelarEdicao();
    // Pronto para o próximo cadastro, como numa planilha.
    requestAnimationFrame(focarPrimeiroCampo);
  }

  function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    if (!layout) return;

    const campos = layout.linhas.flat();
    const doFormulario = Object.fromEntries(campos.map((campo) => [campo.chave, valores[campo.chave]]));
    const validacao = montarSchemaRegistro(campos).safeParse(doFormulario);

    if (!validacao.success) {
      setErros(errosPorCampo(validacao.error));
      toast.error(validacao.error.issues[0]?.message ?? 'Confira os campos destacados.');
      return;
    }

    const registro = emEdicao;

    startTransition(async () => {
      const comum = { Formulario_id: layout.id, valores: doFormulario };
      const resultado = registro ? await editarRegistro({ ...comum, Registro_id: registro.id }) : await criarRegistro({ ...comum, Entidade_id: entidadeId });

      tratarResultado(resultado, registro ? 'Alterações salvas.' : 'Registro cadastrado.');
    });
  }

  function excluir() {
    const registro = emEdicao;

    if (!registro || !window.confirm(`Excluir "${nomeDoRegistro(colunas, registro)}"?`)) return;

    startTransition(async () => tratarResultado(await excluirRegistro(registro.id), 'Registro excluído.'));
  }

  return (
    <div className="grid gap-6">
      {mostrarFormulario && (
        <form
          ref={formularioRef}
          onSubmit={salvar}
          onKeyDown={(e) => e.key === 'Escape' && emEdicao && cancelarEdicao()}
          noValidate
          className={cn(
            'bg-card grid scroll-mt-4 gap-5 rounded-xl border p-4 transition-shadow md:p-5',
            emEdicao && 'border-primary/50 ring-primary/20 ring-4'
          )}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              {emEdicao ? (
                <h2 className="flex items-center gap-2 font-semibold">
                  <PencilIcon className="text-primary size-4 shrink-0" />
                  <span className="truncate">Editando: {nomeDoRegistro(colunas, emEdicao)}</span>
                </h2>
              ) : (
                <h2 className="flex items-center gap-2 font-semibold">
                  <PlusIcon className="size-4 shrink-0" />
                  Novo registro
                </h2>
              )}
              {layout.descricao && <p className="text-muted-foreground text-sm">{layout.descricao}</p>}
            </div>

            <div className="flex items-center gap-1">
              {layouts.length > 1 && (
                <Select
                  items={layouts.map((item) => ({ value: chaveLayout(item), label: item.nome }))}
                  value={layoutId}
                  onValueChange={(valor) => valor && setLayoutId(valor as string)}>
                  <SelectTrigger size="sm" aria-label="Formulário usado">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {layouts.map((item) => (
                      <SelectItem key={chaveLayout(item)} value={chaveLayout(item)}>
                        {item.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {dono && (
                <Link
                  href={
                    layout.id
                      ? `/dashboard/areas/${areaId}/formularios/${layout.id}/editar`
                      : `/dashboard/areas/${areaId}/formularios/novo?entidade=${entidadeId}`
                  }
                  className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                  title={layout.id ? 'Editar o layout deste formulário' : 'Criar um formulário com layout próprio para esta entidade'}>
                  <PencilRulerIcon />
                  {layout.id ? 'Editar layout' : 'Personalizar layout'}
                </Link>
              )}
            </div>
          </div>

          <div className="grid gap-3">
            {layout.linhas.map((linha, indice) => (
              // Mesma grade do construtor: o que se monta lá é o que aparece aqui.
              <div key={indice} className="grid grid-cols-1 gap-3 md:grid-cols-12">
                {linha.map((campo) => (
                  <CampoEntrada
                    key={campo.campoId}
                    campo={campo}
                    valor={valores[campo.chave] ?? (campo.tipo === 'booleano' ? false : '')}
                    erro={erros[campo.chave]}
                    opcoes={campo.destinoId ? (opcoes[campo.destinoId] ?? []) : []}
                    rotuloAtual={emEdicao?.relacionamentos[campo.chave]}
                    desabilitado={salvando}
                    aoAlterar={(valor) => alterarValor(campo.chave, valor)}
                  />
                ))}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t pt-4">
            <Button type="submit" disabled={salvando}>
              {salvando ? <LoaderCircle className="animate-spin" /> : emEdicao ? <PencilIcon /> : <PlusIcon />}
              {emEdicao ? 'Salvar alterações' : 'Cadastrar'}
            </Button>
            {emEdicao ? (
              <>
                <Button type="button" variant="outline" onClick={cancelarEdicao} disabled={salvando} title="Voltar a cadastrar (Esc)">
                  <XIcon />
                  Cancelar
                </Button>
                <Button type="button" variant="ghost" className="text-destructive ml-auto" onClick={excluir} disabled={salvando}>
                  <Trash2Icon />
                  Excluir
                </Button>
              </>
            ) : (
              <Button type="button" variant="ghost" onClick={cancelarEdicao} disabled={salvando}>
                Limpar
              </Button>
            )}
          </div>
        </form>
      )}

      <TabelaRegistros
        colunas={colunasDaTabela}
        registros={registros}
        selecionado={emEdicao?.id ?? null}
        aoSelecionar={mostrarFormulario ? editar : undefined}
        pagina={pagina}
        totalPaginas={totalPaginas}
        total={total}
      />
    </div>
  );
}

function CampoEntrada({
  campo,
  valor,
  erro,
  opcoes,
  rotuloAtual,
  desabilitado,
  aoAlterar,
}: {
  campo: CampoPreenchimento;
  valor: ValorEntrada;
  erro?: string;
  opcoes: Opcao[];
  rotuloAtual?: { id: string; rotulo: string; excluido: boolean };
  desabilitado: boolean;
  aoAlterar: (valor: ValorEntrada) => void;
}) {
  const id = `campo-${campo.campoId}`;
  const idAjuda = `${id}-ajuda`;
  const comum = {
    id,
    'data-campo': true,
    disabled: desabilitado,
    'aria-invalid': !!erro || undefined,
    'aria-describedby': erro || campo.descricao ? idAjuda : undefined,
  };

  function entrada() {
    switch (campo.tipo) {
      case 'texto_longo':
        return <Textarea {...comum} value={valor as string} onChange={(e) => aoAlterar(e.target.value)} placeholder={campo.placeholder} className="min-h-20" />;
      case 'numero':
        return (
          <Input
            {...comum}
            type="text"
            inputMode="decimal"
            value={valor as string}
            onChange={(e) => aoAlterar(e.target.value)}
            placeholder={campo.placeholder || '0'}
          />
        );
      case 'data':
        return <Input {...comum} type="date" value={valor as string} onChange={(e) => aoAlterar(e.target.value)} />;
      case 'booleano':
        return (
          <label className="flex min-h-8 items-center gap-2 text-sm">
            <Checkbox {...comum} checked={valor === true} onCheckedChange={(marcado) => aoAlterar(marcado)} />
            <span className="min-w-0 wrap-break-word">{campo.placeholder || 'Sim'}</span>
          </label>
        );
      case 'relacionamento': {
        // O registro atual pode não estar na lista (excluído ou além do limite de opções).
        const itens = [...opcoes];

        if (valor && !itens.some((opcao) => opcao.value === valor))
          itens.unshift({
            value: valor as string,
            label: rotuloAtual ? `${rotuloAtual.rotulo}${rotuloAtual.excluido ? ' (excluído)' : ''}` : `Registro #${valor}`,
          });

        return (
          <Select items={itens} value={(valor as string) || null} onValueChange={(novo) => aoAlterar((novo as string | null) ?? '')} disabled={desabilitado}>
            <SelectTrigger {...comum} className="w-full min-w-0">
              <SelectValue placeholder={campo.placeholder || `Selecione ${campo.destinoNome ?? 'um registro'}...`} />
            </SelectTrigger>
            <SelectContent>
              {!campo.obrigatorio && valor && (
                <SelectItem value={null} className="text-muted-foreground">
                  Nenhum
                </SelectItem>
              )}
              {itens.length ? (
                itens.map((opcao) => (
                  <SelectItem key={opcao.value} value={opcao.value}>
                    {opcao.label}
                  </SelectItem>
                ))
              ) : (
                <p className="text-muted-foreground px-2 py-1.5 text-sm">Nenhum registro em {campo.destinoNome ?? 'destino'} ainda.</p>
              )}
            </SelectContent>
          </Select>
        );
      }
      default:
        return (
          <Input {...comum} type="text" value={valor as string} onChange={(e) => aoAlterar(e.target.value)} placeholder={campo.placeholder} maxLength={255} />
        );
    }
  }

  return (
    <div className={cn('grid min-w-0 content-start gap-1.5', CLASSES_LARGURA[campo.largura])}>
      <Label htmlFor={id} className="leading-snug wrap-break-word">
        <span>
          {campo.rotulo}
          {campo.obrigatorio && <span className="text-destructive"> *</span>}
        </span>
      </Label>
      {entrada()}
      {(erro || campo.descricao) && (
        <p id={idAjuda} className={cn('text-xs wrap-break-word', erro ? 'text-destructive' : 'text-muted-foreground')}>
          {erro || campo.descricao}
        </p>
      )}
    </div>
  );
}

const formatoNumero = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 10 });

function formatarCelula(tipo: TipoCampo, valor: unknown): React.ReactNode {
  if (valor === null || valor === undefined || valor === '') return <span className="text-muted-foreground">—</span>;

  switch (tipo) {
    case 'numero':
      return typeof valor === 'number' ? formatoNumero.format(valor) : String(valor);
    case 'data': {
      const [ano, mes, dia] = String(valor).split('-');

      return dia ? `${dia}/${mes}/${ano}` : String(valor);
    }
    case 'booleano':
      return valor === true ? 'Sim' : 'Não';
    default:
      return String(valor);
  }
}

function TabelaRegistros({
  colunas,
  registros,
  selecionado,
  aoSelecionar,
  pagina,
  totalPaginas,
  total,
}: {
  colunas: ColunaTabela[];
  registros: RegistroTabela[];
  selecionado: string | null;
  aoSelecionar?: (registro: RegistroTabela) => void;
  pagina: number;
  totalPaginas: number;
  total: number;
}) {
  const caminho = usePathname();

  if (!total)
    return (
      <div className="text-muted-foreground flex min-h-40 flex-col items-center justify-center gap-1 rounded-xl border border-dashed p-8 text-center text-sm">
        <p className="text-foreground font-medium">Nenhum registro ainda</p>
        <p>{aoSelecionar ? 'Preencha o formulário para cadastrar o primeiro.' : 'Os registros cadastrados aparecerão aqui.'}</p>
      </div>
    );

  return (
    <section className="grid min-w-0 gap-2" aria-label="Registros">
      {aoSelecionar && <p className="text-muted-foreground text-xs">Clique em uma linha para editar o registro.</p>}

      <div className="rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow>
              {colunas.map((coluna) => (
                <TableHead key={coluna.chave} className={cn(coluna.tipo === 'numero' && 'text-right')}>
                  {coluna.nome}
                </TableHead>
              ))}
              <TableHead className="text-right">Atualizado em</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {registros.map((registro) => {
              const ativo = registro.id === selecionado;

              return (
                <TableRow
                  key={registro.id}
                  data-state={ativo ? 'selected' : undefined}
                  aria-selected={aoSelecionar ? ativo : undefined}
                  tabIndex={aoSelecionar ? 0 : undefined}
                  onClick={aoSelecionar && (() => aoSelecionar(registro))}
                  onKeyDown={(e) => {
                    if (!aoSelecionar || (e.key !== 'Enter' && e.key !== ' ')) return;

                    e.preventDefault();
                    aoSelecionar(registro);
                  }}
                  className={cn(
                    aoSelecionar && 'focus-visible:bg-muted/50 cursor-pointer outline-none',
                    ativo && 'bg-primary/5! shadow-[inset_3px_0_0_var(--color-primary)]'
                  )}>
                  {colunas.map((coluna) => {
                    const relacionado = registro.relacionamentos[coluna.chave];

                    return (
                      <TableCell key={coluna.chave} className={cn('max-w-64 truncate', coluna.tipo === 'numero' && 'text-right tabular-nums')}>
                        {coluna.tipo === 'relacionamento' ? (
                          relacionado ? (
                            <span
                              className={cn(relacionado.excluido && 'text-muted-foreground line-through')}
                              title={relacionado.excluido ? 'Registro excluído' : undefined}>
                              {relacionado.rotulo}
                            </span>
                          ) : (
                            formatarCelula(coluna.tipo, null)
                          )
                        ) : (
                          formatarCelula(coluna.tipo, registro.valores[coluna.chave])
                        )}
                      </TableCell>
                    );
                  })}
                  <TableCell className="text-muted-foreground text-right tabular-nums">{registro.atualizadoEm}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <nav className="text-muted-foreground flex items-center justify-between gap-2 text-sm" aria-label="Paginação">
        <span>
          {total} {total === 1 ? 'registro' : 'registros'}
          {totalPaginas > 1 && ` · página ${pagina} de ${totalPaginas}`}
        </span>
        {totalPaginas > 1 && (
          <div className="flex gap-1">
            <LinkPagina href={`${caminho}?pagina=${pagina - 1}`} desabilitado={pagina <= 1} rotulo="Página anterior">
              <ChevronLeftIcon />
            </LinkPagina>
            <LinkPagina href={`${caminho}?pagina=${pagina + 1}`} desabilitado={pagina >= totalPaginas} rotulo="Próxima página">
              <ChevronRightIcon />
            </LinkPagina>
          </div>
        )}
      </nav>
    </section>
  );
}

function LinkPagina({ href, desabilitado, rotulo, children }: { href: string; desabilitado: boolean; rotulo: string; children: React.ReactNode }) {
  const classes = buttonVariants({ variant: 'outline', size: 'icon-sm' });

  if (desabilitado)
    return (
      <span className={cn(classes, 'pointer-events-none opacity-50')} aria-disabled aria-label={rotulo}>
        {children}
      </span>
    );

  return (
    <Link href={href} className={classes} aria-label={rotulo} scroll={false}>
      {children}
    </Link>
  );
}
