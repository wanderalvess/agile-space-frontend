/**
 * Discrepâncias dos dados do Jira na sprint (itens sem estimativa, parados, sem responsável...). Tipos do contrato
 * do servidor e funções puras de filtro, para o teste cobrir o que a tela promete sem montá-la.
 */

export type DiscrepancyType =
  | 'SEM_ESTIMATIVA'
  | 'PARADO_ALEM_DO_NORMAL'
  | 'ATRASADO_PARA_INICIAR'
  | 'SEM_RESPONSAVEL'
  | 'HORAS_ACIMA_DO_ESTIMADO';

export const DISCREPANCY_TYPES: readonly DiscrepancyType[] = [
  'SEM_ESTIMATIVA', 'PARADO_ALEM_DO_NORMAL', 'ATRASADO_PARA_INICIAR', 'SEM_RESPONSAVEL', 'HORAS_ACIMA_DO_ESTIMADO',
];

/** Tipo usado pelo link "Ver itens sem estimativa" da Comparação de sprints. */
export const SEM_ESTIMATIVA: DiscrepancyType = 'SEM_ESTIMATIVA';

/** Tipos novos do servidor chegam como texto: a tela mostra o `titulo` do resumo e não quebra. */
export interface DiscrepancySummary {
  tipo: string;
  titulo: string;
  quantidade: number;
  descricao: string;
}

export interface DiscrepancyItem {
  chave: string;
  titulo: string;
  tipo: string;
  status: string;
  responsavelId: string | null;
  responsavelNome: string | null;
  detalhe: string;
  diasParado: number | null;
  estimativaHoras: number | null;
  lancadoHoras: number | null;
  jaNotificadoEm: string | null;
}

export interface DiscrepancyReport {
  sprintId: string;
  sprintNome: string;
  geradoEm: string;
  resumo: DiscrepancySummary[];
  itens: DiscrepancyItem[];
}

export interface NotifyPreviewItem {
  chave: string;
  responsavelNome: string | null;
  texto: string;
  jaNotificadoEm: string | null;
  seraPulada: boolean;
  motivo: string | null;
}

export type NotifyOutcome = 'NOTIFICADA' | 'PULADA' | 'ERRO';

export interface NotifyResultItem {
  chave: string;
  resultado: NotifyOutcome | string;
  mensagem: string | null;
}

/** O servidor aceita até 25 chaves por chamada. */
export const MAX_NOTIFY = 25;

export const NO_RESPONSIBLE = '__sem_responsavel__';

export interface DiscrepancyFilters {
  tipo: string;
  responsavel: string;
  status: string;
}

export const NO_FILTERS: DiscrepancyFilters = { tipo: '', responsavel: '', status: '' };

export function filterItems(items: readonly DiscrepancyItem[], f: DiscrepancyFilters): DiscrepancyItem[] {
  return items.filter(
    (i) =>
      (!f.tipo || i.tipo === f.tipo) &&
      (!f.status || i.status === f.status) &&
      (!f.responsavel || (f.responsavel === NO_RESPONSIBLE ? !i.responsavelNome : i.responsavelNome === f.responsavel)),
  );
}

/**
 * Quantos itens estão fora do normal, cada item uma vez só: um item parado e sem estimativa conta 1, não 2. Sem a
 * lista de itens (servidor antigo), soma o resumo por tipo.
 */
export function totalDiscrepancies(report: Pick<DiscrepancyReport, 'resumo'> & Partial<Pick<DiscrepancyReport, 'itens'>> | null | undefined): number {
  if (report?.itens && report.itens.length > 0) return new Set(report.itens.map((i) => i.chave)).size;
  return (report?.resumo ?? []).reduce((t, r) => t + (r.quantidade || 0), 0);
}

/** Itens parados além do normal (regra do servidor), cada um uma vez. `null` sem relatório. */
export function staleDiscrepancies(report: Pick<DiscrepancyReport, 'itens'> | null | undefined): number | null {
  if (!report) return null;
  return new Set((report.itens ?? []).filter((i) => i.tipo === 'PARADO_ALEM_DO_NORMAL').map((i) => i.chave)).size;
}

export function distinct(values: (string | null | undefined)[]): string[] {
  return Array.from(new Set(values.filter((v): v is string => !!v))).sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

const OUTCOME_LABEL: Record<string, string> = { NOTIFICADA: 'Notificada', PULADA: 'Pulada', ERRO: 'Erro' };
export const outcomeLabel = (r: string) => OUTCOME_LABEL[r] ?? r;

export function jiraIssueUrl(domain: string | null | undefined, key: string): string | null {
  if (!domain) return null;
  const base = /^https?:\/\//i.test(domain) ? domain : `https://${domain}`;
  return `${base.replace(/\/+$/, '')}/browse/${encodeURIComponent(key)}`;
}

export function formatNotifiedAt(iso: string | null | undefined): string {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return '—';
  return new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}
