import type { DeckType, Room, Issue } from './types';
import { isValidJiraKey } from './utils';

/**
 * Templates de sala de poker: deck + configurações do facilitador + backlog (títulos/links), para reabrir uma
 * sessão pré-pronta. Hoje ficam no servidor, por squad (poker-templates-api.ts); as funções de localStorage
 * abaixo sobram para ler e levar à squad os templates que versões antigas guardavam só no navegador.
 */
export const POKER_TEMPLATES_KEY = 'agileSpace_poker_templates';

export interface PokerTemplate {
  id: string;
  name: string;
  deckType: DeckType;
  settings: NonNullable<Room['settings']>;
  /** `key`: o servidor ainda guarda só título, link e tipo; na volta ela sai do link ou do título (templateItemKey). */
  backlog: { title: string; key?: string; jiraLink?: string; type?: Issue['type'] }[];
  createdAt: string;
  /** Só nos templates do servidor. */
  squadId?: string;
  createdBy?: string;
  createdByName?: string | null;
}

export function listTemplates(): PokerTemplate[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(POKER_TEMPLATES_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function saveTemplate(t: Omit<PokerTemplate, 'id' | 'createdAt'>): PokerTemplate {
  const tpl: PokerTemplate = {
    ...t,
    id: (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)),
    createdAt: new Date().toISOString(),
  };
  const all = listTemplates();
  // Limita a 20 templates para não estourar o storage.
  const next = [tpl, ...all].slice(0, 20);
  try { localStorage.setItem(POKER_TEMPLATES_KEY, JSON.stringify(next)); } catch { /* storage cheio */ }
  return tpl;
}

export function deleteTemplate(id: string): void {
  const next = listTemplates().filter(t => t.id !== id);
  try { localStorage.setItem(POKER_TEMPLATES_KEY, JSON.stringify(next)); } catch { /* ignore */ }
}

export const TEMPLATE_NAME_MAX = 60;
const TEMPLATE_NAME_FALLBACK = 'Template do Scrum Poker';

/** Nome limpo: sem espaços sobrando, no máximo 60 caracteres; vazio cai no nome padrão. */
export function cleanTemplateName(name: string | null | undefined, fallback = TEMPLATE_NAME_FALLBACK): string {
  const cleaned = (name ?? '').replace(/\s+/g, ' ').trim().slice(0, TEMPLATE_NAME_MAX).trim();
  return cleaned || fallback;
}

/** Chave do Jira de uma tarefa do template: a gravada, a do link (/browse/ABC-123) ou a que abre o título ("ABC-123 - ..."). */
export function templateItemKey(item: { title: string; key?: string | null; jiraLink?: string }): string | null {
  const candidates = [
    item.key,
    /\/browse\/([A-Za-z][A-Za-z0-9_]*-\d+)/.exec(item.jiraLink ?? '')?.[1],
    /^\s*([A-Z][A-Z0-9_]*-\d+)(?:\s+-\s|\s*$)/.exec(item.title)?.[1],
  ];
  const found = candidates.find((c) => !!c && isValidJiraKey(c));
  return found ? found.toUpperCase() : null;
}

/** Template a partir de uma sala em andamento (baralho, configurações e títulos do backlog). */
export function templateFromRoom(input: {
  name: string;
  deckType: DeckType;
  settings?: Room['settings'];
  issues?: readonly (Pick<Issue, 'title' | 'jiraLink' | 'type'> & { key?: string | null })[];
}): Omit<PokerTemplate, 'id' | 'createdAt'> {
  return {
    name: cleanTemplateName(input.name),
    deckType: input.deckType,
    settings: { ...(input.settings ?? {}) },
    backlog: (input.issues ?? []).map((i) => ({ title: i.title, key: i.key || undefined, jiraLink: i.jiraLink || undefined, type: i.type })),
  };
}

/** Renomeia um template salvo. Devolve false se ele não existe mais. */
export function renameTemplate(id: string, name: string): boolean {
  const all = listTemplates();
  if (!all.some((t) => t.id === id)) return false;
  const next = all.map((t) => (t.id === id ? { ...t, name: cleanTemplateName(name, t.name) } : t));
  try { localStorage.setItem(POKER_TEMPLATES_KEY, JSON.stringify(next)); } catch { return false; }
  return true;
}
