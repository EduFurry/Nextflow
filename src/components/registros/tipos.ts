import type { TipoCampo } from '@/lib/schemas/entidades';
import type { Largura } from '@/lib/schemas/formularios';
import type { RegraCampo } from '@/lib/schemas/registros';

/** Campo como aparece no formulário de preenchimento (regra + apresentação). */
export type CampoPreenchimento = RegraCampo & {
  campoId: string;
  largura: Largura;
  placeholder: string;
  descricao: string;
  /** Entidade de destino, nos campos de relacionamento. */
  destinoId: string | null;
  destinoNome: string | null;
};

/** Formulário pronto para preencher. `id` nulo = layout padrão (a entidade ainda não tem formulário). */
export type LayoutPreenchimento = { id: string | null; nome: string; descricao: string; linhas: CampoPreenchimento[][] };

export type ColunaTabela = { chave: string; nome: string; tipo: TipoCampo };

export type RelacionamentoTabela = { id: string; rotulo: string; excluido: boolean };

export type RegistroTabela = {
  id: string;
  /** Conteúdo de `registros.dados`, pela chave do campo. */
  valores: Record<string, unknown>;
  /** Registro relacionado de cada campo de relacionamento, pela chave do campo. */
  relacionamentos: Record<string, RelacionamentoTabela>;
  atualizadoEm: string;
};

export type Opcao = { value: string; label: string };
