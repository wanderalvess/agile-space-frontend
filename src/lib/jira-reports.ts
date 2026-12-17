/**
 * Relatórios ágeis do Jira na tela da squad: catálogo dos painéis, tipos do que o servidor devolve e formatação.
 * Os dados vêm de `/api/squads/{id}/jira-reports/*` (o servidor já reduz o histórico do Jira às séries do gráfico).
 */

export type ReportUnit = 'seconds' | 'number';

export type ReportPanelId =
  | 'burndown'
  | 'burnup'
  | 'sprint-report'
  | 'velocity'
  | 'sprint-comparison'
  | 'cumulative-flow'
  | 'control-chart'
  | 'epic-report'
  | 'epic-burndown'
  | 'version-report'
  | 'release-burndown';

/** De que escolha o painel depende: a sprint, um épico, uma versão ou só o quadro. */
export type ReportScope = 'sprint' | 'board' | 'epic' | 'version';

export interface ReportPanelDef {
  id: ReportPanelId;
  title: string;
  description: string;
  scope: ReportScope;
  /** Ocupa a largura toda na grade (gráficos com muitas séries ou tabela). */
  wide?: boolean;
}

export const REPORT_PANELS: readonly ReportPanelDef[] = [
  { id: 'burndown', title: 'Burndown', description: 'Trabalho restante na sprint contra a linha ideal.', scope: 'sprint' },
  { id: 'burnup', title: 'Burnup', description: 'Escopo total da sprint e quanto já foi feito.', scope: 'sprint' },
  { id: 'velocity', title: 'Velocidade', description: 'Comprometido e concluído nas últimas sprints.', scope: 'board' },
  { id: 'sprint-report', title: 'Relatório de sprint', description: 'O que foi concluído, o que ficou e o que saiu da sprint.', scope: 'sprint', wide: true },
  { id: 'cumulative-flow', title: 'Fluxo cumulativo', description: 'Itens em cada coluna do quadro ao longo do tempo.', scope: 'board', wide: true },
  { id: 'sprint-comparison', title: 'Comparação de sprints', description: 'As últimas sprints lado a lado: o que foi combinado, o que entrou, o que terminou e o que ficou.', scope: 'board', wide: true },
  { id: 'control-chart', title: 'Gráfico de controle', description: 'Tempo de ciclo de cada item concluído.', scope: 'board' },
  { id: 'epic-report', title: 'Relatório de épico', description: 'Escopo e concluído do épico ao longo do tempo.', scope: 'epic' },
  { id: 'epic-burndown', title: 'Burndown de épico', description: 'Quanto do épico cada sprint concluiu e quanto resta.', scope: 'epic' },
  { id: 'version-report', title: 'Relatório de versão', description: 'Escopo e concluído da versão ao longo do tempo.', scope: 'version' },
  { id: 'release-burndown', title: 'Release burndown', description: 'Quanto da versão cada sprint concluiu e quanto resta.', scope: 'version' },
];

/**
 * Ordem e largura dos painéis de um grupo na grade de duas colunas, sem buraco: os de meia largura vêm primeiro, de dois
 * em dois; se sobra um, ele ocupa a linha toda; os de largura total fecham o grupo.
 */
export function arrangePanels(defs: readonly ReportPanelDef[]): Array<{ def: ReportPanelDef; full: boolean }> {
  const half = defs.filter((d) => !d.wide);
  const wide = defs.filter((d) => d.wide);
  const odd = half.length % 2 === 1;
  return [
    ...half.map((def, i) => ({ def, full: odd && i === half.length - 1 })),
    ...wide.map((def) => ({ def, full: true })),
  ];
}

const PANEL_IDS = new Set<string>(REPORT_PANELS.map((p) => p.id));

/** Painéis do Resumo para quem ainda não escolheu. */
export const DEFAULT_SUMMARY_PANELS: readonly ReportPanelId[] = ['burndown', 'velocity'];

export const SUMMARY_PANELS_PREF_KEY = 'squad-resumo-paineis';

/** Escolha guardada no servidor -> lista válida, sem repetição e na ordem do catálogo. Sem escolha: o padrão. */
export function resolveSummaryPanels(stored: unknown): ReportPanelId[] {
  if (!Array.isArray(stored)) return [...DEFAULT_SUMMARY_PANELS];
  const wanted = new Set(stored.filter((v): v is string => typeof v === 'string' && PANEL_IDS.has(v)));
  return REPORT_PANELS.filter((p) => wanted.has(p.id)).map((p) => p.id);
}

export function panelDef(id: ReportPanelId): ReportPanelDef {
  return REPORT_PANELS.find((p) => p.id === id)!;
}

// ── Formatação ─────────────────────────────────────────────────────────────────────

const NUMBER = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** Valor na unidade do quadro: horas (quadro por tempo) ou o número da estimativa (pontos). */
export function toDisplay(value: number, unit: ReportUnit): number {
  return unit === 'seconds' ? Math.round((value / 3600) * 10) / 10 : Math.round(value * 10) / 10;
}

export function formatValue(value: number | null | undefined, unit: ReportUnit): string {
  if (value == null || Number.isNaN(value)) return 'sem estimativa';
  return unit === 'seconds' ? `${NUMBER.format(value / 3600)}h` : NUMBER.format(value);
}

export function unitLabel(unit: ReportUnit): string {
  return unit === 'seconds' ? 'horas' : 'pontos';
}

const DAY = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });
const DAY_TIME = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export const formatDay = (t: number) => DAY.format(new Date(t));
export const formatDayTime = (t: number) => DAY_TIME.format(new Date(t));

// ── Tipos das respostas ────────────────────────────────────────────────────────────

export interface SeriesPoint {
  t: number;
  remaining: number;
  completed: number;
  scope: number;
  issues: number;
  issuesDone: number;
  issuesUnestimated: number;
}

export interface SprintOption { id: number; name: string; state: string }
export interface EpicOption { key: string; name: string; done: boolean }
export interface VersionOption { id: number; name: string; released: boolean }

export interface SprintProgress {
  sprintId: number;
  unit: ReportUnit;
  statisticName: string;
  timeTracking: boolean;
  startTime: number;
  endTime: number;
  completeTime: number | null;
  now: number;
  points: SeriesPoint[];
  guideline: { t: number; value: number }[];
  nonWorking: { start: number; end: number }[];
}

/** O que o burndown mede (horas do Jira ou quantidade de itens) e o que mostra (o que falta ou escopo contra concluído). */
export type BurndownMeasure = 'time' | 'items';
export type BurndownView = 'restante' | 'escopo';

/**
 * O mesmo relatório do Jira contado em itens: restante = itens da sprint menos os concluídos. A linha ideal é a do Jira
 * reescalada para o total de itens do início. Nada é estimado: tudo sai dos pontos que o Jira já devolveu.
 */
export function progressByItems(d: SprintProgress): SprintProgress {
  const first = d.points[0];
  const startLeft = first ? first.issues - first.issuesDone : 0;
  const guideStart = d.guideline[0]?.value ?? 0;
  const factor = guideStart > 0 ? startLeft / guideStart : 0;
  return {
    ...d,
    unit: 'number',
    statisticName: 'Itens',
    points: d.points.map((p) => ({ ...p, remaining: p.issues - p.issuesDone, completed: p.issuesDone, scope: p.issues })),
    guideline: d.guideline.map((g) => ({ t: g.t, value: Math.round(g.value * factor * 10) / 10 })),
  };
}

export type SprintIssueGroup = 'completed' | 'notCompleted' | 'removed' | 'completedElsewhere';

export interface SprintReport {
  sprint: { id?: number; name?: string; state?: string; goal?: string; startDate?: string; endDate?: string; completeDate?: string };
  unit: ReportUnit;
  groups: Record<SprintIssueGroup, { count: number; estimate: number }>;
  addedDuringSprint: number;
  issues: { key: string; summary: string; type: string; status: string; assignee: string; estimate: number | null; group: SprintIssueGroup; addedDuringSprint: boolean }[];
}

/** Uma sprint encerrada na comparação. Estimativas na unidade do quadro (segundos ou pontos); itens em quantidade. */
export interface SprintComparisonItem {
  id: number;
  name: string;
  startDate?: string | null;
  endDate?: string | null;
  unit: ReportUnit;
  committed: number;
  added: number;
  removed: number;
  completed: number;
  carried: number;
  /** Concluído sobre o combinado no início, em %. Nulo quando nada foi combinado com estimativa. */
  completionPct: number | null;
  itemsCommitted: number;
  itemsAdded: number;
  itemsRemoved: number;
  itemsDone: number;
  itemsCarried: number;
  bugsDone: number;
  itemsUnestimated: number;
}

export interface SprintComparison {
  unit: ReportUnit;
  sprints: SprintComparisonItem[];
}

/** O que a comparação mede: a estimativa do quadro ou a quantidade de itens. */
export type ComparisonMeasure = 'estimate' | 'items';

/** Séries da comparação para o gráfico, na medida escolhida (horas já convertidas para exibição). */
export function comparisonRows(d: SprintComparison, measure: ComparisonMeasure) {
  return d.sprints.map((s) =>
    measure === 'items'
      ? { name: s.name, combinado: s.itemsCommitted, entrou: s.itemsAdded, concluido: s.itemsDone, ficou: s.itemsCarried }
      : {
          name: s.name,
          combinado: toDisplay(s.committed, s.unit),
          entrou: toDisplay(s.added, s.unit),
          concluido: toDisplay(s.completed, s.unit),
          ficou: toDisplay(s.carried, s.unit),
        },
  );
}

export interface Velocity {
  unit: ReportUnit;
  statisticName: string;
  sprints: { id: number; name: string; state: string; estimated: number; completed: number }[];
  averageCompleted: number;
  /** 'jira': gráfico de velocidade do Jira. 'relatorios-de-sprint': montado por nós a partir dos relatórios das últimas sprints encerradas. */
  source?: 'jira' | 'relatorios-de-sprint';
  /** Por que não há sprints: o quadro não tem encerrada, ou o Jira não devolveu a velocidade. */
  reason?: 'sem-encerradas' | 'jira-sem-velocidade';
}

/** Texto do painel de Velocidade quando não há sprint para mostrar. Só diz "não há sprint encerrada" quando é verdade. */
export function velocityEmptyText(d: Velocity): string | null {
  if (d.sprints.length > 0) return null;
  if (d.reason === 'jira-sem-velocidade') {
    return 'O Jira não devolveu a velocidade deste quadro, embora ele tenha sprints encerradas. Tente de novo em instantes.';
  }
  return 'Ainda não há sprint encerrada neste quadro.';
}

export const VELOCITY_FROM_REPORTS_NOTE =
  'Montada a partir do relatório das últimas sprints encerradas, porque o Jira não devolveu o gráfico de velocidade deste quadro.';

export interface CumulativeFlow {
  columns: string[];
  days: { date: string; t: number; counts: number[] }[];
  windowDays: number;
}

export interface ControlChart {
  columns: string[];
  points: { key: string; summary: string; doneAt: number; cycleDays: number }[];
  averageDays: number;
  medianDays: number;
  windowDays: number;
}

export interface ScopeReport {
  name: string;
  unit: ReportUnit;
  statisticName: string;
  now: number;
  points: SeriesPoint[];
  totals: { issues: number; issuesDone: number; issuesUnestimated: number; scope: number; completed: number; remaining: number };
  sprints: { id: number; name: string; state: string; remainingStart: number; completed: number; scopeChange: number; remainingEnd: number; issuesOpenStart: number; issuesDone: number; issuesAdded: number }[];
}

/**
 * Épico ou versão sem estimativa nos itens (comum em quadro por horas): o gráfico passa a contar itens em vez de
 * somar a estimativa, senão sairia uma linha reta em zero.
 */
export function scopeUsesIssueCount(report: ScopeReport): boolean {
  return report.totals.scope <= 0 && report.totals.issues > 0;
}

export const SPRINT_GROUP_LABEL: Record<SprintIssueGroup, string> = {
  completed: 'Concluídos',
  notCompleted: 'Não concluídos',
  removed: 'Removidos da sprint',
  completedElsewhere: 'Concluídos em outra sprint',
};

/** Sprint que abre selecionada: a ativa; sem ativa, a mais recente. */
export function defaultSprintId(sprints: SprintOption[]): number | null {
  return (sprints.find((s) => s.state === 'ACTIVE') ?? sprints[0])?.id ?? null;
}

/**
 * A sprint padrão dos relatórios. Enquanto a lista de sprints do Jira ainda não chegou, usa a sprint ativa que a squad
 * já sincronizou: o relatório começa a carregar junto com a lista, em vez de esperar por ela.
 */
export function defaultSprintIdOrActive(sprints: SprintOption[] | null | undefined, activeSprintId?: string | null): number | null {
  if (sprints) return defaultSprintId(sprints);
  const n = activeSprintId && /^\d{1,12}$/.test(activeSprintId) ? Number(activeSprintId) : null;
  return n;
}

export function defaultEpicKey(epics: EpicOption[]): string | null {
  return (epics.find((e) => !e.done) ?? epics[0])?.key ?? null;
}

export function defaultVersionId(versions: VersionOption[]): number | null {
  return (versions.find((v) => !v.released) ?? versions[0])?.id ?? null;
}
