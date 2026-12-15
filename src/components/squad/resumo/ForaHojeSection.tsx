'use client';

import { CalendarOff } from 'lucide-react';
import { resumoApi } from '@/app/squad/resumo-api';
import { SidePanelSection } from '@/components/page';
import { useJiraReport } from '@/hooks/useJiraReport';
import type { ResumoForaHoje } from '@/lib/resumo-cards';

/** "Quem está fora hoje": feriado ou ausência do dia inteiro. O motivo só chega para a liderança. */
export function ForaHojeSection({ squadId }: { squadId: string }) {
  const state = useJiraReport<ResumoForaHoje>(`${squadId}|resumo|fora-hoje`, () => resumoApi.foraHoje(squadId));
  if (state.error) return null;
  return (
    <SidePanelSection title="Quem está fora hoje" icon={CalendarOff}>
      {!state.data ? (
        <div aria-busy="true" aria-label="Carregando ausências" className="h-10 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
      ) : state.data.feriado !== null ? (
        <p className="text-[13px] text-foreground">Feriado{state.data.feriado ? `: ${state.data.feriado}` : ''}. Ninguém é esperado hoje.</p>
      ) : state.data.pessoas.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">Ninguém ausente hoje.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {state.data.pessoas.map((p) => (
            <li key={p.nome} className="text-[13px] text-foreground">
              <span className="font-semibold">{p.nome}</span>
              {p.motivo ? <span className="text-muted-foreground"> · {p.motivo}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </SidePanelSection>
  );
}
