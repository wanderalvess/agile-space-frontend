import type { StickyNote } from './types';

/** Modelos de nota: nascem com título, etiqueta e os tópicos que a conversa costuma ter. */
export const NOTE_TEMPLATES = [
  { title: 'Daily', tag: 'daily', content: 'Ontem:\n- \n\nHoje:\n- \n\nImpedimentos:\n- ' },
  { title: '1:1 com a liderança', tag: '1:1', content: 'O que entreguei:\n- \n\nO que está me travando:\n- \n\nO que quero pedir:\n- \n\nCombinados:\n- ' },
  { title: 'Reunião com o cliente', tag: 'cliente', content: 'Quem participou:\n\nO que o cliente contou:\n- \n\nO que ficou decidido:\n- \n\nPróximos passos:\n- ' },
  { title: 'Análise de defeito', tag: 'defeito', content: 'Issue:\n\nO que acontece:\n\nComo reproduzir:\n1. \n\nCausa:\n\nComo foi resolvido:\n' },
] as const;

export const MAX_TAGS = 8;
export const NO_FILTER = 'todas';

const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** "Daily, cliente,, daily" vira ["Daily", "cliente"]: sem vazias nem repetidas, no máximo 8. */
export function parseTags(text: string): string[] {
  const seen = new Set<string>();
  return text.split(',').map((t) => t.trim().replace(/^#/, '').slice(0, 40)).filter((t) => t && !seen.has(t.toLowerCase()) && !!seen.add(t.toLowerCase())).slice(0, MAX_TAGS);
}

/** Chaves de issue citadas ("VD-2044"), sem repetir. MEU-n é do Portal, não do Jira. */
export function issueKeys(text: string): string[] {
  return [...new Set(text.match(/\b[A-Z][A-Z0-9]{1,9}-\d{1,7}\b/g) ?? [])].filter((k) => !k.startsWith('MEU-')).slice(0, 6);
}

/** Todas, Fixadas, Com lembrete, uma por etiqueta usada e Arquivadas; só entram as que têm nota. */
export function noteFilters(notes: StickyNote[]): { id: string; label: string; count: number }[] {
  const active = notes.filter((n) => !n.archived);
  const tags = new Map<string, { label: string; count: number }>();
  for (const n of active) for (const t of n.tags ?? []) {
    const cur = tags.get(t.toLowerCase());
    tags.set(t.toLowerCase(), { label: cur?.label ?? t, count: (cur?.count ?? 0) + 1 });
  }
  return [
    { id: 'fixadas', label: 'Fixadas', count: active.filter((n) => n.isPinned).length },
    { id: 'lembrete', label: 'Com lembrete', count: active.filter((n) => n.reminderAt).length },
    ...[...tags].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0])).map(([id, t]) => ({ id: `tag:${id}`, ...t })),
    { id: 'arquivadas', label: 'Arquivadas', count: notes.length - active.length },
  ].reduce((out, f) => (f.count > 0 ? [...out, f] : out), [{ id: NO_FILTER, label: 'Todas', count: active.length }]);
}

function matchesFilter(note: StickyNote, filter: string): boolean {
  if (filter === 'arquivadas') return !!note.archived;
  if (note.archived) return false;
  if (filter === 'fixadas') return !!note.isPinned;
  if (filter === 'lembrete') return !!note.reminderAt;
  if (filter.startsWith('tag:')) return (note.tags ?? []).some((t) => `tag:${t.toLowerCase()}` === filter);
  return true;
}

/** Notas do filtro que contêm a busca (título, texto e etiquetas), fixadas primeiro e depois as mais novas. */
export function visibleNotes(notes: StickyNote[], query: string, filter: string = NO_FILTER): StickyNote[] {
  const q = plain(query.trim());
  return notes
    .filter((n) => matchesFilter(n, filter) && (!q || plain(`${n.title ?? ''} ${n.content || ''} ${(n.tags ?? []).join(' ')}`).includes(q)))
    .sort((a, b) => Number(!!b.isPinned) - Number(!!a.isPinned) || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

/** O servidor guarda "2026-12-24T09:00:00" sem fuso; o campo da tela quer "2026-12-24T09:00". */
export function reminderInput(value: string | null | undefined): string {
  return value ? value.slice(0, 16) : '';
}

export function reminderToServer(value: string): string {
  return `${value.slice(0, 16)}:00`;
}

export function reminderLabel(note: Pick<StickyNote, 'reminderAt' | 'reminderSentAt'>): string | null {
  const m = /^\d{4}-(\d{2})-(\d{2})T(\d{2}:\d{2})/.exec(note.reminderAt ?? '');
  if (!m) return null;
  return `${note.reminderSentAt ? 'Avisado em' : 'Lembrar em'} ${m[2]}/${m[1]} às ${m[3]}`;
}
