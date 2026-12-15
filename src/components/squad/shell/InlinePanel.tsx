'use client';

/**
 * Invólucro "inline" dos diálogos de Configurações: aceita as mesmas props do `Modal` do kit, mas desenha o conteúdo
 * como um cartão dentro da página (título, texto de apoio, corpo e rodapé de ações). Assim a seção reaproveita o
 * formulário do diálogo sem mudar a regra: só muda o invólucro. `open` e `onOpenChange` ficam por compatibilidade
 * (a seção está sempre aberta; Cancelar só chama `onOpenChange(false)` para quem quiser restaurar o rascunho).
 */

import type { ComponentType } from 'react';
import { Modal, type ModalProps } from '@/components/room-kit';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export function InlinePanel({ title, description, headerExtra, children, footerStart, footer, className, bodyClassName }: ModalProps) {
  return (
    <Card className={cn('flex min-w-0 flex-col overflow-hidden', className)}>
      <header className="flex flex-col gap-1 px-5 pb-3 pt-5">
        <h2 className="text-base font-semibold leading-tight text-foreground">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </header>
      {headerExtra}
      <div className={cn('min-w-0 px-5 pb-5 pt-1', bodyClassName)}>{children}</div>
      {(footer || footerStart) && (
        <footer className="flex flex-wrap items-center gap-x-2 gap-y-2.5 border-t border-border bg-muted/40 px-5 py-3">
          {footerStart && <div className="flex min-w-0 items-center gap-2 max-sm:basis-full sm:flex-1">{footerStart}</div>}
          {footer && <div className="ml-auto flex shrink-0 items-center justify-end gap-2">{footer}</div>}
        </footer>
      )}
    </Card>
  );
}

/** O invólucro que o diálogo usa: o Modal do kit, ou o cartão da seção quando `inline`. */
export function panelFor(inline?: boolean): ComponentType<ModalProps> {
  return inline ? InlinePanel : Modal;
}
