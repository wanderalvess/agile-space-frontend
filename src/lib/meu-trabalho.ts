/** "Meu trabalho no Jira": as issues em que a pessoa lançou horas, com a stack e a observação que ela escreveu. */

export const STACKS = ['Java', 'Banco', 'Delphi'] as const;
export type Stack = (typeof STACKS)[number];

export interface WorkItem {
  chave: string;
  titulo: string;
  tipo: string;
  horas: number;
  ultimoDia: string;
  stack: string;
  observacao: string;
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
    if (q && !plain(`${i.chave} ${i.titulo} ${i.stack} ${i.observacao}`).includes(q)) return false;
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
