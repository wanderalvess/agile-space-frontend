/**
 * As leituras de "Meu trabalho" além da lista: horas por dia, tempo por stack, agrupamentos, resumos prontos e a planilha
 * exportada. Tudo sai do que o servidor devolveu; nada aqui consulta o Jira.
 */

import { hoursText, isoDay, shortDate, type WorkItem } from './meu-trabalho';

export interface WorkCalendar {
  /** Dia útil em que não se esperam horas → motivo ("Natal", "Férias"). */
  folgas: Record<string, string>;
  horasPorDia: number;
  sprint: { nome: string | null; de: string; ate: string } | null;
}

export const PLAIN_CALENDAR: WorkCalendar = { folgas: {}, horasPorDia: 8, sprint: null };

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const LONG_WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export function dateOf(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, n: number): string {
  const d = dateOf(iso);
  return isoDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
}

const isWeekend = (iso: string) => [0, 6].includes(dateOf(iso).getDay());

/** "qua, 16/12" */
export function dayLabel(iso: string): string {
  return `${WEEKDAYS[dateOf(iso).getDay()]}, ${shortDate(iso)}`;
}

/** "Quarta, 16/12" */
export function longDayLabel(iso: string): string {
  return `${LONG_WEEKDAYS[dateOf(iso).getDay()]}, ${shortDate(iso)}`;
}

export function mondayOf(iso: string): string {
  return addDays(iso, -((dateOf(iso).getDay() + 6) % 7));
}

/** Horas do item num conjunto de dias; servidor antigo não manda os dias e aí só o total vale. */
export function hoursIn(item: WorkItem, days: ReadonlySet<string>): number {
  let sum = 0;
  for (const [day, h] of Object.entries(item.dias ?? {})) if (days.has(day)) sum += h;
  return sum;
}

export function hasDays(items: WorkItem[]): boolean {
  return items.some((i) => i.dias && Object.keys(i.dias).length > 0);
}

// ---------------------------------------------------------------- horas por dia

export interface DayBar {
  id: string;
  label: string;
  /** Texto completo para leitor de tela e dica. */
  title: string;
  days: string[];
  hours: number;
  /** Dia útil que já passou, sem hora nenhuma e sem folga. */
  empty: boolean;
  /** Motivo da folga, quando o dia é feriado ou ausência. */
  off: string | null;
}

/** Acima disso o gráfico junta por semana: barras finas demais não dizem nada. */
export const MAX_DAY_BARS = 31;

/** Uma barra por dia útil do período (fim de semana só quando teve hora), ou por semana quando é longo. */
export function dayBars(items: WorkItem[], de: string, ate: string, cal: WorkCalendar, today: string): DayBar[] {
  const hours: Record<string, number> = {};
  for (const i of items) for (const [d, h] of Object.entries(i.dias ?? {})) hours[d] = (hours[d] ?? 0) + h;
  const days: string[] = [];
  for (let d = de; d <= ate; d = addDays(d, 1)) if (!isWeekend(d) || hours[d]) days.push(d);

  if (days.length > MAX_DAY_BARS) {
    const weeks = new Map<string, string[]>();
    for (const d of days) weeks.set(mondayOf(d), [...(weeks.get(mondayOf(d)) ?? []), d]);
    return [...weeks].map(([monday, list]) => {
      const sum = list.reduce((a, d) => a + (hours[d] ?? 0), 0);
      return { id: monday, label: shortDate(list[0]), title: `Semana de ${shortDate(list[0])} a ${shortDate(list[list.length - 1])}: ${hoursText(sum)}`, days: list, hours: sum, empty: false, off: null };
    });
  }
  return days.map((d) => {
    const h = hours[d] ?? 0;
    const off = h ? null : cal.folgas[d] ?? null;
    const empty = !h && !off && !isWeekend(d) && d < today;
    return { id: d, label: d === today ? 'Hoje' : shortDate(d), title: `${dayLabel(d)}: ${off ?? (empty ? 'sem horas' : hoursText(h))}`, days: [d], hours: h, empty, off };
  });
}

// ---------------------------------------------------------------- onde foi o tempo

export const NO_STACK = 'Sem stack';

/** Horas por stack, da maior para a menor; "Sem stack" fica por último. */
export function stackTotals(items: WorkItem[]): { name: string; hours: number; count: number }[] {
  const by = new Map<string, { hours: number; count: number }>();
  for (const i of items) {
    const cur = by.get(i.stack || NO_STACK) ?? { hours: 0, count: 0 };
    by.set(i.stack || NO_STACK, { hours: cur.hours + i.horas, count: cur.count + 1 });
  }
  return [...by].map(([name, v]) => ({ name, ...v }))
    .sort((a, b) => Number(a.name === NO_STACK) - Number(b.name === NO_STACK) || b.hours - a.hours);
}

// ---------------------------------------------------------------- agrupamentos da tabela

export type WorkView = 'lista' | 'dia' | 'principal';

export interface WorkGroup {
  id: string;
  name: string;
  hours: number;
  items: WorkItem[];
}

const sum = (items: WorkItem[]) => items.reduce((a, i) => a + i.horas, 0);

/** Agrupa pela issue principal; quem não é subtarefa é a própria principal, e o MEU-n vai para "Fora do Jira". */
export function groupByParent(items: WorkItem[]): WorkGroup[] {
  const by = new Map<string, WorkGroup>();
  for (const i of items) {
    const id = i.manual ? '__manual' : i.principal || i.chave;
    const titulo = i.principal ? i.principalTitulo : i.titulo;
    const g = by.get(id) ?? { id, name: i.manual ? 'Fora do Jira' : titulo ? `${id} · ${titulo}` : id, hours: 0, items: [] };
    g.items.push(i);
    by.set(id, g);
  }
  return [...by.values()].map((g) => ({ ...g, hours: sum(g.items) })).sort((a, b) => b.hours - a.hours);
}

/** Um grupo por dia com hora, do mais novo para o mais antigo; cada linha mostra só as horas daquele dia. */
export function groupByDay(items: WorkItem[], only?: ReadonlySet<string>): WorkGroup[] {
  const by = new Map<string, WorkItem[]>();
  for (const i of items) {
    for (const [d, h] of Object.entries(i.dias ?? {})) {
      if (h <= 0 || (only && !only.has(d))) continue;
      by.set(d, [...(by.get(d) ?? []), { ...i, horas: h, horasTotais: i.horasTotais ?? i.horas }]);
    }
  }
  return [...by].sort((a, b) => b[0].localeCompare(a[0])).map(([d, list]) => ({ id: d, name: longDayLabel(d), hours: sum(list), items: list }));
}

/** Só os itens com hora nos dias escolhidos, com as horas desses dias (o total de verdade segue em `horasTotais`). */
export function onlyDays(items: WorkItem[], days: ReadonlySet<string>): WorkItem[] {
  return items.map((i) => ({ ...i, horas: hoursIn(i, days), horasTotais: i.horasTotais ?? i.horas })).filter((i) => i.horas > 0);
}

// ---------------------------------------------------------------- resumos prontos

export type SummaryKind = 'daily' | 'lideranca' | 'fechamento';

export const SUMMARY_LABELS: Record<SummaryKind, string> = {
  daily: 'Daily',
  lideranca: '1:1 com a liderança',
  fechamento: 'Fechamento por stack',
};

const nameOf = (i: WorkItem) => (i.manual ? i.titulo : `${i.chave} ${i.principal && i.principalTitulo ? `${i.titulo} (${i.principalTitulo})` : i.titulo}`);

const lines = (items: WorkItem[]) => items.map((i) => `${nameOf(i)} (${hoursText(i.horas)})`).join('; ');

/** O último dia com hora antes de hoje, até uma semana atrás. */
export function lastWorkedDay(items: WorkItem[], today: string): string | null {
  const days = new Set(items.flatMap((i) => Object.keys(i.dias ?? {})));
  for (let n = 1; n <= 7; n++) if (days.has(addDays(today, -n))) return addDays(today, -n);
  return null;
}

/** "Ontem / Hoje / Atenção", pronto para colar na daily. `alerts` são as frases do que precisa de atenção. */
export function dailyText(items: WorkItem[], today: string, alerts: string[] = []): string {
  const last = lastWorkedDay(items, today);
  const before = last ? onlyDays(items, new Set([last])) : [];
  const now = onlyDays(items, new Set([today]));
  const out = [
    last ? `${last === addDays(today, -1) ? 'Ontem' : longDayLabel(last)}: ${lines(before)}.` : 'Ontem: sem horas lançadas nos últimos dias.',
    now.length ? `Hoje: ${lines(now)}, até agora.` : 'Hoje: ',
  ];
  if (alerts.length) out.push(`Atenção: ${alerts.join('; ')}.`);
  return out.join('\n');
}

export function leadershipText(items: WorkItem[], de: string, ate: string): string {
  if (items.length === 0) return `De ${shortDate(de)} a ${shortDate(ate)}: nenhuma hora lançada.`;
  const jira = items.filter((i) => !i.manual);
  const manual = items.filter((i) => i.manual);
  const out = [`De ${shortDate(de)} a ${shortDate(ate)}: ${hoursText(sum(items))} em ${items.length} ${items.length === 1 ? 'tarefa' : 'tarefas'}.`];
  const front = groupByParent(jira)[0];
  if (front) out.push(`Maior frente: ${front.name}, com ${hoursText(front.hours)}.`);
  // Uma linha por observação: a da principal aparece igual em todas as subtarefas.
  const seen = new Set<string>();
  const notes = [...items].sort((a, b) => b.horas - a.horas).filter((i) => i.observacao && !seen.has(i.observacao) && seen.add(i.observacao)).slice(0, 5);
  if (notes.length) out.push('Destaques:', ...notes.map((i) => `- ${i.herdadaDe ?? i.chave}: ${i.observacao}`));
  if (manual.length) out.push(`Fora do Jira: ${lines(manual)}.`);
  return out.join('\n');
}

export function closingText(items: WorkItem[], de: string, ate: string): string {
  if (items.length === 0) return `De ${shortDate(de)} a ${shortDate(ate)}: nenhuma hora lançada.`;
  const stacks = stackTotals(items);
  const known = stacks.filter((s) => s.name !== NO_STACK);
  const none = stacks.find((s) => s.name === NO_STACK);
  const out = [`De ${shortDate(de)} a ${shortDate(ate)}: ${hoursText(sum(items))}.`];
  if (known.length) out.push(`Por stack: ${known.map((s) => `${s.name} ${hoursText(s.hours)}`).join(', ')}.`);
  if (none) out.push(`Ainda sem stack: ${hoursText(none.hours)} em ${none.count} ${none.count === 1 ? 'tarefa' : 'tarefas'}.`);
  return out.join('\n');
}

// ---------------------------------------------------------------- planilha

/** Texto que começa com =, +, - ou @ viraria fórmula ao abrir no Excel. */
function cell(v: string): string {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV que o Excel em português abre direto: separado por ponto e vírgula, com BOM e vírgula decimal. */
export function workCsv(items: WorkItem[]): string {
  const head = ['Issue', 'Nome', 'Tipo', 'Issue principal', 'Nome da principal', 'Último dia', 'Horas', 'Stack', 'Observação'];
  const rows = items.map((i) => [
    i.chave, i.titulo, i.tipo, i.principal ?? '', i.principalTitulo ?? '', i.ultimoDia.split('-').reverse().join('/'),
    String(Math.round(i.horas * 100) / 100).replace('.', ','), i.stack, i.observacao,
  ].map(cell).join(';'));
  return `\uFEFF${[head.join(';'), ...rows].join('\r\n')}\r\n`;
}
