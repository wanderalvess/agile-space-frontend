'use client';

import React, { useState } from 'react';
import { Check, Copy, Link2, Loader2, Share2 } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ModalButton } from '@/components/room-kit';
import { FIELD, FOCUS_RING } from '@/components/room-kit/tokens';
import { cn } from '@/lib/utils';

interface ShareConversionProps {
  /** Cria a cópia no servidor e devolve o link. Lança erro com a mensagem a mostrar. */
  onCreate: () => Promise<string>;
  /** Por que ainda não dá para compartilhar (ex.: falta executar). Vazio = pode. */
  blockedReason?: string;
  /** O link vale para este conteúdo; mudou a entrada, a spec ou a saída, o link anterior some. */
  link: string | null;
  onCopied: (ok: boolean) => void;
  iconButtonClass: string;
}

/** Botão "Compartilhar" da barra do Sandbox: grava uma cópia congelada (entrada, spec e saída) e entrega o link. */
export function ShareConversion({ onCreate, blockedReason, link, onCopied, iconButtonClass }: ShareConversionProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const copyLink = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      onCopied(true);
    } catch {
      onCopied(false); // sem permissão da área de transferência: o link continua no campo, para copiar à mão
    }
  };

  const create = async () => {
    setBusy(true);
    setError(null);
    setCopied(false);
    try {
      const created = await onCreate();
      await copyLink(created);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível criar o link.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <ModalButton title="Compartilhar esta conversão" className={cn(iconButtonClass, FOCUS_RING)}>
          <Share2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          <span className="sr-only">Compartilhar</span>
        </ModalButton>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(380px,calc(100vw-2rem))] rounded-xl p-4">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <strong className="text-sm">Compartilhar esta conversão</strong>
            <span className="text-[13px] leading-snug text-muted-foreground">
              Guarda uma cópia congelada da entrada, da spec e da saída. Quem tiver o link e estiver logado no portal consegue abrir, editar e executar sem mexer no seu layout.
            </span>
          </div>
          <span className="rounded-lg bg-amber-500/10 px-2.5 py-2 text-xs leading-snug text-amber-900 dark:text-amber-200">
            Qualquer pessoa logada no portal que receba o link vê o conteúdo. Não compartilhe dados sensíveis de cliente.
          </span>

          {link ? (
            <div className="flex flex-col gap-2">
              <label htmlFor="jolt-share-link" className="text-xs font-semibold text-muted-foreground">Link da cópia</label>
              <div className="flex items-center gap-2">
                <input id="jolt-share-link" readOnly value={link} onFocus={(e) => e.currentTarget.select()} className={cn(FIELD, 'h-10 min-w-0 flex-1 font-code text-xs')} />
                <ModalButton onClick={() => void copyLink(link)} className="h-10 shrink-0 gap-2 px-3">
                  {copied ? <Check className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> : <Copy className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
                  {copied ? 'Copiado' : 'Copiar'}
                </ModalButton>
              </div>
            </div>
          ) : (
            <>
              {blockedReason && <span role="status" className="text-[13px] text-muted-foreground">{blockedReason}</span>}
              <ModalButton variant="primary" onClick={() => void create()} disabled={busy || !!blockedReason} className="h-10 gap-2">
                {busy ? <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" /> : <Link2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />}
                {busy ? 'Criando…' : 'Gerar link e copiar'}
              </ModalButton>
            </>
          )}
          {error && <span role="alert" className="text-[13px] font-semibold text-red-700 dark:text-red-300">{error}</span>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
