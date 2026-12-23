'use client';

import { useEffect, useMemo, useState } from 'react';
import { metricasPessoaisApi } from '@/app/squad/metricas-pessoais-api';
import type { MyDay } from '@/lib/meu-espaco';
import { isoDay, type WorkResult } from '@/lib/meu-trabalho';
import { PLAIN_CALENDAR, addDays, dayBars, hasDays, mondayOf, type DayBar, type WorkCalendar } from '@/lib/meu-trabalho-visao';
import type { MeuTrabalho } from '@/lib/metricas-pessoais';
import { meuEspacoApi } from './meu-espaco-api';
import { meuTrabalhoApi } from './meu-trabalho-api';

/** undefined = carregando; Error = não deu, com o motivo do servidor. */
export type Loaded<T> = T | Error | undefined;

export function ready<T>(v: Loaded<T>): T | null {
  return v === undefined || v instanceof Error ? null : v;
}

function useLoad<T>(run: (() => Promise<T>) | null, key: string): Loaded<T> {
  const [state, setState] = useState<{ key: string; value: Loaded<T> }>({ key: '', value: undefined });
  useEffect(() => {
    if (!run) return;
    let alive = true;
    const put = (value: Loaded<T>) => { if (alive) setState({ key, value }); };
    run().then(put, (e: unknown) => put(e instanceof Error ? e : new Error('Não foi possível ler agora.')));
    return () => { alive = false; };
    // `key` diz quando reler; `run` é recriada a cada desenho.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state.key === key ? state.value : undefined;
}

export interface MeuDia {
  today: string;
  day: Loaded<MyDay>;
  /** null = sem squad ativa. */
  sprint: Loaded<MeuTrabalho> | null;
  work: Loaded<WorkResult>;
  /** Segunda a sexta desta semana. */
  week: DayBar[];
  /** Horas lançadas e esperadas até hoje, só nos dias em que se esperava trabalho. */
  weekHours: number;
  weekExpected: number;
  /** Dias úteis recentes sem hora nenhuma; vazio para quem não lança horas. */
  emptyDays: DayBar[];
}

/** O que a aba Início junta: pendências, sprint, semana e horas recentes. Cada parte falha sozinha. */
export function useMeuDia(squadId: string | undefined, enabled: boolean, sprintEnabled = enabled): MeuDia {
  const today = isoDay(new Date());
  const monday = mondayOf(today);
  const from = [monday, addDays(today, -7)].sort()[0];
  const on = enabled ? today : 'off';
  const day = useLoad(enabled ? meuEspacoApi.hoje : null, `dia:${on}`);
  const sprint = useLoad(sprintEnabled && squadId ? () => metricasPessoaisApi.meuTrabalho(squadId) : null, `sprint:${sprintEnabled ? today : 'off'}:${squadId ?? ''}`);
  const work = useLoad(enabled ? () => meuTrabalhoApi.list(from, today) : null, `horas:${on}`);
  const calendar = useLoad<WorkCalendar>(enabled ? () => meuEspacoApi.calendario(from, addDays(monday, 4)) : null, `calendario:${on}`);

  const derived = useMemo(() => {
    const cal = ready(calendar) ?? PLAIN_CALENDAR;
    const result = ready(work);
    const items = result?.itens ?? [];
    const week = dayBars(items, monday, addDays(monday, 4), cal, today).filter((b) => b.id <= addDays(monday, 4));
    const soFar = week.filter((b) => b.id <= today);
    const logs = ready(sprint ?? undefined)?.temHoras ?? hasDays(items);
    return {
      week,
      weekHours: soFar.reduce((a, b) => a + b.hours, 0),
      weekExpected: soFar.filter((b) => !b.off).length * cal.horasPorDia,
      // Sem as horas lidas, truncadas ou sem calendário não dá para afirmar que o dia ficou vazio.
      emptyDays: result && !result.truncado && ready(calendar) && logs ? dayBars(items, from, addDays(today, -1), cal, today).filter((b) => b.empty) : [],
    };
  }, [calendar, work, sprint, monday, from, today]);

  return { today, day, sprint: squadId ? sprint : null, work, ...derived };
}
