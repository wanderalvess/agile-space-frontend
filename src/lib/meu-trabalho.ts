/** "Meu trabalho no Jira": as issues em que a pessoa lançou horas, com a stack e a observação que ela escreveu. */

export const STACKS = ['Java', 'Banco', 'Delphi', 'WSH', 'Gestão'] as const;
export type Stack = (typeof STACKS)[number];

export interface WorkItem {
  chave: string;
  titulo: string;
  tipo: string;
  horas: number;
  ultimoDia: string;
  stack: string;
  observacao: string;
  /** Tarefa feita fora do Jira (chave MEU-n): horas e data escritas pela própria pessoa. */
  manual?: boolean;
  /** Issue principal, quando a linha é subtarefa (as horas vão na sub; a planilha usa a principal). */
  principal?: string | null;
  principalTitulo?: string | null;
  /** A stack ou a observação veio da anotação da principal, porque a subtarefa não tem a sua. */
  herdadaDe?: string | null;
  /** Horas em cada dia (aaaa-mm-dd); servidor antigo não manda. */
  dias?: Record<string, number>;
  /** Só na tela: o total do período quando a linha mostra as horas de um dia (gravar um MEU-n usa este). */
  horasTotais?: number;
}

export const MANUAL_TYPE = 'Fora do Jira';

/** Tarefa fora do Jira, como vai ao servidor. */
export interface ManualInput {
  titulo: string;
  data: string;
  horas: number;
  stack: string;
  observacao: string;
}

// ---------------------------------------------------------------- importar planilha

export interface ImportColumns { chave: string; observacao: string; stack: string; ano: string; mes: string }

export interface ImportFound {
  chave: string;
  titulo: string;
  tipo: string;
  stack: string;
  observacao: string;
  stackAtual: string;
  observacaoAtual: string;
  linhas: number[];
}

export interface ImportMissing {
  id: string;
  linha: number;
  texto: string;
  chave: string;
  motivo: string;
  stack: string;
  observacao: string;
  data: string;
}

export interface ImportCheck {
  arquivo: string;
  colunas: ImportColumns;
  linhasLidas: number;
  linhasSemDados: number;
  achadas: ImportFound[];
  naoAchadas: ImportMissing[];
  stacksNaoReconhecidas: string[];
  jiraIndisponivel: boolean;
}

export interface ImportApplied { notasNovas: number; notasAtualizadas: number; mantidas: number; manuaisCriados: number }

/** O que a pessoa decidiu para uma linha não encontrada. */
export type MissingChoice =
  | { kind: 'ignore' }
  | { kind: 'link'; chave: string; titulo: string }
  | { kind: 'manual' };

/** Quantas achadas mudam algo e quantas batem com o que a pessoa já escreveu (para o resumo do modal). */
export function importSummary(found: ImportFound[], replace: boolean) {
  let novas = 0, completar = 0, conflito = 0, iguais = 0;
  for (const f of found) {
    const temAlgo = !!(f.observacao || f.stack);
    if (!temAlgo) continue;
    if (!f.observacaoAtual && !f.stackAtual) { novas++; continue; }
    const obsMuda = !!f.observacao && f.observacao !== f.observacaoAtual;
    const stackMuda = !!f.stack && f.stack !== f.stackAtual;
    if (!obsMuda && !stackMuda) { iguais++; continue; }
    const obsConflito = obsMuda && !!f.observacaoAtual;
    const stackConflito = stackMuda && !!f.stackAtual;
    if (obsConflito || stackConflito) { if (replace) completar++; else conflito++; } else completar++;
  }
  return { novas, completar, conflito, iguais };
}

/** Monta o pedido de gravação: as achadas, as vinculadas a outra issue e as viradas trabalho fora do Jira. */
export function buildApply(check: ImportCheck, choices: Record<string, MissingChoice>, replace: boolean) {
  const itens = check.achadas
    .filter((f) => f.observacao || f.stack)
    .map((f) => ({ chave: f.chave, stack: f.stack, observacao: f.observacao }));
  const manuais: { titulo: string; data: string; stack: string; observacao: string }[] = [];
  for (const m of check.naoAchadas) {
    const c = choices[m.id];
    if (!c || c.kind === 'ignore') continue;
    if (c.kind === 'link') itens.push({ chave: c.chave, stack: m.stack, observacao: m.observacao });
    else manuais.push({ titulo: manualTitle(m), data: m.data || isoDay(new Date()), stack: m.stack, observacao: m.observacao });
  }
  return { itens, manuais, substituir: replace };
}

/** Nome da tarefa fora do Jira criada a partir de uma linha: o texto da célula, senão a observação. */
export function manualTitle(m: ImportMissing): string {
  const t = (m.texto || m.observacao || `Linha ${m.linha} da planilha`).trim();
  return t.length > 200 ? `${t.slice(0, 199)}…` : t;
}

export interface WorkResult {
  de: string;
  ate: string;
  horasTotais: number;
  truncado: boolean;
  jiraUrl: string;
  itens: WorkItem[];
}

export const PERIOD_PRESETS = [
  { id: '7', label: '7 dias', days: 7 },
  { id: '14', label: '14 dias', days: 14 },
  { id: '30', label: '30 dias', days: 30 },
  { id: '90', label: '90 dias', days: 90 },
] as const;
export const DEFAULT_PRESET = '14';
export const MAX_OBS = 500;

export function isoDay(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export type PeriodId = 'semana' | '14' | 'sprint' | 'mes' | 'custom';

/** Período dos botões. A sprint vai até hoje: o que ainda não aconteceu não tem hora. */
export function periodRange(id: Exclude<PeriodId, 'custom'>, sprint: { de: string; ate: string } | null, today: Date = new Date()): { de: string; ate: string } {
  const ate = isoDay(today);
  if (id === 'semana') return { de: isoDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7))), ate };
  if (id === 'mes') return { de: isoDay(new Date(today.getFullYear(), today.getMonth(), 1)), ate };
  if (id === 'sprint' && sprint && sprint.de <= ate) return { de: sprint.de, ate: sprint.ate < ate ? sprint.ate : ate };
  return presetRange(14, today);
}

/** "Últimos N dias" contando hoje: de = hoje − (N − 1). */
export function presetRange(days: number, today: Date = new Date()): { de: string; ate: string } {
  const from = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1));
  return { de: isoDay(from), ate: isoDay(today) };
}

export function validRange(de: string, ate: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(de) || !/^\d{4}-\d{2}-\d{2}$/.test(ate)) return 'Escolha as duas datas.';
  if (ate < de) return 'A data final não pode ser antes da inicial.';
  const a = new Date(`${de}T00:00:00`).getTime();
  const b = new Date(`${ate}T00:00:00`).getTime();
  if ((b - a) / 86_400_000 > 366) return 'Escolha um período de até um ano.';
  return null;
}

export function hoursText(h: number): string {
  const r = Math.round(h * 10) / 10;
  return `${String(r).replace('.', ',')} h`;
}

export function shortDate(iso: string): string {
  const [, m, d] = iso.split('-');
  return d && m ? `${d}/${m}` : iso;
}

export interface WorkFilters {
  query: string;
  tipo: string;
  stack: string; // '' todas | '__none' sem stack | uma das stacks
  onlyNoNote: boolean;
}

export const EMPTY_FILTERS: WorkFilters = { query: '', tipo: '', stack: '', onlyNoNote: false };

function plain(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Busca por número, nome, stack ou observação (sem diferenciar maiúsculas nem acentos). */
export function filterItems(items: WorkItem[], f: WorkFilters): WorkItem[] {
  const q = plain(f.query.trim());
  return items.filter((i) => {
    if (q && !plain(`${i.chave} ${i.titulo} ${i.principal ?? ''} ${i.principalTitulo ?? ''} ${i.stack} ${i.observacao}`).includes(q)) return false;
    if (f.tipo && i.tipo !== f.tipo) return false;
    if (f.stack === '__none' && i.stack) return false;
    if (f.stack && f.stack !== '__none' && i.stack !== f.stack) return false;
    if (f.onlyNoNote && i.observacao) return false;
    return true;
  });
}

export function typesOf(items: WorkItem[]): string[] {
  return [...new Set(items.map((i) => i.tipo))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
