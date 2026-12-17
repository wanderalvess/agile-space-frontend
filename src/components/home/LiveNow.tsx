'use client';

import Link from 'next/link';
import { CloudOff } from 'lucide-react';
import { isLive, liveMeta, statusLabel } from '@/hooks/home/derive';
import type { ToolSession } from '@/hooks/home/types';
import { cn } from '@/lib/utils';
import { CARD, FOCUS_RING, IconTile, LIFT, LiveDot, RetryButton, SectionHeading, StatusChip, TOOL_ICON } from './home-ui';

interface Props {
  sessions: ToolSession[];
  /** Mostra a tag da squad em cada card (só para quem acompanha mais de uma). */
  showSquad: boolean;
  /** Busca em andamento (só deixa o "Tentar de novo" ocupado). */
  loading?: boolean;
  /** A última busca falhou e não há nada na tela para mostrar. */
  failed?: boolean;
  /** "Tentar de novo" do aviso de falha (refaz a busca; enquanto isso `loading` fica true). */
  onRetry?: () => void;
}

/**
 * "Ao vivo agora": só aparece quando há sessão (ou quando a busca falhou e pode haver alguma que não deu para mostrar).
 * Sem sessão, e enquanto carrega, a seção some: a próxima cerimônia já está nos chips do topo e no resumo das squads.
 */
export function LiveNow({ sessions, showSquad, loading = false, failed = false, onRetry }: Props) {
  const hasLive = sessions.length > 0;
  if (!hasLive && !failed) return null;
  // O ponto pulsante só quando há algo realmente rolando; sala que aguarda o início aparece na lista sem ele.
  const anyRunning = sessions.some(isLive);

  return (
    <section aria-labelledby="home-live" className="flex flex-col gap-3">
      <SectionHeading id="home-live">
        {anyRunning && <LiveDot />}
        Ao vivo agora
      </SectionHeading>

      {hasLive ? (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {sessions.map((s) => (
            <li key={`${s.tool}:${s.id}`}>
              <Link
                href={s.href}
                className={cn(CARD, 'flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:border-primary/40', LIFT, FOCUS_RING)}
              >
                <IconTile icon={TOOL_ICON[s.tool]} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="min-w-0 truncate text-sm font-bold max-sm:basis-full">{s.title}</span>
                    {showSquad && (
                      <span className="inline-flex h-[18px] shrink-0 items-center rounded-[5px] border border-border px-1.5 text-xs font-bold text-muted-foreground">
                        {s.squadName}
                      </span>
                    )}
                  </span>
                  <span className="flex items-center gap-2">
                    {s.status !== 'async' && (
                      <StatusChip tone={s.status === 'live' ? 'live' : 'neutral'}>{statusLabel(s.status, s.tool)}</StatusChip>
                    )}
                    <span className="truncate text-xs text-muted-foreground">{liveMeta(s)}</span>
                  </span>
                </span>
                <span className="inline-flex h-8 shrink-0 items-center rounded-lg bg-primary px-3 text-[13px] font-bold text-primary-foreground">
                  Entrar
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        // Durante o "Tentar de novo" o aviso fica na tela com o botão ocupado (em vez de piscar o esqueleto).
        <div role="status" aria-live="polite" className={cn(CARD, 'flex flex-wrap items-center gap-4 border-dashed px-5 py-[18px]')}>
          <IconTile icon={CloudOff} size="lg" muted className="h-11 w-11 rounded-xl" />
          <div className="flex min-w-[220px] flex-1 flex-col gap-0.5">
            <p className="text-[15px] font-bold">Não foi possível carregar as sessões</p>
            <p className="text-[13px] text-muted-foreground">A lista tenta de novo sozinha em alguns segundos.</p>
          </div>
          {onRetry && <RetryButton onRetry={onRetry} busy={loading} />}
        </div>
      )}
    </section>
  );
}
