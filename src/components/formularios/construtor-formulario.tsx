'use client';

import { criarFormulario, editarFormulario } from '@/app/actions/formularios';
import { PreviaCampo } from '@/components/formularios/previa-campo';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { ROTULOS_TIPO_CAMPO, type TipoCampo } from '@/lib/schemas/entidades';
import { CLASSES_LARGURA, COLUNAS_GRADE, LARGURAS, maiorLarguraQueCabe, ROTULOS_LARGURA, type Largura } from '@/lib/schemas/formularios';
import { cn } from '@/lib/utils_shadcn';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AlertTriangleIcon, GripVerticalIcon, LoaderCircle, MousePointerClickIcon, PlusIcon, RowsIcon, XIcon } from 'lucide-react';
import Link from 'next/link';
import { useId, useMemo, useState, useTransition } from 'react';
import { toast } from 'sonner';

export type CampoDisponivel = { id: string; nome: string; tipo: TipoCampo; obrigatorio: boolean; destino: string | null };

export type EntidadeDisponivel = { id: string; nome: string; campos: CampoDisponivel[] };

export type ItemLayout = { campoId: string; largura: Largura; rotulo: string; placeholder: string; descricao: string; obrigatorio: boolean };

/** Formulário já salvo, para abrir o construtor em modo de edição. */
export type FormularioInicial = { id: string; nome: string; descricao: string; entidadeId: string; linhas: ItemLayout[][] };

type Linha = { id: string; itens: ItemLayout[] };

// IDs usados pelo dnd-kit para diferenciar campos e áreas de soltura.
const ID_DISPONIVEIS = 'disponiveis';
const ID_NOVA_LINHA = 'nova-linha';
const idCampo = (campoId: string) => `campo:${campoId}`;
const idLinha = (linhaId: string) => `linha:${linhaId}`;

const opcoesLargura = LARGURAS.map((largura) => ({ value: largura, label: ROTULOS_LARGURA[largura] }));

const espacoOcupado = (linha: Linha) => linha.itens.reduce((total, item) => total + item.largura, 0);

/** Prioriza o campo sob o ponteiro; se não houver, a linha/área; por último, o que estiver mais perto. */
const deteccaoColisao: CollisionDetection = (args) => {
  const sobPonteiro = pointerWithin(args);
  const campo = sobPonteiro.find((colisao) => String(colisao.id).startsWith('campo:'));

  if (campo) return [campo];
  if (sobPonteiro.length) return [sobPonteiro[0]];

  return rectIntersection(args);
};

type Props = { areaId: string; entidades: EntidadeDisponivel[]; entidadeInicial?: string; formulario?: FormularioInicial };

/** Construtor de formulários: cria um novo ou, recebendo `formulario`, edita um existente. */
export function ConstrutorFormulario({ areaId, entidades, entidadeInicial, formulario }: Props) {
  const dndId = useId();
  const editando = !!formulario;
  const [nome, setNome] = useState(formulario?.nome ?? '');
  const [descricao, setDescricao] = useState(formulario?.descricao ?? '');
  const [entidadeId, setEntidadeId] = useState<string | null>(formulario?.entidadeId ?? entidadeInicial ?? (entidades.length === 1 ? entidades[0].id : null));
  // IDs determinísticos nas linhas iniciais, para o HTML do servidor e do cliente coincidirem.
  const [linhas, setLinhas] = useState<Linha[]>(() => formulario?.linhas.map((itens, indice) => ({ id: `inicial-${indice}`, itens })) ?? []);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [salvando, startTransition] = useTransition();

  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const entidade = entidades.find((item) => item.id === entidadeId) ?? null;
  const camposPorId = useMemo(() => new Map(entidade?.campos.map((campo) => [campo.id, campo])), [entidade]);
  const idsNoLayout = new Set(linhas.flatMap((linha) => linha.itens.map((item) => item.campoId)));
  const disponiveis = entidade?.campos.filter((campo) => !idsNoLayout.has(campo.id)) ?? [];
  const obrigatoriosFaltando = disponiveis.filter((campo) => campo.obrigatorio);
  const itemSelecionado = linhas.flatMap((linha) => linha.itens).find((item) => item.campoId === selecionado) ?? null;

  const novoItem = (campo: CampoDisponivel, largura: Largura): ItemLayout => ({
    campoId: campo.id,
    largura,
    rotulo: campo.nome,
    placeholder: '',
    descricao: '',
    obrigatorio: campo.obrigatorio,
  });

  const novaLinha = (itens: ItemLayout[]): Linha => ({ id: crypto.randomUUID(), itens });

  function trocarEntidade(id: string | null) {
    if (id === entidadeId) return;
    if (linhas.length && !window.confirm('Trocar a entidade remove os campos já colocados no formulário. Continuar?')) return;

    setEntidadeId(id);
    setLinhas([]);
    setSelecionado(null);
  }

  function adicionarEmNovaLinha(campo: CampoDisponivel) {
    setLinhas((atuais) => [...atuais, novaLinha([novoItem(campo, 12)])]);
    setSelecionado(campo.id);
  }

  function adicionarTodos() {
    setLinhas((atuais) => [...atuais, ...disponiveis.map((campo) => novaLinha([novoItem(campo, 12)]))]);
  }

  function removerDoLayout(campoId: string) {
    setLinhas((atuais) =>
      atuais.map((linha) => ({ ...linha, itens: linha.itens.filter((item) => item.campoId !== campoId) })).filter((linha) => linha.itens.length)
    );
    if (selecionado === campoId) setSelecionado(null);
  }

  function alterarItem(campoId: string, alteracao: Partial<ItemLayout>) {
    setLinhas((atuais) =>
      atuais.map((linha) => ({ ...linha, itens: linha.itens.map((item) => (item.campoId === campoId ? { ...item, ...alteracao } : item)) }))
    );
  }

  function aoComecarArrastar(evento: DragStartEvent) {
    setArrastando(String(evento.active.id).slice('campo:'.length));
  }

  function aoSoltar({ active, over }: DragEndEvent) {
    setArrastando(null);

    if (!over) return;

    const campoId = String(active.id).slice('campo:'.length);
    const destinoId = String(over.id);
    const campo = camposPorId.get(campoId);

    if (!campo) return;

    const linhaOrigem = linhas.find((linha) => linha.itens.some((item) => item.campoId === campoId)) ?? null;
    const itemAtual = linhaOrigem?.itens.find((item) => item.campoId === campoId) ?? novoItem(campo, 12);

    // Soltou na lista de campos: tira do formulário.
    if (destinoId === ID_DISPONIVEIS || (destinoId.startsWith('campo:') && !idsNoLayout.has(destinoId.slice(6)))) {
      if (linhaOrigem) removerDoLayout(campoId);
      return;
    }

    // Soltou na área "nova linha": cria uma linha só com este campo, em largura inteira.
    if (destinoId === ID_NOVA_LINHA) {
      setLinhas((atuais) => [
        ...atuais.map((linha) => ({ ...linha, itens: linha.itens.filter((item) => item.campoId !== campoId) })).filter((linha) => linha.itens.length),
        novaLinha([{ ...itemAtual, largura: 12 }]),
      ]);
      setSelecionado(campoId);
      return;
    }

    // Soltou numa linha ou sobre outro campo: descobre a linha e a posição.
    const linhaDestino = destinoId.startsWith('linha:')
      ? linhas.find((linha) => idLinha(linha.id) === destinoId)
      : linhas.find((linha) => linha.itens.some((item) => idCampo(item.campoId) === destinoId));

    if (!linhaDestino) return;

    const indiceSobre = linhaDestino.itens.findIndex((item) => idCampo(item.campoId) === destinoId);

    if (linhaOrigem?.id === linhaDestino.id) {
      const indiceAtual = linhaDestino.itens.findIndex((item) => item.campoId === campoId);
      const novoIndice = indiceSobre === -1 ? linhaDestino.itens.length - 1 : indiceSobre;

      setLinhas((atuais) =>
        atuais.map((linha) => (linha.id === linhaDestino.id ? { ...linha, itens: arrayMove(linha.itens, indiceAtual, novoIndice) } : linha))
      );
      return;
    }

    const espacoLivre = COLUNAS_GRADE - espacoOcupado(linhaDestino);
    const largura = itemAtual.largura <= espacoLivre ? itemAtual.largura : maiorLarguraQueCabe(espacoLivre);

    if (!largura) {
      toast.error('Não há espaço nesta linha. Diminua um campo ou solte em "Nova linha".');
      return;
    }

    const indiceInsercao = indiceSobre === -1 ? linhaDestino.itens.length : indiceSobre;

    setLinhas((atuais) =>
      atuais
        .map((linha) => {
          const itens = linha.itens.filter((item) => item.campoId !== campoId);

          if (linha.id === linhaDestino.id) itens.splice(indiceInsercao, 0, { ...itemAtual, largura });

          return { ...linha, itens };
        })
        .filter((linha) => linha.itens.length)
    );
    setSelecionado(campoId);
  }

  function salvar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    if (!entidade) return void toast.error('Escolha a entidade do formulário.');
    if (obrigatoriosFaltando.length)
      return void toast.error(`Coloque no formulário os campos obrigatórios: ${obrigatoriosFaltando.map((campo) => campo.nome).join(', ')}.`);

    const dados = {
      Entidade_id: entidade.id,
      nome,
      descricao,
      linhas: linhas.map((linha) =>
        linha.itens.map((item) => ({
          Campo_entidade_id: item.campoId,
          largura: item.largura,
          // Rótulo igual ao nome do campo não é gravado: assim acompanha renomeações do campo.
          rotulo: item.rotulo.trim() === camposPorId.get(item.campoId)?.nome ? '' : item.rotulo,
          placeholder: item.placeholder,
          descricao: item.descricao,
          obrigatorio: item.obrigatorio,
        }))
      ),
    };

    startTransition(async () => {
      const resultado = formulario ? await editarFormulario(formulario.id, dados) : await criarFormulario(dados);

      if (resultado?.erro) toast.error(resultado.erro);
    });
  }

  const campoArrastado = arrastando ? camposPorId.get(arrastando) : null;
  const itemArrastado = arrastando ? linhas.flatMap((linha) => linha.itens).find((item) => item.campoId === arrastando) : null;

  return (
    <form onSubmit={salvar} className="grid gap-6">
      <section className="grid gap-4 md:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="formulario-nome">Nome do formulário</Label>
          <Input
            id="formulario-nome"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex.: Cadastro de cliente"
            maxLength={150}
            required
            disabled={salvando}
          />
        </div>
        <div className="grid gap-2">
          <Label>Entidade</Label>
          <Select
            items={entidades.map((item) => ({ value: item.id, label: item.nome }))}
            value={entidadeId}
            onValueChange={(valor) => trocarEntidade(valor as string | null)}
            disabled={salvando || editando}>
            <SelectTrigger className="w-full" aria-label="Entidade do formulário">
              <SelectValue placeholder="Escolha a entidade..." />
            </SelectTrigger>
            <SelectContent>
              {entidades.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {editando && <p className="text-muted-foreground text-xs">A entidade de um formulário salvo não pode ser trocada.</p>}
        </div>
        <div className="grid gap-2 md:col-span-2">
          <Label htmlFor="formulario-descricao">Descrição (opcional)</Label>
          <Textarea
            id="formulario-descricao"
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Aparece no topo do formulário, para orientar quem preenche."
            maxLength={2000}
            className="min-h-14"
            disabled={salvando}
          />
        </div>
      </section>

      {!entidade ? (
        <div className="text-muted-foreground rounded-xl border border-dashed p-10 text-center text-sm">Escolha uma entidade para montar o formulário.</div>
      ) : (
        <DndContext
          id={dndId}
          sensors={sensores}
          collisionDetection={deteccaoColisao}
          onDragStart={aoComecarArrastar}
          onDragEnd={aoSoltar}
          onDragCancel={() => setArrastando(null)}>
          <div className="grid items-start gap-4 lg:grid-cols-[15rem_minmax(0,1fr)_17rem]">
            {/* Campos da entidade ainda fora do formulário */}
            <ListaDisponiveis campos={disponiveis} aoAdicionar={adicionarEmNovaLinha} aoAdicionarTodos={adicionarTodos} desabilitado={salvando} />

            {/* Prévia ao vivo do formulário */}
            <section className="bg-muted/30 grid gap-3 rounded-xl border p-4" aria-label="Prévia do formulário">
              <div>
                <h2 className="text-lg font-semibold">{nome.trim() || 'Formulário sem nome'}</h2>
                {descricao.trim() && <p className="text-muted-foreground text-sm">{descricao}</p>}
              </div>

              {linhas.map((linha) => (
                <LinhaFormulario key={linha.id} linha={linha}>
                  {linha.itens.map((item) => {
                    const campo = camposPorId.get(item.campoId)!;

                    return (
                      <CampoNoFormulario
                        key={item.campoId}
                        item={item}
                        campo={campo}
                        espacoLivre={COLUNAS_GRADE - espacoOcupado(linha)}
                        selecionado={selecionado === item.campoId}
                        aoSelecionar={() => setSelecionado(item.campoId)}
                        aoAlterar={(alteracao) => alterarItem(item.campoId, alteracao)}
                        aoRemover={() => removerDoLayout(item.campoId)}
                      />
                    );
                  })}
                </LinhaFormulario>
              ))}

              <AreaNovaLinha vazia={!linhas.length} />
            </section>

            {/* Propriedades do campo selecionado */}
            <PainelPropriedades
              item={itemSelecionado}
              campo={itemSelecionado ? camposPorId.get(itemSelecionado.campoId)! : null}
              espacoLivre={itemSelecionado ? COLUNAS_GRADE - espacoOcupado(linhas.find((linha) => linha.itens.includes(itemSelecionado))!) : 0}
              aoAlterar={(alteracao) => itemSelecionado && alterarItem(itemSelecionado.campoId, alteracao)}
              aoRemover={() => itemSelecionado && removerDoLayout(itemSelecionado.campoId)}
            />
          </div>

          <DragOverlay dropAnimation={null}>
            {campoArrastado && (
              <div className="bg-background ring-primary/40 grid w-64 gap-1.5 rounded-lg p-3 shadow-lg ring-2">
                <span className="text-sm font-medium">{itemArrastado?.rotulo || campoArrastado.nome}</span>
                <PreviaCampo tipo={campoArrastado.tipo} destino={campoArrastado.destino} />
              </div>
            )}
          </DragOverlay>
        </DndContext>
      )}

      {obrigatoriosFaltando.length > 0 && (
        <p className="flex items-center gap-2 text-sm text-amber-700 dark:text-amber-400">
          <AlertTriangleIcon className="size-4 shrink-0" />
          Campos obrigatórios ainda fora do formulário: {obrigatoriosFaltando.map((campo) => campo.nome).join(', ')}.
        </p>
      )}

      <div className="flex gap-2 border-t pt-6">
        <Button type="submit" disabled={salvando || !entidade}>
          {salvando && <LoaderCircle className="animate-spin" />}
          {editando ? 'Salvar alterações' : 'Criar formulário'}
        </Button>
        <Link href={`/dashboard/areas/${areaId}/formularios`} className={buttonVariants({ variant: 'outline' })}>
          Cancelar
        </Link>
      </div>
    </form>
  );
}

function ListaDisponiveis({
  campos,
  aoAdicionar,
  aoAdicionarTodos,
  desabilitado,
}: {
  campos: CampoDisponivel[];
  aoAdicionar: (campo: CampoDisponivel) => void;
  aoAdicionarTodos: () => void;
  desabilitado: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: ID_DISPONIVEIS });

  return (
    <aside ref={setNodeRef} className={cn('bg-card grid gap-3 rounded-xl border p-3 transition-colors', isOver && 'border-destructive/50 bg-destructive/5')}>
      <div>
        <h2 className="text-sm font-semibold">Campos da entidade</h2>
        <p className="text-muted-foreground text-xs">Arraste para a prévia. Solte aqui para tirar do formulário.</p>
      </div>

      {campos.length ? (
        <>
          <ul className="grid gap-1.5">
            {campos.map((campo) => (
              <CampoDisponivelItem key={campo.id} campo={campo} aoAdicionar={() => aoAdicionar(campo)} desabilitado={desabilitado} />
            ))}
          </ul>
          {campos.length > 1 && (
            <Button type="button" variant="ghost" size="sm" onClick={aoAdicionarTodos} disabled={desabilitado}>
              <RowsIcon />
              Adicionar todos
            </Button>
          )}
        </>
      ) : (
        <p className="text-muted-foreground py-4 text-center text-xs">Todos os campos já estão no formulário.</p>
      )}
    </aside>
  );
}

function CampoDisponivelItem({ campo, aoAdicionar, desabilitado }: { campo: CampoDisponivel; aoAdicionar: () => void; desabilitado: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: idCampo(campo.id), disabled: desabilitado });

  return (
    <li ref={setNodeRef} className={cn('bg-background flex items-center gap-2 rounded-lg border py-1.5 pr-1 pl-2 text-sm', isDragging && 'opacity-40')}>
      <button
        type="button"
        className="text-muted-foreground hover:text-foreground flex min-w-0 flex-1 cursor-grab touch-none items-center gap-2 text-left active:cursor-grabbing"
        aria-label={`Arrastar ${campo.nome}`}
        {...attributes}
        {...listeners}>
        <GripVerticalIcon className="size-4 shrink-0" />
        <span className="min-w-0">
          <span className="text-foreground block truncate">
            {campo.nome}
            {campo.obrigatorio && <span className="text-destructive"> *</span>}
          </span>
          <span className="block truncate text-xs">{ROTULOS_TIPO_CAMPO[campo.tipo]}</span>
        </span>
      </button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={aoAdicionar}
        disabled={desabilitado}
        aria-label={`Adicionar ${campo.nome} em uma nova linha`}>
        <PlusIcon />
      </Button>
    </li>
  );
}

function LinhaFormulario({ linha, children }: { linha: Linha; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: idLinha(linha.id) });

  return (
    <SortableContext items={linha.itens.map((item) => idCampo(item.campoId))} strategy={rectSortingStrategy}>
      <div
        ref={setNodeRef}
        className={cn(
          'grid grid-cols-1 gap-3 rounded-lg border border-transparent p-1.5 transition-colors md:grid-cols-12',
          isOver ? 'border-primary/40 bg-primary/5' : 'hover:border-border border-dashed'
        )}>
        {children}
      </div>
    </SortableContext>
  );
}

function CampoNoFormulario({
  item,
  campo,
  espacoLivre,
  selecionado,
  aoSelecionar,
  aoAlterar,
  aoRemover,
}: {
  item: ItemLayout;
  campo: CampoDisponivel;
  espacoLivre: number;
  selecionado: boolean;
  aoSelecionar: () => void;
  aoAlterar: (alteracao: Partial<ItemLayout>) => void;
  aoRemover: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: idCampo(item.campoId) });

  // O card ocupa exatamente a fração escolhida (`min-w-0` impede que o conteúdo alargue a coluna da grade).
  // Ferramentas (mover, largura, remover) ficam numa barra própria; o rótulo vem em seguida, com a
  // largura toda do card, quebrando linha quando é longo — como ficará no formulário de verdade.
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      onClick={aoSelecionar}
      className={cn(
        'bg-background relative grid min-w-0 content-start gap-1.5 rounded-lg border px-2.5 pt-1 pb-2.5 transition-shadow',
        CLASSES_LARGURA[item.largura],
        selecionado ? 'ring-primary/50 border-primary/50 ring-2' : 'hover:border-foreground/20',
        isDragging && 'opacity-40'
      )}>
      <div className="-mx-1.5 flex min-w-0 items-center gap-0.5">
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground cursor-grab touch-none rounded p-0.5 active:cursor-grabbing"
          aria-label={`Mover ${item.rotulo || campo.nome}`}
          {...attributes}
          {...listeners}>
          <GripVerticalIcon className="size-4" />
        </button>
        <span className="text-muted-foreground min-w-0 flex-1 truncate text-[11px]">{ROTULOS_TIPO_CAMPO[campo.tipo]}</span>
        <SeletorLargura largura={item.largura} espacoLivre={espacoLivre} aoAlterar={(largura) => aoAlterar({ largura })} compacto />
        <Button type="button" variant="ghost" size="icon-xs" onClick={aoRemover} aria-label={`Tirar ${campo.nome} do formulário`}>
          <XIcon />
        </Button>
      </div>

      <div className="flex min-w-0 items-start gap-0.5">
        {/* O rótulo é editável direto na prévia: o que se vê é o que será exibido. */}
        <textarea
          rows={1}
          value={item.rotulo}
          onChange={(e) => aoAlterar({ rotulo: e.target.value.replace(/\n/g, ' ') })}
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          onFocus={aoSelecionar}
          placeholder={campo.nome}
          maxLength={150}
          aria-label={`Rótulo de ${campo.nome}`}
          className="focus-visible:bg-muted placeholder:text-muted-foreground w-full min-w-0 resize-none rounded bg-transparent px-0.5 text-sm leading-snug font-medium wrap-break-word outline-none field-sizing-content"
        />
        {(campo.obrigatorio || item.obrigatorio) && <span className="text-destructive text-sm leading-snug">*</span>}
      </div>

      <PreviaCampo tipo={campo.tipo} placeholder={item.placeholder} destino={campo.destino} />
      {item.descricao.trim() && <p className="text-muted-foreground text-xs wrap-break-word">{item.descricao}</p>}
    </div>
  );
}

function SeletorLargura({
  largura,
  espacoLivre,
  aoAlterar,
  compacto,
}: {
  largura: Largura;
  espacoLivre: number;
  aoAlterar: (largura: Largura) => void;
  compacto?: boolean;
}) {
  return (
    <Select items={opcoesLargura} value={largura} onValueChange={(valor) => valor && aoAlterar(valor as Largura)}>
      <SelectTrigger
        size="sm"
        className={cn(compacto && 'hidden h-6! shrink-0 gap-0.5 px-1.5 text-xs md:flex [&_svg]:size-3!')}
        aria-label="Largura do campo"
        onClick={(e) => e.stopPropagation()}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {opcoesLargura.map((opcao) => (
          // Só larguras que cabem no espaço livre da linha (somando a largura atual do campo).
          <SelectItem key={opcao.value} value={opcao.value} disabled={opcao.value > espacoLivre + largura}>
            {opcao.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function AreaNovaLinha({ vazia }: { vazia: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: ID_NOVA_LINHA });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'text-muted-foreground flex items-center justify-center gap-2 rounded-lg border-2 border-dashed text-center text-sm transition-colors',
        vazia ? 'min-h-40 p-6' : 'p-3',
        isOver && 'border-primary/50 bg-primary/5 text-foreground'
      )}>
      <PlusIcon className="size-4" />
      {vazia ? 'Arraste campos para cá para montar o formulário' : 'Solte aqui para criar uma nova linha'}
    </div>
  );
}

function PainelPropriedades({
  item,
  campo,
  espacoLivre,
  aoAlterar,
  aoRemover,
}: {
  item: ItemLayout | null;
  campo: CampoDisponivel | null;
  espacoLivre: number;
  aoAlterar: (alteracao: Partial<ItemLayout>) => void;
  aoRemover: () => void;
}) {
  if (!item || !campo)
    return (
      <aside className="text-muted-foreground bg-card flex flex-col items-center gap-2 rounded-xl border p-6 text-center text-sm">
        <MousePointerClickIcon className="size-6" />
        Clique em um campo da prévia para configurá-lo.
      </aside>
    );

  return (
    <aside className="bg-card grid gap-4 rounded-xl border p-4" aria-label="Propriedades do campo">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold">{campo.nome}</h2>
          <p className="text-muted-foreground text-xs">
            {ROTULOS_TIPO_CAMPO[campo.tipo]}
            {campo.destino && ` → ${campo.destino}`}
          </p>
        </div>
        {campo.obrigatorio && <Badge variant="secondary">Obrigatório</Badge>}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="prop-rotulo">Rótulo</Label>
        <Input id="prop-rotulo" value={item.rotulo} onChange={(e) => aoAlterar({ rotulo: e.target.value })} placeholder={campo.nome} maxLength={150} />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="prop-placeholder">{campo.tipo === 'booleano' ? 'Texto ao lado da caixa' : 'Texto de exemplo (placeholder)'}</Label>
        <Input id="prop-placeholder" value={item.placeholder} onChange={(e) => aoAlterar({ placeholder: e.target.value })} maxLength={255} />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="prop-descricao">Texto de ajuda</Label>
        <Textarea
          id="prop-descricao"
          value={item.descricao}
          onChange={(e) => aoAlterar({ descricao: e.target.value })}
          placeholder="Aparece abaixo do campo"
          maxLength={500}
          className="min-h-14"
        />
      </div>

      <div className="grid gap-2">
        <Label>Largura na linha</Label>
        <SeletorLargura largura={item.largura} espacoLivre={espacoLivre} aoAlterar={(largura) => aoAlterar({ largura })} />
      </div>

      <Label className="flex items-start gap-2 font-normal">
        <Checkbox
          checked={campo.obrigatorio || item.obrigatorio}
          onCheckedChange={(marcado) => aoAlterar({ obrigatorio: marcado })}
          disabled={campo.obrigatorio}
          className="mt-0.5"
        />
        <span>
          Obrigatório neste formulário
          {campo.obrigatorio && <span className="text-muted-foreground block text-xs">Definido como obrigatório na entidade.</span>}
        </span>
      </Label>

      <Button type="button" variant="destructive" size="sm" onClick={aoRemover}>
        <XIcon />
        Tirar do formulário
      </Button>
    </aside>
  );
}
