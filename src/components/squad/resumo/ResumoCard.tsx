'use client';

import { ArrowDown, ArrowUp, Minus } from 'lucide-react';
import { resumoApi } from '@/app/squad/resumo-api';
import { PAGE_CARD } from '@/components/page';
import { useJiraReport } from '@/hooks/useJiraReport';
import { cardDef, goalText, ITEM_UNITS, type ResumoCardData, type Semaforo } from '@/lib/resumo-cards';
import { cn } from '@/lib/utils';

const DOT: Record<Semaforo, string> = { verde: 'bg-emerald-500', amarelo: 'bg-amber-500', vermelho: 'bg-rose-500' };

function Delta({ label, delta }: { label: string; delta: number | null }) {
  if (delta === null) return <span className="text-muted-foreground">{label}: sem dado</span>;
  const Icon = delta > 0 ? ArrowUp : delta < 0 ? ArrowDown : Minus;
  return (
    <span className="inline-flex items-center gap-1 text-muted-foreground">
      <Icon className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
      <span className="font-semibold tabular-nums text-foreground">{delta > 0 ? '+' : ''}{delta}</span> {label}
    </span>
  );
}

/** Corpo de um cartão já carregado. Sem base de dados mostra "Sem dado", nunca um zero. */
export function ResumoCardView({ card }: { card: ResumoCardData }) {
  const lines = card.itens;
  return (
    <section className={cn(PAGE_CARD, 'flex h-full flex-col gap-3 p-[18px]')} aria-label={card.titulo}>
      <header className="flex items-start justify-between gap-3">
        <h3 className="text-[13px] font-semibold text-muted-foreground">{card.titulo}</h3>
        <span className="shrink-0 text-xs text-muted-foreground">{card.janela}</span>
      </header>

      {card.estado === 'sem-dado' ? (
        <>
          <p className="text-2xl font-bold text-muted-foreground">Sem dado</p>
          <p className="text-[13px] text-muted-foreground">{card.conclusao}</p>
        </>
      ) : lines.length > 0 ? (
        <>
          <ul className="flex flex-col gap-1.5">
            {lines.map((i) => (
              <li key={i.rotulo} className="flex items-center justify-between gap-3 text-[13px]">
                <span className="text-foreground">{i.rotulo}</span>
                <span className="font-semibold tabular-nums text-foreground">
                  {i.valor ?? '—'}{i.valor !== null && ITEM_UNITS[card.id] ? ITEM_UNITS[card.id] : ''}{' '}
                  {i.variacao !== null && (
                    <span className="text-muted-foreground">({i.variacao > 0 ? '+' : ''}{i.variacao})</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-auto text-[13px] text-muted-foreground">{card.conclusao}</p>
        </>
      ) : (
        <>
          <p className="text-3xl font-bold leading-none tabular-nums text-foreground">
            {card.valor} <span className="text-sm font-semibold text-muted-foreground">{card.unidade}</span>
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
            <Delta label="vs. dia anterior" delta={card.variacao.ontem} />
            <Delta label="vs. sprint anterior" delta={card.variacao.sprintAnterior} />
          </div>
          <p className="text-[13px] text-muted-foreground">{card.conclusao}</p>
          {card.meta && (
            <p className="mt-auto flex items-center gap-2 text-[13px] font-semibold text-foreground">
              <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', DOT[card.meta.semaforo])} aria-hidden="true" />
              {goalText(card.meta, card.unidade)}
            </p>
          )}
        </>
      )}
    </section>
  );
}

/** Carrega um cartão do servidor e o desenha. */
export function ResumoCard({ squadId, cardId }: { squadId: string; cardId: string }) {
  const state = useJiraReport<ResumoCardData>(`${squadId}|resumo|${cardId}`, () => resumoApi.card(squadId, cardId));
  const title = cardDef(cardId)?.title ?? cardId;
  if (state.error) {
    return (
      <div className={cn(PAGE_CARD, 'flex h-full flex-col gap-2 p-[18px] text-sm')} role="alert">
        <p className="font-semibold text-foreground">{title}</p>
        <p className="text-muted-foreground">{state.error}</p>
        <button type="button" onClick={state.reload} className="mt-auto self-start rounded-md text-[13px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Tentar de novo
        </button>
      </div>
    );
  }
  if (!state.data) {
    return <div aria-busy="true" aria-label={`Carregando ${title}`} className={cn(PAGE_CARD, 'h-full min-h-[148px] animate-pulse motion-reduce:animate-none')} />;
  }
  return <ResumoCardView card={state.data} />;
}
