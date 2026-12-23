'use client';

/** "Horas por dia" (um clique filtra a tabela) e "Onde foi o tempo" (por stack) de Meu trabalho. */

import { PAGE_CARD } from '@/components/page';
import { FOCUS_RING } from '@/components/room-kit';
import { hoursText } from '@/lib/meu-trabalho';
import { NO_STACK, type DayBar } from '@/lib/meu-trabalho-visao';
import { cn } from '@/lib/utils';

const CARD_TITLE = 'text-base font-bold text-foreground';

export function HorasPorDia({ bars, target, selected, onSelect }: { bars: DayBar[]; target: number; selected: string | null; onSelect: (bar: DayBar | null) => void }) {
  const weekly = bars.some((b) => b.days.length > 1);
  const max = Math.max(weekly ? 0 : target, ...bars.map((b) => b.hours), 1);
  const chosen = bars.find((b) => b.id === selected);
  const emptyDays = bars.filter((b) => b.empty).length;
  return (
    <section aria-label={weekly ? 'Horas por semana' : 'Horas por dia'} className={cn(PAGE_CARD, 'flex min-w-0 flex-col gap-3.5 p-5')}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className={CARD_TITLE}>{weekly ? 'Horas por semana' : 'Horas por dia'}</h3>
        <span className="text-[13px] text-muted-foreground" aria-live="polite">
          {chosen ? `Mostrando ${chosen.title.split(':')[0]}. Clique de novo para ver tudo` : emptyDays > 0 ? `${emptyDays} ${emptyDays === 1 ? 'dia útil sem horas' : 'dias úteis sem horas'}` : 'Clique para filtrar a lista'}
        </span>
      </div>
      <div className="overflow-x-auto pb-1">
        <div role="group" aria-label="Escolher um dia" className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(${bars.length > 14 ? 34 : 40}px, 1fr))` }}>
          {bars.map((b) => {
            const on = b.id === selected;
            return (
              <button
                key={b.id}
                type="button"
                aria-pressed={on}
                aria-label={b.title}
                title={b.title}
                onClick={() => onSelect(on ? null : b)}
                className={cn('flex min-w-0 flex-col items-center gap-1 rounded-lg p-0.5 pb-1.5 text-xs transition-colors', FOCUS_RING, on ? 'bg-primary/10' : 'hover:bg-accent')}
              >
                <span className={cn('flex h-[92px] w-full items-end overflow-hidden rounded-md', b.empty ? 'bg-red-500/20' : 'bg-muted')}>
                  <span className="block w-full rounded-t bg-primary" style={{ height: `${(b.hours / max) * 100}%` }} />
                </span>
                <span className={cn('whitespace-nowrap font-semibold tabular-nums', b.empty ? 'text-red-700 dark:text-red-300' : 'text-foreground')}>
                  {b.off ? 'livre' : hoursText(b.hours).replace(' h', '')}
                </span>
                <span className="whitespace-nowrap text-muted-foreground">{b.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function OndeFoiOTempo({ stacks, selected, onSelect }: { stacks: { name: string; hours: number }[]; selected: string; onSelect: (stack: string) => void }) {
  const total = stacks.reduce((a, s) => a + s.hours, 0);
  const max = Math.max(...stacks.map((s) => s.hours), 0.1);
  return (
    <section aria-label="Onde foi o tempo" className={cn(PAGE_CARD, 'flex min-w-0 flex-col gap-2.5 p-5')}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className={CARD_TITLE}>Onde foi o tempo</h3>
        <span className="text-[13px] font-semibold tabular-nums text-muted-foreground">{hoursText(total)}</span>
      </div>
      <div className="flex flex-col gap-1">
        {stacks.map((s) => {
          const value = s.name === NO_STACK ? '__none' : s.name;
          const on = selected === value;
          return (
            <button
              key={s.name}
              type="button"
              aria-pressed={on}
              aria-label={`${s.name}: ${hoursText(s.hours)}`}
              onClick={() => onSelect(on ? '' : value)}
              className={cn('grid min-h-8 grid-cols-[76px_minmax(0,1fr)_56px] items-center gap-2.5 rounded-lg px-1.5 text-left text-[13px] text-foreground transition-colors max-sm:min-h-11', FOCUS_RING, on ? 'bg-primary/10' : 'hover:bg-accent')}
            >
              <span>{s.name}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-muted">
                <span className={cn('block h-full rounded-full', s.name === NO_STACK ? 'bg-muted-foreground/50' : 'bg-primary')} style={{ width: `${(s.hours / max) * 100}%` }} />
              </span>
              <strong className="text-right tabular-nums">{hoursText(s.hours)}</strong>
            </button>
          );
        })}
      </div>
    </section>
  );
}
