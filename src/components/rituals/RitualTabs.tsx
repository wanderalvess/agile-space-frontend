'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { FOCUS_RING } from '@/components/room-kit';
import { fetchLiveSessions } from '@/hooks/home/sources';
import { isLive } from '@/hooks/home/derive';
import type { ToolSession } from '@/hooks/home/types';
import { useHomeResource } from '@/hooks/home/useHomeResource';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import { getModule } from '@/lib/modules-registry';
import type { RitualKind } from '@/lib/ritual-join';
import { cn } from '@/lib/utils';

export const RITUALS: readonly RitualKind[] = ['poker', 'retro', 'showcase', 'brainstorming', 'health', 'action-plan'];

const NONE: ToolSession[] = [];
/** O ponto verde é só um aviso: uma consulta leve por minuto basta (o limite de requisições é por IP do escritório). */
const REFRESH_MS = 60_000;

/** Quais rituais têm sala ao vivo na squad ativa. Falha = nenhum ponto, nunca erro na tela. */
function useLiveRituals(): ReadonlySet<string> {
  const { squadId, squadName } = useActiveSquad();
  const { data } = useHomeResource(() => fetchLiveSessions([{ id: squadId, name: squadName }]), `ritual-tabs:${squadId}`, NONE, {
    enabled: !!squadId,
    intervalMs: REFRESH_MS,
    refetchOnFocus: true,
  });
  return new Set(data.filter(isLive).map((s) => s.tool));
}

/** Os seis rituais no topo de cada entrada: troca de um para o outro sem voltar à Home. */
export function RitualTabs({ current }: { current: RitualKind }) {
  const live = useLiveRituals();
  const router = useRouter();
  return (
    <nav aria-label="Rituais">
      <ul className="m-0 hidden w-fit list-none flex-wrap gap-1 rounded-[14px] border border-border bg-card p-1 md:flex">
        {RITUALS.map((key) => {
          const on = key === current;
          return (
            <li key={key}>
              <Link
                href={getModule(key).href}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  'inline-flex h-10 items-center gap-2 rounded-[10px] px-3.5 text-sm font-semibold transition-colors',
                  on ? 'bg-primary text-primary-foreground [.theme-totvs:not(.dark)_&]:text-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  FOCUS_RING,
                )}
              >
                {getModule(key).label}
                {live.has(key) && (
                  <>
                    <span aria-hidden="true" className={cn('h-2 w-2 rounded-full', on ? 'bg-current' : 'bg-emerald-500')} />
                    <span className="sr-only">, ao vivo agora</span>
                  </>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="relative md:hidden">
        <select
          aria-label="Trocar de ritual"
          value={current}
          onChange={(e) => router.push(getModule(e.target.value as RitualKind).href)}
          className={cn('h-11 w-full appearance-none rounded-xl border border-border bg-card pl-3.5 pr-10 text-base font-bold text-foreground', FOCUS_RING)}
        >
          {RITUALS.map((key) => (
            <option key={key} value={key}>{getModule(key).label}{live.has(key) ? ' (ao vivo)' : ''}</option>
          ))}
        </select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
      </div>
    </nav>
  );
}
