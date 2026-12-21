'use client';

import { criarArea } from '@/app/actions/areas';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { FolderPlusIcon, LoaderCircle } from 'lucide-react';
import { useActionState, useEffect } from 'react';
import { toast } from 'sonner';

export function NovaAreaDialog({ variante = 'default' }: { variante?: 'default' | 'outline' }) {
  const [estado, acao, salvando] = useActionState(criarArea, undefined);

  useEffect(() => {
    if (estado?.erro) toast.error(estado.erro);
  }, [estado]);

  return (
    <Dialog>
      <DialogTrigger render={<Button variant={variante} />}>
        <FolderPlusIcon />
        Nova área
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form action={acao} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Nova área de trabalho</DialogTitle>
            <DialogDescription>A área começa particular. Você poderá compartilhá-la depois.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="area-nome">Nome</Label>
            <Input id="area-nome" name="nome" placeholder="Ex.: Clientes" maxLength={150} required autoFocus disabled={salvando} />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="area-descricao">Descrição (opcional)</Label>
            <Textarea id="area-descricao" name="descricao" placeholder="Para que serve esta área?" maxLength={2000} disabled={salvando} />
          </div>

          <DialogFooter>
            <DialogClose render={<Button variant="outline" type="button" />}>Cancelar</DialogClose>
            <Button type="submit" disabled={salvando}>
              {salvando && <LoaderCircle className="animate-spin" />}
              Criar área
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
