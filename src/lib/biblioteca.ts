/** "Tudo" da Biblioteca: atalhos, prompts, snippets e o que é da squad numa lista só. */

export type LibraryKind = 'atalho' | 'prompt' | 'snippet';

export interface LibraryEntry {
  id: string;
  kind: LibraryKind;
  title: string;
  /** Endereço, linguagem ou descrição: o que ajuda a reconhecer. */
  detail: string;
  /** Texto a mais que a busca olha (código, corpo do prompt). */
  text: string;
  /** Da squad: a liderança mantém. */
  squad: boolean;
  uses: number;
  url?: string;
  content?: string;
}

export const KIND_LABELS: Record<LibraryKind, string> = { atalho: 'Atalho', prompt: 'Prompt', snippet: 'Snippet' };

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Cada palavra da busca precisa aparecer; quem tem no nome vem antes. */
export function searchLibrary(entries: LibraryEntry[], query: string): LibraryEntry[] {
  const terms = plain(query).split(/\s+/).filter(Boolean);
  const byName = (a: LibraryEntry, b: LibraryEntry) => a.title.localeCompare(b.title, 'pt-BR');
  if (terms.length === 0) return [...entries].sort(byName);
  const inTitle = (e: LibraryEntry) => terms.every((t) => plain(e.title).includes(t));
  return entries
    .filter((e) => terms.every((t) => plain(`${e.title} ${e.detail} ${e.text}`).includes(t)))
    .sort((a, b) => Number(inTitle(b)) - Number(inTitle(a)) || byName(a, b));
}

/** Os mais usados pela pessoa (o que é da squad não conta uso individual). */
export function mostUsed(entries: LibraryEntry[], max = 4): LibraryEntry[] {
  return entries.filter((e) => e.uses > 0).sort((a, b) => b.uses - a.uses || a.title.localeCompare(b.title, 'pt-BR')).slice(0, max);
}
