'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/components/room-kit';
import { useNewVersion } from '@/lib/new-version';

/**
 * Aviso de versão nova, uma vez por versão, em qualquer página que tenha o rodapé do portal. É uma faixa baixa de uma
 * linha no canto de baixo à esquerda: no topo ele cobria o cabeçalho das telas (o Sincronizar da squad) e, como cartão,
 * cobria a lista de perguntas de Métricas.
 * "Ver o que mudou" leva às Versões e marca como lido; "Agora não" só dispensa o aviso (o ponto no rodapé fica).
 * Não aparece para visitante sem sessão, nem na própria página Versões.
 */
export function NewVersionNotice() {
  const { showNotice, latest, markRead, dismiss } = useNewVersion();
  const pathname = usePathname() ?? '';
  if (!showNotice || !latest || pathname.startsWith('/changelog')) return null;

  return (
    <div className="pointer-events-none fixed bottom-3 left-3 z-50 max-w-[calc(100vw-1.5rem)] sm:bottom-4 sm:left-4">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1 rounded-full border border-primary/50 bg-card py-1.5 pl-3.5 pr-2 text-[13px] text-card-foreground shadow-[0_8px_24px_rgba(0,0,0,0.3)] motion-safe:animate-in motion-safe:fade-in"
      >
        <Sparkles aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.5} />
        <span className="font-semibold text-foreground">Nova versão {latest}</span>
        <Link
          href="/changelog"
          onClick={() => markRead(latest)}
          className={cn('inline-flex min-h-8 items-center rounded-full px-2 font-semibold text-primary hover:underline max-sm:min-h-11', FOCUS_RING)}
        >
          Ver o que mudou
        </Link>
        <button
          type="button"
          onClick={dismiss}
          className={cn('inline-flex min-h-8 items-center rounded-full px-2 text-muted-foreground hover:bg-accent hover:text-accent-foreground max-sm:min-h-11', FOCUS_RING)}
        >
          Agora não
        </button>
      </div>
    </div>
  );
}
