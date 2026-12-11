import type { Habit, PersonHours, RiskItem, SprintWork, SquadHours, SquadHoursStatus, TypeHours } from './api';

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

/** "Subtarefa 3h · Bug 2h · mais 1 tipo". Já vem do servidor do maior para o menor. */
export function typeMixText(byType: TypeHours[], max = 3): string {
  if (byType.length === 0) return 'Sem lançamento no período';
  const shown = byType.slice(0, max).map((t) => `${t.type} ${formatHours(t.hours)}`);
  const rest = byType.length - shown.length;
  return rest > 0 ? `${shown.join(' · ')} · mais ${rest} ${rest === 1 ? 'tipo' : 'tipos'}` : shown.join(' · ');
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Entregues: quanto estimou e quanto lançou, em palavras. Não vira nota nem meta: estimativa errada também é
 * problema de quem estimou (muitas vezes a equipe toda).
 */
export function deliveredText(w: SprintWork): string | null {
  if (w.doneIssues === 0) return null;
  const compared = w.doneIssues - w.doneWithoutEstimate;
  const parts: string[] = [];
  if (compared > 0) {
    parts.push(`${plural(w.doneIssues, 'tarefa entregue', 'tarefas entregues')}: estimadas em ${formatHours(w.doneEstimateHours)}, ${formatHours(w.doneLoggedHours)} lançadas`);
    if (w.doneOverEstimate > 0) parts.push(`${plural(w.doneOverEstimate, 'passou', 'passaram')} do estimado`);
  } else {
    parts.push(`${plural(w.doneIssues, 'tarefa entregue', 'tarefas entregues')}, nenhuma com estimativa`);
  }
  if (compared > 0 && w.doneWithoutEstimate > 0) parts.push(`${plural(w.doneWithoutEstimate, 'sem estimativa', 'sem estimativa')}`);
  return parts.join('; ');
}

export function openText(w: SprintWork): string | null {
  if (w.openIssues === 0) return null;
  const base = `${plural(w.openIssues, 'tarefa em aberto', 'tarefas em aberto')}`;
  const rest = w.openRemainingHours > 0 ? `, ${formatHours(w.openRemainingHours)} restantes` : '';
  const none = w.openWithoutEstimate > 0 ? ` (${plural(w.openWithoutEstimate, 'sem estimativa', 'sem estimativa')})` : '';
  return `${base}${rest}${none}`;
}

/** "ENT-12 Cadastro de clientes: 16h restantes, 100% com Ana". */
export function riskText(r: RiskItem): string {
  const title = r.parentTitle ? ` ${r.parentTitle}` : '';
  const left = r.remainingHours > 0 ? `${formatHours(r.remainingHours)} restantes` : `${plural(r.openIssues, 'tarefa aberta', 'tarefas abertas')}`;
  return `${r.parentKey}${title}: ${left}, ${r.ownerSharePercent}% com ${r.ownerName || r.ownerAccountId}`;
}

/**
 * Resumo para a conversa 1:1, em texto para colar. Só fatos do período e perguntas abertas; sem veredito. As horas
 * mostram o hábito de lançar, não a produtividade, e o texto diz isso.
 */
export function oneOnOneSummary(opts: {
  person: PersonHours;
  days: string[];
  squadName: string;
  sprintName: string | null;
  risks: RiskItem[];
}): string {
  const { person: p, days, squadName, sprintName, risks } = opts;
  const lines: string[] = [];
  const period = days.length ? `${dayLabel(days[0])} a ${dayLabel(days[days.length - 1])}` : '';
  lines.push(`Resumo para 1:1 — ${p.name} (${squadName})`);
  lines.push(`Período: ${plural(days.length, 'dia útil', 'dias úteis')}${period ? `, de ${period}` : ''}`);
  lines.push('');

  const read = p.hours.filter((h): h is number => h !== null);
  if (read.length === 0) {
    lines.push('Horas lançadas: não consegui ler do Jira neste período.');
  } else {
    const withHours = read.filter((h) => h > 0).length;
    const cap = p.capacityHoursPerDay ? ` (capacidade cadastrada: ${formatHours(p.capacityHoursPerDay)}/dia)` : '';
    lines.push(`Horas lançadas: ${formatHours(p.total)} em ${withHours} de ${read.length} dias${cap}`);
    lines.push(`Hábito de lançamento: ${habitText(p)}`);
  }
  if (p.byType.length > 0) lines.push(`Onde foram as horas: ${typeMixText(p.byType, 5)}`);

  if (p.sprint) {
    const bits = [deliveredText(p.sprint), openText(p.sprint)].filter(Boolean) as string[];
    if (bits.length > 0) lines.push(`Sprint${sprintName ? ` (${sprintName})` : ''}: ${bits.join('. ')}`);
  }
  const mine = risks.filter((r) => p.soleOwnerOf.includes(r.parentKey));
  if (mine.length > 0) {
    lines.push('Entregas que dependem só desta pessoa:');
    for (const r of mine) lines.push(`- ${riskText(r)}`);
  }

  const questions: string[] = [];
  if (p.zeroStreak >= 2) questions.push('Houve ausência, folga ou outro motivo para os dias sem lançamento? Algo atrapalhou o lançamento?');
  if (p.habit === 'BATCH') questions.push('Lançar em lote funciona bem, ou falta um lembrete/rotina que ajude?');
  if (p.sprint && p.sprint.doneOverEstimate > 0) questions.push('Nas tarefas que passaram do estimado: o que mudou desde a estimativa?');
  if (p.sprint && (p.sprint.openWithoutEstimate > 0 || p.sprint.doneWithoutEstimate > 0)) questions.push('Há tarefas sem estimativa: falta alguma informação para estimar?');
  if (mine.length > 0) questions.push('Quem poderia apoiar as entregas que estão só com esta pessoa?');
  if (questions.length > 0) {
    lines.push('');
    lines.push('Para conversar:');
    for (const q of questions) lines.push(`- ${q}`);
  }

  lines.push('');
  lines.push('Obs.: horas lançadas mostram o hábito de lançar no Jira, não produtividade. Ausências e feriados não estão descontados.');
  return lines.join('\n');
}
