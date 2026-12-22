/**
 * Métricas por perguntas: em vez de abas de gráficos, a área Métricas lista as perguntas que o time faz
 * ("A sprint vai fechar?", "Onde o trabalho trava?") e cada uma abre o painel que responde. Só funções e listas
 * puras: o teste cobre o que a URL promete sem montar a tela.
 *
 * URL: `/squad/metricas?pergunta=<id>` (e `&papel=<aba>` na pergunta dos painéis por papel). O antigo `?view=`
 * (sprint, desempenho, paineis) ainda abre a pergunta equivalente.
 */

import type { DashboardTabId } from './dashboard-roles';
import type { ReportPanelId, ReportScope } from './jira-reports';

export const METRICS_PATH = '/squad/metricas';
export const QUESTION_PARAM = 'pergunta';

export type MetricQuestionId =
  | 'sprint'
  | 'entrega'
  | 'trava'
  | 'tempo'
  | 'comparar'
  | 'mudancas'
  | 'papeis'
  | 'discrepancias'
  | 'avisos'
  | 'meutrabalho'
  | 'estimativas'
  | 'escopo'
  | 'epico'
  | 'versao'
  | 'qualidade'
  | 'tribo'
  | 'desempenho'
  | 'papel'
  | 'pessoas';

/** Grupos da lista de perguntas, na ordem em que aparecem. */
export const QUESTION_GROUPS = [
  { id: 'sprint', label: 'Sprint' },
  { id: 'pessoas', label: 'Pessoas' },
  { id: 'entrega', label: 'Entrega e previsibilidade' },
  { id: 'qualidade', label: 'Qualidade' },
  { id: 'escopo', label: 'Épico e versão' },
  { id: 'paineis', label: 'Painéis' },
] as const;
export type QuestionGroupId = (typeof QUESTION_GROUPS)[number]['id'];

/** Escolha que a pergunta pede no topo: a sprint, o épico, a versão ou o período (Fluxo cumulativo e Controle). */
export type QuestionPicker = ReportScope | 'window' | null;

export interface MetricQuestion {
  id: MetricQuestionId;
  /** A pergunta, como aparece na lista e no título. */
  title: string;
  /** O que a pergunta abre, em poucas palavras (linha de baixo na lista). */
  hint: string;
  /** Quando usar, em uma frase. */
  whenToUse: string;
  /**
   * `reports`: gráficos do Jira (`panels`); `desempenho`: horas e entregas do time; `painel`: painel por papel
   * (`panelTab` fixa a aba; sem ela, mostra as abas de todos os papéis); `discrepancias`: itens fora do normal (só liderança); `avisos`: cada pessoa escolhe o que quer receber no sino (todos os membros); `meutrabalho`: só os itens de quem pergunta (todos os membros); `estimativas`: estimado x lançado dos concluídos, sem nomes (todos os membros).
   */
  kind: 'reports' | 'desempenho' | 'painel' | 'papeis' | 'discrepancias' | 'avisos' | 'meutrabalho' | 'estimativas' | 'pessoas' | 'historico';
  /** Grupo na lista. */
  group: QuestionGroupId;
  /** Fora da lista (configuração, não relatório): só abre pelo link de outra tela. */
  hidden?: boolean;
  panels?: readonly ReportPanelId[];
  picker?: QuestionPicker;
  panelTab?: DashboardTabId;
  /** Papéis para quem a pergunta é o atalho natural (aba do painel do papel). Só uma marca na lista. */
  suggestedFor?: readonly DashboardTabId[];
}

export const METRIC_QUESTIONS: readonly MetricQuestion[] = [
  {
    id: 'sprint',
    group: 'sprint',
    title: 'A sprint vai fechar?',
    hint: 'Burndown e burnup',
    whenToUse: 'Use no meio da sprint, para decidir se dá para manter o combinado ou se é hora de renegociar o escopo.',
    kind: 'reports',
    panels: ['burndown', 'burnup'],
    picker: 'sprint',
    suggestedFor: ['agile-master', 'product-owner'],
  },
  {
    id: 'escopo',
    group: 'sprint',
    title: 'O que mudou na sprint?',
    hint: 'Relatório de sprint',
    whenToUse: 'Use na revisão da sprint, para ver o que foi concluído, o que ficou e o que entrou ou saiu no meio.',
    kind: 'reports',
    panels: ['sprint-report'],
    picker: 'sprint',
    suggestedFor: ['product-owner'],
  },
  {
    id: 'discrepancias',
    group: 'sprint',
    title: 'O que está fora do normal na sprint?',
    hint: 'Itens sem estimativa, parados ou sem responsável',
    whenToUse: 'Use no meio da sprint, para achar itens com dado faltando ou parados além do normal e avisar a pessoa no Jira.',
    kind: 'discrepancias',
    suggestedFor: ['agile-master', 'people-lead'],
  },
  {
    id: 'pessoas',
    group: 'pessoas',
    title: 'Como está cada pessoa?',
    hint: 'Horas, itens e carga de cada Dev e QA',
    whenToUse: 'Na daily ou no meio da sprint, para ver quem está com folga, quem está sobrecarregado e quem não lançou horas.',
    kind: 'pessoas',
  },
  {
    id: 'papeis',
    group: 'pessoas',
    title: 'Como está cada papel (Dev, QA...)?',
    hint: 'Horas, itens e carga por papel',
    whenToUse: 'Use no meio da sprint, para ver se o Dev, o QA ou outro papel está com folga, no ritmo ou sobrecarregado.',
    kind: 'papeis',
    suggestedFor: ['agile-master', 'people-lead'],
  },
  {
    id: 'meutrabalho',
    group: 'pessoas',
    title: 'O que está comigo?',
    hint: 'Meus itens, horas e carga',
    whenToUse: 'Use todo dia, para ver o que falta nos seus itens, se cabe no tempo que resta e o que está fora do normal neles.',
    kind: 'meutrabalho',
    suggestedFor: ['member', 'tech-lead'],
  },
  {
    id: 'entrega',
    group: 'entrega',
    title: 'Quanto o time entrega?',
    hint: 'Velocidade e Say/Do',
    whenToUse: 'Use no planejamento, para comprometer a próxima sprint com o que o time costuma concluir.',
    kind: 'reports',
    panels: ['velocity'],
    picker: null,
    suggestedFor: ['agile-master', 'product-owner'],
  },
  {
    id: 'comparar',
    group: 'entrega',
    title: 'Esta sprint foi melhor que as anteriores?',
    hint: 'Sprints lado a lado',
    whenToUse: 'Use na retrospectiva e no planejamento, para ver se o time combina e entrega mais ou menos do que nas sprints anteriores.',
    kind: 'reports',
    panels: ['sprint-comparison'],
    picker: null,
    suggestedFor: ['agile-master', 'product-owner'],
  },
  {
    id: 'mudancas',
    group: 'entrega',
    title: 'O escopo muda depois que a sprint começa?',
    hint: 'Foto do início contra a do fim, sprint a sprint',
    whenToUse: 'Use no planejamento e na retrospectiva, para ver com números quanto entra, sai e muda de estimativa depois do início e combinar um escopo que se sustente.',
    kind: 'historico',
    suggestedFor: ['agile-master', 'product-owner'],
  },
  {
    id: 'estimativas',
    group: 'entrega',
    title: 'Estamos estimando bem?',
    hint: 'Estimado x lançado nos itens concluídos',
    whenToUse: 'Use antes de planejar a próxima sprint, para ver se a squad estima a mais ou a menos e calibrar as estimativas.',
    kind: 'estimativas',
    suggestedFor: ['agile-master', 'people-lead', 'tech-lead'],
  },
  {
    id: 'tempo',
    group: 'entrega',
    title: 'Quanto tempo leva um item?',
    hint: 'Tempo de ciclo',
    whenToUse: 'Use para prometer prazo: mostra quanto os itens levam do início ao fim e quais fugiram do normal.',
    kind: 'reports',
    panels: ['control-chart'],
    picker: 'window',
    suggestedFor: ['agile-master', 'tech-lead'],
  },
  {
    id: 'trava',
    group: 'entrega',
    title: 'Onde o trabalho trava?',
    hint: 'Fluxo cumulativo',
    whenToUse: 'Use quando os itens demoram para fechar, para achar a coluna do quadro onde eles se acumulam.',
    kind: 'reports',
    panels: ['cumulative-flow'],
    picker: 'window',
    suggestedFor: ['agile-master'],
  },
  {
    id: 'desempenho',
    group: 'entrega',
    title: 'Como está o ritmo do time?',
    hint: 'Horas lançadas e itens concluídos',
    whenToUse: 'Use na semana, para ver se o time está registrando e concluindo no ritmo que a sprint pede.',
    kind: 'desempenho',
    suggestedFor: ['member', 'people-lead'],
  },
  {
    id: 'qualidade',
    group: 'qualidade',
    title: 'Como está a qualidade?',
    hint: 'Bugs, débito técnico e fila de revisão',
    whenToUse: 'Use antes de fechar a sprint ou liberar uma versão, para ver o que ainda pede correção ou revisão.',
    kind: 'painel',
    panelTab: 'tech-lead',
    suggestedFor: ['tech-lead'],
  },
  {
    id: 'epico',
    group: 'escopo',
    title: 'Como anda o épico?',
    hint: 'Relatório e burndown de épico',
    whenToUse: 'Use para saber quanto de uma entrega maior já foi feito e em quantas sprints ela deve terminar.',
    kind: 'reports',
    panels: ['epic-report', 'epic-burndown'],
    picker: 'epic',
    suggestedFor: ['product-owner'],
  },
  {
    id: 'versao',
    group: 'escopo',
    title: 'A versão sai no prazo?',
    hint: 'Relatório de versão e release burndown',
    whenToUse: 'Use perto de um lançamento, para comparar o que falta com o ritmo das últimas sprints.',
    kind: 'reports',
    panels: ['version-report', 'release-burndown'],
    picker: 'version',
    suggestedFor: ['product-owner'],
  },
  {
    id: 'papel',
    group: 'paineis',
    title: 'Meu painel por papel',
    hint: 'Execução, PO, Agile Master e consultas JQL',
    whenToUse: 'Use para abrir o painel do seu papel ou as consultas do Jira que você montou.',
    kind: 'painel',
  },
  {
    id: 'tribo',
    group: 'paineis',
    title: 'Como estão as squads da tribo?',
    hint: 'Visão de várias squads',
    whenToUse: 'Use para comparar o andamento das squads e ver qual precisa de apoio.',
    kind: 'painel',
    panelTab: 'tribe-level',
    suggestedFor: ['tribe-level'],
  },
  {
    id: 'avisos',
    group: 'sprint',
    hidden: true,
    title: 'Como quero ser avisado do que está fora do normal?',
    hint: 'Agora em Meu espaço › Notificações',
    whenToUse: 'Os seus avisos de cada squad ficam em Meu espaço › Notificações › Minhas squads: os seus itens sem estimativa ou parados, ou o panorama da squad.',
    kind: 'avisos',
  },
];

export const DEFAULT_QUESTION: MetricQuestionId = 'sprint';

const IDS: readonly string[] = METRIC_QUESTIONS.map((q) => q.id);

export function isQuestionId(value: unknown): value is MetricQuestionId {
  return typeof value === 'string' && IDS.includes(value);
}

export function questionById(id: MetricQuestionId): MetricQuestion {
  return METRIC_QUESTIONS.find((q) => q.id === id)!;
}

/** Valores antigos de `?view=` e a pergunta em que cada um cai. */
const LEGACY_VIEWS: Record<string, MetricQuestionId> = {
  sprint: 'sprint',
  desempenho: 'desempenho',
  paineis: 'papel',
};

/** `?pergunta=` (ou, na falta dele, o antigo `?view=`) -> pergunta. Valor ausente ou desconhecido: a primeira. */
export function resolveQuestion(pergunta?: string | null, legacyView?: string | null): MetricQuestionId {
  const wanted = (pergunta ?? '').trim().toLowerCase();
  if (isQuestionId(wanted)) return wanted;
  const legacy = LEGACY_VIEWS[(legacyView ?? '').trim().toLowerCase()];
  return legacy ?? DEFAULT_QUESTION;
}

/** Endereço de uma pergunta. A primeira (a padrão) fica sem query; `papel` só vale na pergunta dos painéis por papel. */
export function questionHref(id: MetricQuestionId = DEFAULT_QUESTION, opts?: { papel?: DashboardTabId | null; tipo?: string | null }): string {
  if (id === DEFAULT_QUESTION) return METRICS_PATH;
  const params = new URLSearchParams({ [QUESTION_PARAM]: id });
  if (id === 'papel' && opts?.papel) params.set('papel', opts.papel);
  if (id === 'discrepancias' && opts?.tipo) params.set('tipo', opts.tipo);
  return `${METRICS_PATH}?${params.toString()}`;
}

/** Perguntas que a pessoa vê: as de painel com aba fixa só aparecem para quem pode ver aquela aba. */
export function visibleQuestions(allowedTabs: readonly DashboardTabId[]): MetricQuestion[] {
  return METRIC_QUESTIONS.filter((q) => !q.hidden && !(q.kind === 'painel' && q.panelTab && !allowedTabs.includes(q.panelTab)));
}

/** Pergunta sugerida para um papel (a aba do painel dele): marca na lista, sem esconder as outras. */
export function isSuggestedFor(q: MetricQuestion, tabId: DashboardTabId | null | undefined): boolean {
  return !!tabId && !!q.suggestedFor?.includes(tabId);
}

/** Frases "quando usar" de cada gráfico, para o rodapé de cada painel. */
export const PANEL_WHEN_TO_USE: Record<ReportPanelId, string> = {
  burndown: 'Quando usar: para ver, no meio da sprint, se o que resta está acima ou abaixo da linha ideal.',
  burnup: 'Quando usar: para separar o que foi concluído do que cresceu no escopo da sprint.',
  velocity: 'Quando usar: no planejamento, para comprometer a próxima sprint com o que o time costuma concluir.',
  'sprint-report': 'Quando usar: na revisão, para listar o que foi concluído, o que ficou e o que entrou no meio.',
  'cumulative-flow': 'Quando usar: quando os itens demoram, para achar a coluna onde eles se acumulam.',
  'sprint-comparison': 'Quando usar: na retrospectiva, para comparar o que o time combinou e concluiu em cada sprint.',
  'control-chart': 'Quando usar: para prometer prazo com base no que os itens realmente levaram.',
  'epic-report': 'Quando usar: para ver quanto de uma entrega grande já foi concluído.',
  'epic-burndown': 'Quando usar: para estimar em quantas sprints o épico termina no ritmo atual.',
  'version-report': 'Quando usar: perto do lançamento, para ver quanto da versão já foi concluído.',
  'release-burndown': 'Quando usar: para comparar o que falta da versão com o que cada sprint conclui.',
};
