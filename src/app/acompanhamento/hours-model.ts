import type { Habit, PersonHours, SquadHours, SquadHoursStatus } from './api';

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "2026-12-09" vira "qua 09/12" (sem depender do fuso do navegador). */
export function dayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${wd} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}

/** Só o dia e o mês: "09/12". */
export function shortDay(iso: string): string {
  const [, m, d] = iso.split('-');
  return d && m ? `${d}/${m}` : iso;
}

/** 6 vira "6h", 1.5 vira "1,5h", `null` vira "—". */
export function formatHours(h: number | null | undefined): string {
  if (h === null || h === undefined) return '—';
  const r = Math.round(h * 10) / 10;
  return `${Number.isInteger(r) ? r : String(r).replace('.', ',')}h`;
}

/** Texto do hábito de lançamento. Descreve o padrão; não é nota. */
export function habitText(p: Pick<PersonHours, 'habit' | 'zeroStreak'>): string {
  if (p.zeroStreak >= 2) return `${p.zeroStreak} dias úteis sem lançamento`;
  const byHabit: Record<Habit, string> = {
    DAILY: 'Lança quase todo dia',
    BATCH: 'Lança em poucos dias, de uma vez',
    IRREGULAR: 'Lança com intervalos',
    NONE: 'Sem lançamento no período',
    UNKNOWN: '—',
  };
  return byHabit[p.habit] ?? '—';
}

/** Descrição de leitor de tela de uma célula: "3h de 6h", "sem lançamento" ou "não lido". */
export function cellLabel(day: string, hours: number | null, capacity: number | null): string {
  if (hours === null) return `${dayLabel(day)}: horas não lidas do Jira`;
  if (hours === 0) return `${dayLabel(day)}: sem lançamento`;
  return `${dayLabel(day)}: ${formatHours(hours)}${capacity ? ` de ${formatHours(capacity)}` : ''}`;
}

export interface TeamSummary {
  lastDay: string | null;
  /** Soma das horas do último dia das squads com dado lido. */
  lastDayHours: number;
  /** Pessoas com dado lido no último dia. */
  people: number;
  /** Dessas, quantas ficaram com 0h. */
  zeroLastDay: number;
  /** Média de horas por pessoa por dia, nos dias lidos. `null` sem nenhum dado. */
  avgPerPersonDay: number | null;
  /** Pessoas com 2 dias úteis seguidos ou mais sem lançamento. */
  longGap: number;
  /** Squads cujo dado não pôde ser lido ou está velho. */
  squadsWithProblem: number;
}

/** Números do topo: do time todo, nunca ordenados por pessoa. */
export function summarize(days: string[], squads: SquadHours[]): TeamSummary {
  const lastIdx = days.length - 1;
  let lastDayHours = 0;
  let people = 0;
  let zero = 0;
  let sum = 0;
  let cells = 0;
  let gap = 0;
  for (const s of squads) {
    for (const p of s.people) {
      const last = lastIdx >= 0 ? p.hours[lastIdx] : null;
      if (last !== null && last !== undefined) {
        people += 1;
        lastDayHours += last;
        if (last === 0) zero += 1;
      }
      for (const h of p.hours) {
        if (h !== null && h !== undefined) {
          sum += h;
          cells += 1;
        }
      }
      if (p.zeroStreak >= 2) gap += 1;
    }
  }
  return {
    lastDay: lastIdx >= 0 ? days[lastIdx] : null,
    lastDayHours,
    people,
    zeroLastDay: zero,
    avgPerPersonDay: cells > 0 ? sum / cells : null,
    longGap: gap,
    squadsWithProblem: squads.filter((s) => s.status !== 'OK').length,
  };
}

/** Pessoas do último dia com 0h numa squad (para o selo do cabeçalho do cartão). */
export function zeroOnLastDay(days: string[], squad: SquadHours): number {
  const i = days.length - 1;
  if (i < 0) return 0;
  return squad.people.filter((p) => p.hours[i] === 0).length;
}

export interface StatusNote {
  tone: 'warning' | 'info';
  text: string;
  /** Mostra o botão "Tentar de novo". */
  retry: boolean;
}

/** Aviso do cartão quando o dado não está 100% em dia. `null` = nada a avisar. */
export function statusNote(status: SquadHoursStatus, message: string | null, asOfLabel: string | null): StatusNote | null {
  switch (status) {
    case 'OK':
      return null;
    case 'STALE':
      return { tone: 'warning', retry: true, text: `${message ?? 'Não consegui atualizar com o Jira.'} Mostrando o último dado${asOfLabel ? `, das ${asOfLabel}` : ''}.` };
    case 'REFRESHING':
      return { tone: 'info', retry: true, text: message ?? 'Atualizando. Tente de novo em instantes.' };
    case 'NO_TOKEN':
      return { tone: 'warning', retry: false, text: message ?? 'Ninguém da liderança desta squad tem o token do Jira cadastrado.' };
    case 'NO_JIRA':
      return { tone: 'info', retry: false, text: message ?? 'Esta squad ainda não tem projeto do Jira configurado.' };
    default:
      return { tone: 'warning', retry: true, text: message ?? 'Não foi possível ler as horas desta squad agora.' };
  }
}

/** Hora da leitura, "08:12". */
export function timeLabel(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
