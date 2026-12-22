import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type { TipoCampo } from '@/lib/schemas/entidades';
import { ChevronDownIcon } from 'lucide-react';

type Props = { tipo: TipoCampo; placeholder?: string; destino?: string | null };

/**
 * Prévia (não interativa) do input de um campo, como ele aparecerá no formulário.
 */
export function PreviaCampo({ tipo, placeholder, destino }: Props) {
  const comum = { readOnly: true, tabIndex: -1, 'aria-hidden': true, placeholder, className: 'pointer-events-none' } as const;

  switch (tipo) {
    case 'texto_longo':
      return <Textarea {...comum} className="pointer-events-none min-h-16 resize-none" />;
    case 'numero':
      return <Input {...comum} type="text" inputMode="numeric" placeholder={placeholder || '0'} />;
    case 'data':
      return <Input {...comum} type="text" placeholder={placeholder || 'dd/mm/aaaa'} />;
    case 'booleano':
      return (
        <div className="text-muted-foreground pointer-events-none flex min-h-8 min-w-0 items-center gap-2 text-sm" aria-hidden>
          <Checkbox tabIndex={-1} />
          <span className="min-w-0 wrap-break-word">{placeholder || 'Sim'}</span>
        </div>
      );
    case 'relacionamento':
      return (
        <div
          className="border-input text-muted-foreground pointer-events-none flex h-8 min-w-0 items-center justify-between gap-1 rounded-lg border px-2.5 text-sm dark:bg-input/30"
          aria-hidden>
          <span className="truncate">{placeholder || `Selecione ${destino ?? 'um registro'}...`}</span>
          <ChevronDownIcon className="size-4 shrink-0" />
        </div>
      );
    default:
      return <Input {...comum} type="text" />;
  }
}
