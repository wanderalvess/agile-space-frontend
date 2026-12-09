'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from '@/components/room-kit';
import { useNewVersion } from '@/lib/new-version';

/**
 * Aviso curto de versão nova, uma vez por versão, em qualquer página que tenha o rodapé do portal.
 * "Ver o que mudou" leva às Versões e marca como lido; "Agora não" só dispensa o aviso (o ponto no rodapé fica).
 * Não aparece para visitante sem sessão, nem na própria página Versões.
 */
export function NewVersionNotice() {
  const { showNotice, latest, markRead, dismiss } = useNewVersion();
  const pathname = usePathname() ?? '';
  const visible = showNotice && !!latest;
  useEffect(() => {
    if (!visible) return;
    const t = window.setTimeout(dismiss, 12000);
    return () => window.clearTimeout(t);
  }, [visible, dismiss]);
  if (!showNotice || !latest || pathname.startsWith('/changelog')) return null;

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-40 w-[min(340px,calc(100vw-2rem))] sm:right-6">
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-border bg-card px-3 py-2 text-card-foreground shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2"
      >
        <p className="min-w-0 flex-1 text-[13px] leading-snug text-foreground">
          Nova versão <span className="font-semibold">{latest}</span>
        </p>
        <Link
          href="/changelog"
          onClick={() => markRead(latest)}
          className={cn('shrink-0 rounded-md px-2 py-1 text-[13px] font-semibold text-primary hover:bg-accent', FOCUS_RING)}
        >
          Ver o que mudou
        </Link>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Dispensar aviso"
          className={cn('inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground', FOCUS_RING)}
        >
          <X aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
        </button>
      </div>
    </div>
  );
}
