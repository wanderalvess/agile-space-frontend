/**
 * A conclusão de cada painel de relatório do Jira, escrita em uma frase a partir dos números que o servidor já
 * devolve (sem IA e sem chamada nova). Regras:
 *  - a janela termina em hoje: só entra sprint encerrada na comparação de velocidade, e o ritmo da sprint ativa
 *    é medido até agora;
 *  - sem base para comparar a frase diz "Sem dado: ..." (nunca um zero que parece resultado);
 *  - a redação varia com o resultado (subiu, caiu, estável; no prazo, atrasado, adiantado).
 */

import {
  formatValue, scopeUsesIssueCount, unitLabel,
  type ControlChart, type CumulativeFlow, type ReportUnit, type ScopeReport, type SprintComparison, type SprintProgress, type SprintReport, type Velocity,
} from './jira-reports';

export type ConclusionTone = 'good' | 'warn' | 'bad' | 'neutral';

export interface Conclusion {
  text: string;
  tone: ConclusionTone;
  /** Não há base para concluir: o texto começa com "Sem dado". */
  noData?: boolean;
}

const DAY_MS = 24 * 3600 * 1000;
const NUMBER = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const INT = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });

const noData = (why: string): Conclusion => ({ text: `Sem dado: ${why}.`, tone: 'neutral', noData: true });
/** Há número, mas ele engana: não vira elogio nem alerta. Mesmo visual de "Sem dado". */
const unreliable = (why: string): Conclusion => ({ text: `Sem dado confiável: ${why}.`, tone: 'neutral', noData: true });
const say = (text: string, tone: ConclusionTone = 'neutral'): Conclusion => ({ text, tone });

const plural = (n: number, one: string, many: string) => `${INT.format(n)} ${Math.abs(n) === 1 ? one : many}`;
const pct = (ratio: number) => `${INT.format(Math.round(Math.abs(ratio) * 100))}%`;
/** Tempo em dias; abaixo de um dia, em horas ("0,02 dia" virava "0 dias"). */
export function formatDays(n: number): string {
  if (n > 0 && Math.round(n * 24) < 24) {
    const h = Math.round(n * 24);
    return h < 1 ? 'menos de 1 h' : `${h} h`;
  }
  const shown = NUMBER.format(n);
  return `${shown} ${shown === '1' ? 'dia' : 'dias'}`;
}
const days = formatDays;

/** Valor por dia na unidade do quadro ("19,6h/dia" ou "3 pontos/dia"). */
export function formatRate(perDay: number, unit: ReportUnit): string {
  return unit === 'seconds' ? `${formatValue(perDay, unit)}/dia` : `${NUMBER.format(perDay)} ${unitLabel(unit)}/dia`;
}

// ── Burndown e burnup ──────────────────────────────────────────────────────────────

/** Tempo útil (em ms) entre dois instantes, descontando fins de semana e feriados que o servidor marca como não úteis. */
export function workingMs(from: number, to: number, nonWorking: { start: number; end: number }[]): number {
  if (to <= from) return 0;
  let total = to - from;
  for (const w of nonWorking) {
    const overlap = Math.min(to, w.end) - Math.max(from, w.start);
    if (overlap > 0) total -= overlap;
  }
  return Math.max(total, 0);
}

function sprintClosed(d: SprintProgress): boolean {
  return d.completeTime != null || d.now > d.endTime;
}

export interface BurndownPace {
  /** Quanto precisa ser concluído por dia útil, de hoje ao fim da sprint. null: a sprint já acabou ou não resta tempo. */
  required: number | null;
  /** Quanto o time concluiu por dia útil desde o início. null: ainda não dá para medir. */
  current: number | null;
  /** Dias úteis até o fim no ritmo atual: null quando o ritmo é zero ou desconhecido. */
  projectedDays: number | null;
  /** Dias úteis que restam na sprint. */
  daysLeft: number;
}

/** Ritmo para fechar e ritmo de hoje, para os cartões do Burndown. null quando não há base (sprint futura ou já fechada). */
export function burndownPace(d: SprintProgress): BurndownPace | null {
  const pts = d.points;
  if (pts.length === 0 || sprintClosed(d) || d.now < d.startTime) return null;
  const last = pts[pts.length - 1];
  const first = pts[0];
  const elapsedDays = workingMs(d.startTime, d.now, d.nonWorking) / DAY_MS;
  const daysLeft = workingMs(d.now, d.endTime, d.nonWorking) / DAY_MS;
  const doneSoFar = last.completed - first.completed;
  const current = elapsedDays >= 0.5 ? Math.max(doneSoFar, 0) / elapsedDays : null;
  const required = daysLeft > 0.01 ? Math.max(last.remaining, 0) / daysLeft : null;
  const projectedDays = current != null && current > 0 ? Math.max(last.remaining, 0) / current : null;
  return { required, current, projectedDays, daysLeft };
}

export function burndownConclusion(d: SprintProgress): Conclusion {
  const pts = d.points;
  if (pts.length === 0 || pts.every((p) => p.scope === 0)) return noData('a sprint não tem estimativa nem horas lançadas no Jira');
  const first = pts[0];
  const last = pts[pts.length - 1];
  const left = formatValue(last.remaining, d.unit);

  if (d.now < d.startTime) return noData('a sprint ainda não começou');
  if (sprintClosed(d)) {
    return last.remaining <= 0
      ? say('A sprint fechou sem trabalho restante.', 'good')
      : say(`A sprint fechou com ${left} sem concluir, de ${formatValue(first.remaining, d.unit)} no início.`, 'warn');
  }
  if (last.remaining <= 0) return say('Todo o trabalho da sprint foi concluído antes do fim.', 'good');

  const pace = burndownPace(d);
  if (!pace || pace.current == null) return noData(`a sprint começou há menos de meio dia útil, ainda não há ritmo para projetar (restam ${left})`);
  if (pace.daysLeft <= 0.01) return say(`Restam ${left} e a sprint termina hoje.`, 'bad');
  if (pace.projectedDays == null) return say(`Restam ${left} e nada foi concluído até agora: para fechar é preciso ${formatRate(pace.required ?? 0, d.unit)}.`, 'bad');

  const late = pace.projectedDays - pace.daysLeft;
  if (late > 0.5) {
    return say(`Restam ${left} e o ritmo atual fecha ${days(Math.round(late))} depois do fim.`, late > 2 ? 'bad' : 'warn');
  }
  if (late < -1) return say(`Restam ${left} e o ritmo atual fecha ${days(Math.round(-late))} antes do fim.`, 'good');
  return say(`Restam ${left} e o ritmo atual fecha dentro do prazo.`, 'good');
}

export function burnupConclusion(d: SprintProgress): Conclusion {
  const pts = d.points;
  if (pts.length === 0 || pts.every((p) => p.scope === 0)) return noData('a sprint não tem estimativa nem horas lançadas no Jira');
  const first = pts[0];
  const last = pts[pts.length - 1];
  const growth = last.scope - first.scope;
  const ratio = last.scope > 0 ? last.completed / last.scope : 0;
  const what = d.timeTracking ? 'Horas lançadas' : 'Concluído';
  const base = `${what}: ${formatValue(last.completed, d.unit)} de ${formatValue(last.scope, d.unit)} (${pct(ratio)})`;
  const grewALot = first.scope > 0 && growth / first.scope > 0.1;
  if (growth > 0 && grewALot) return say(`${base}, e o escopo cresceu ${formatValue(growth, d.unit)} desde o início.`, 'warn');
  if (growth > 0) return say(`${base}; o escopo cresceu ${formatValue(growth, d.unit)} desde o início.`, 'neutral');
  if (growth < 0) return say(`${base}; o escopo encolheu ${formatValue(-growth, d.unit)} desde o início.`, 'neutral');
  return say(`${base}, com o escopo estável desde o início.`, ratio >= 1 ? 'good' : 'neutral');
}

// ── Velocidade ─────────────────────────────────────────────────────────────────────

/** Sprints já encerradas, da mais antiga à mais recente. A sprint ativa fica de fora: ela ainda não terminou. */
function closedSprints(v: Velocity) {
  return v.sprints.filter((s) => s.state.toUpperCase() === 'CLOSED').sort((a, b) => a.id - b.id);
}

/** Say/Do: o quanto do que o time comprometeu foi concluído nas sprints encerradas (0 a 1). null: nada comprometido. */
export function sayDoRate(v: Velocity): number | null {
  const closed = closedSprints(v).filter((s) => s.estimated > 0);
  if (closed.length === 0) return null;
  const estimated = closed.reduce((sum, s) => sum + s.estimated, 0);
  const completed = closed.reduce((sum, s) => sum + s.completed, 0);
  return estimated > 0 ? completed / estimated : null;
}

export function velocityConclusion(v: Velocity): Conclusion {
  const closed = closedSprints(v);
  if (closed.length < 2) return noData('é preciso ao menos duas sprints encerradas para comparar');
  const last = closed[closed.length - 1];
  const before = closed.slice(Math.max(0, closed.length - 4), closed.length - 1);
  const avg = before.reduce((sum, s) => sum + s.completed, 0) / before.length;
  if (avg <= 0) return noData('as sprints anteriores não concluíram nada para servir de base');
  const against = before.length === 1 ? 'a sprint anterior' : `as ${before.length} sprints anteriores`;
  const delta = (last.completed - avg) / avg;
  if (Math.abs(delta) < 0.05) return say(`Velocidade estável: ${formatValue(last.completed, v.unit)}, em linha com ${against}.`, 'neutral');
  if (delta < 0) return say(`Velocidade caiu ${pct(delta)} contra ${against}.`, delta < -0.2 ? 'bad' : 'warn');
  return say(`Velocidade subiu ${pct(delta)} contra ${against}.`, 'good');
}

/** Frase do Say/Do para a linha de apoio da Velocidade. null quando não há base. */
export function sayDoText(v: Velocity): string | null {
  const rate = sayDoRate(v);
  return rate == null ? null : `O time conclui em média ${pct(rate)} do que compromete.`;
}

// ── Fluxo cumulativo ───────────────────────────────────────────────────────────────

export function flowConclusion(d: CumulativeFlow): Conclusion {
  if (d.days.length < 2) return noData('o quadro tem menos de dois dias de movimentação na janela');
  if (d.columns.length < 3) return noData('o quadro precisa de ao menos três colunas para achar onde o trabalho acumula');
  const first = d.days[0].counts;
  const last = d.days[d.days.length - 1].counts;
  // As colunas das pontas (entrada e concluído) crescem por natureza; o gargalo é uma coluna do meio.
  let worst = -1;
  let worstGrowth = 0;
  for (let i = 1; i < d.columns.length - 1; i++) {
    const growth = (last[i] ?? 0) - (first[i] ?? 0);
    if (growth > worstGrowth) {
      worstGrowth = growth;
      worst = i;
    }
  }
  const window = `${d.windowDays} dias`;
  if (worst < 0 || worstGrowth < 2) {
    return say(`Nenhuma coluna do meio acumulou itens em ${window}: o fluxo está sem gargalo evidente.`, 'good');
  }
  const name = d.columns[worst];
  return say(
    `A coluna "${name}" acumulou ${plural(worstGrowth, 'item', 'itens')} em ${window} (de ${first[worst] ?? 0} para ${last[worst] ?? 0}): é onde o trabalho mais trava.`,
    worstGrowth >= 5 ? 'bad' : 'warn'
  );
}

// ── Tempo de ciclo ─────────────────────────────────────────────────────────────────

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1);
  return sorted[Math.max(idx, 0)];
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  if (s.length === 0) return 0;
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function controlConclusion(d: ControlChart): Conclusion {
  const n = d.points.length;
  if (n < 3) return noData(`${n === 0 ? 'nenhum item foi concluído' : `só ${plural(n, 'item foi concluído', 'itens foram concluídos')}`} nos últimos ${d.windowDays} dias, pouco para medir o tempo de ciclo`);
  const sorted = d.points.map((p) => p.cycleDays).sort((a, b) => a - b);
  const mid = d.medianDays > 0 ? d.medianDays : median(sorted);
  const p85 = percentile(sorted, 0.85);
  const head = `Metade dos itens leva até ${days(mid)} e 85% fecham em até ${days(p85)}`;
  if (n >= 6) {
    const byDate = [...d.points].sort((a, b) => a.doneAt - b.doneAt);
    const half = Math.floor(byDate.length / 2);
    const before = median(byDate.slice(0, half).map((p) => p.cycleDays));
    const after = median(byDate.slice(half).map((p) => p.cycleDays));
    // Com a mediana abaixo de meio dia, qualquer variação vira centenas de por cento: não compara.
    if (before >= 0.5) {
      const delta = (after - before) / before;
      if (delta > 0.2) return say(`${head}; o tempo recente subiu ${pct(delta)} contra o início da janela.`, 'warn');
      if (delta < -0.2) return say(`${head}; o tempo recente caiu ${pct(delta)} contra o início da janela.`, 'good');
    }
  }
  return say(`${head}.`, 'neutral');
}

// ── Relatório de sprint ────────────────────────────────────────────────────────────

export function sprintReportConclusion(d: SprintReport): Conclusion {
  const done = d.groups.completed?.count ?? 0;
  const open = d.groups.notCompleted?.count ?? 0;
  const planned = done + open;
  if (planned === 0) return noData('a sprint não tem itens concluídos nem pendentes');
  const removed = d.groups.removed?.count ?? 0;
  const parts = [`Concluídos ${INT.format(done)} de ${plural(planned, 'item', 'itens')} (${pct(done / planned)})`];
  if (d.addedDuringSprint > 0) parts.push(`${INT.format(d.addedDuringSprint)} entraram depois do início`);
  if (removed > 0) parts.push(`${INT.format(removed)} saíram da sprint`);
  const ratio = done / planned;
  return say(`${parts.join('; ')}.`, ratio >= 0.9 ? 'good' : ratio >= 0.6 ? 'neutral' : 'warn');
}

// ── Épico e versão ─────────────────────────────────────────────────────────────────

type ScopeWithRelease = ScopeReport & { releaseDate?: number };

function scopeNumbers(d: ScopeReport) {
  const byCount = scopeUsesIssueCount(d);
  return byCount
    ? { total: d.totals.issues, done: d.totals.issuesDone, remaining: Math.max(d.totals.issues - d.totals.issuesDone, 0), byCount }
    : { total: d.totals.scope, done: d.totals.completed, remaining: Math.max(d.totals.remaining, 0), byCount };
}

const scopeValue = (n: number, d: ScopeReport, byCount: boolean) => (byCount ? plural(n, 'item', 'itens') : formatValue(n, d.unit));

export function scopeReportConclusion(d: ScopeWithRelease, what: 'épico' | 'versão'): Conclusion {
  if (d.totals.issues === 0) return noData(`o ${what} ainda não tem itens`);
  const { total, done, byCount } = scopeNumbers(d);
  if (total <= 0) return noData(`os itens do ${what} não têm estimativa nem horas`);
  const ratio = done / total;
  let text = `${pct(ratio)} do ${what} concluído (${scopeValue(done, d, byCount)} de ${scopeValue(total, d, byCount)})`;
  let tone: ConclusionTone = ratio >= 1 ? 'good' : 'neutral';
  if (what === 'versão' && d.releaseDate) {
    const left = Math.ceil((d.releaseDate - d.now) / DAY_MS);
    if (ratio < 1 && left < 0) {
      text += `; a data de lançamento passou há ${days(-left)}`;
      tone = 'bad';
    } else if (ratio < 1) {
      text += `; faltam ${days(left)} para a data de lançamento`;
    }
  }
  return say(`${text}.`, tone);
}

export function scopeBurndownConclusion(d: ScopeReport, what: 'épico' | 'versão'): Conclusion {
  if (d.totals.issues === 0) return noData(`o ${what} ainda não tem itens`);
  const { remaining, byCount } = scopeNumbers(d);
  if (remaining <= 0) return say(`Nada resta no ${what}: todo o escopo foi concluído.`, 'good');
  const recent = d.sprints.filter((s) => s.state.toUpperCase() === 'CLOSED').slice(-3);
  const doneOf = (s: ScopeReport['sprints'][number]) => (byCount ? s.issuesDone : s.completed);
  const avg = recent.length ? recent.reduce((sum, s) => sum + doneOf(s), 0) / recent.length : 0;
  if (recent.length === 0) return noData('nenhuma sprint encerrada trabalhou neste escopo para medir o ritmo');
  if (avg <= 0) return noData(`as últimas sprints não concluíram nada no ${what}, sem ritmo para projetar`);
  const sprints = Math.ceil(remaining / avg);
  const basis = recent.length === 1 ? 'da última sprint' : `das últimas ${recent.length} sprints`;
  return say(
    `Restam ${scopeValue(remaining, d, byCount)} e, no ritmo ${basis}, faltam cerca de ${plural(sprints, 'sprint', 'sprints')}.`,
    sprints > 6 ? 'warn' : 'neutral'
  );
}

/** Itens da sprint que contam para o feito/combinado (combinados no início mais os que entraram). */
const comparedItems = (s: SprintComparison['sprints'][number]) => s.itemsCommitted + s.itemsAdded;

/** O % concluído em horas só vale quando as horas representam a sprint: passa de 100% ou muitos itens sem estimativa, não. */
export function comparisonUnreliable(s: SprintComparison['sprints'][number]): boolean {
  const total = comparedItems(s);
  return (s.completionPct !== null && s.completionPct > 100) || (total > 0 && s.itemsUnestimated * 2 > total);
}

/** Aviso da linha da comparação quando as horas e os itens contam histórias diferentes. Nulo quando está tudo certo. */
export function comparisonRowWarning(s: SprintComparison['sprints'][number]): string | null {
  if (s.itemsUnestimated > 0) {
    return `${plural(s.itemsUnestimated, 'item sem estimativa', 'itens sem estimativa')}: horas subestimam a sprint`;
  }
  const total = comparedItems(s);
  if (s.completionPct !== null && total > 0) {
    const itemsPct = Math.round((s.itemsDone / total) * 100);
    if (Math.abs(itemsPct - s.completionPct) > 30) return `as horas dizem ${Math.round(s.completionPct)}% e os itens dizem ${itemsPct}%: confira as estimativas`;
  }
  return null;
}

/** Comparação de sprints: a última contra a média das anteriores, em % do combinado que foi concluído. */
export function comparisonConclusion(d: SprintComparison): Conclusion {
  const withPct = d.sprints.filter((s) => s.completionPct !== null);
  if (withPct.length < 2) return noData('é preciso ao menos duas sprints encerradas com estimativa para comparar');
  const lastRow = withPct[withPct.length - 1];
  if (comparisonUnreliable(lastRow)) {
    const total = comparedItems(lastRow);
    const why =
      lastRow.completionPct !== null && lastRow.completionPct > 100
        ? `${lastRow.name} aparece com ${Math.round(lastRow.completionPct)}% concluído, o que passa do combinado`
        : `${lastRow.name} tem ${lastRow.itemsUnestimated} de ${total} itens sem estimativa`;
    return unreliable(`${why}, e as horas não representam a sprint. Estime os itens para comparar`);
  }
  // Sprints anteriores com horas enganosas não servem de base.
  const reliable = withPct.filter((s) => !comparisonUnreliable(s));
  if (reliable.length < 2) return unreliable('as sprints anteriores têm itens sem estimativa ou % acima de 100, então não servem de base para comparar');
  const last = reliable[reliable.length - 1];
  const before = reliable.slice(0, -1);
  const avg = before.reduce((t, s) => t + (s.completionPct as number), 0) / before.length;
  const diff = Math.round((last.completionPct as number) - avg);
  const lastText = `${last.name} concluiu ${Math.round(last.completionPct as number)}% do que combinou`;
  if (Math.abs(diff) < 5) return say(`${lastText}, na média das ${before.length} anteriores (${Math.round(avg)}%).`, 'good');
  if (diff > 0) return say(`${lastText}, ${diff} pontos acima da média das ${before.length} anteriores (${Math.round(avg)}%).`, 'good');
  return say(`${lastText}, ${Math.abs(diff)} pontos abaixo da média das ${before.length} anteriores (${Math.round(avg)}%).`, Math.abs(diff) > 15 ? 'bad' : 'warn');
}
