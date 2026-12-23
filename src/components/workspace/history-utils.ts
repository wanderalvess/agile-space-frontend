import type { ModuleKey } from '@/lib/modules-registry';
import { deriveSessionStatus, sessionStatusChip, TOOL_LABELS, type SessionStatusChip } from '@/lib/session-status';
import type { MySession, RitualTool } from '@/lib/meu-espaco';
import type { HistoryItem } from './types';

export type HistoryType = HistoryItem['type'];

export const HISTORY_FILTERS = ['todos', 'poker', 'retro', 'review', 'brainstorming', 'health'] as const;
export type HistoryFilter = (typeof HISTORY_FILTERS)[number];

export const HISTORY_FILTER_LABELS: Record<HistoryFilter, string> = {
  todos: 'Tudo',
  poker: 'Poker',
  retro: 'Retro',
  review: 'Review',
  brainstorming: 'Brainstorming',
  health: 'Radar',
};

/** Nome do ritual como aparece no portal (mesmos rótulos de `TOOL_LABELS`). */
export const HISTORY_TYPE_LABELS: Record<HistoryType, string> = {
  poker: TOOL_LABELS.POKER,
  retro: TOOL_LABELS.RETRO,
  health: TOOL_LABELS.HEALTH_CHECK,
  review: 'Review',
  brainstorming: TOOL_LABELS.BRAINSTORMING,
};

export const HISTORY_MODULE: Record<HistoryType, ModuleKey> = { poker: 'poker', retro: 'retro', health: 'health', review: 'showcase', brainstorming: 'brainstorming' };

const TYPE_OF: Record<RitualTool, HistoryType> = { POKER: 'poker', RETRO: 'retro', SHOWCASE: 'review', HEALTH_CHECK: 'health', BRAINSTORMING: 'brainstorming' };

/** Sessões da pessoa vindas do servidor (todos os rituais, todas as squads) para a lista da tela. */
export function fromServer(list: MySession[], userId: string): HistoryItem[] {
  return list.map(({ sessao: s, minhasAcoes }) => ({
    id: s.id,
    roomId: s.id,
    type: TYPE_OF[s.tool],
    title: s.title ?? '',
    team: s.squadName ?? s.squadId ?? '',
    creatorId: s.organizador ? userId : '',
    createdAt: s.date ?? '',
    summary: s.detalhe ?? undefined,
    sessionStatus: s.status,
    link: s.link,
    result: s.summary,
    myActions: minhasAcoes,
  }));
}

export interface HistoryMonth {
  id: string;
  label: string;
  items: HistoryItem[];
}

/** Agrupa por mês ("Dezembro", ou "Dezembro de 2025" fora do ano atual), mantendo a ordem da lista. */
export function groupByMonth(items: HistoryItem[], now: Date = new Date()): HistoryMonth[] {
  const out: HistoryMonth[] = [];
  for (const item of items) {
    const t = createdTime(item.createdAt);
    const d = t ? new Date(t) : null;
    const id = d ? `${d.getFullYear()}-${d.getMonth()}` : 'sem-data';
    let group = out.find((g) => g.id === id);
    if (!group) {
      const name = d ? d.toLocaleDateString('pt-BR', { month: 'long' }) : 'Sem data';
      const label = name.charAt(0).toUpperCase() + name.slice(1);
      group = { id, label: d && d.getFullYear() !== now.getFullYear() ? `${label} de ${d.getFullYear()}` : label, items: [] };
      out.push(group);
    }
    group.items.push(item);
  }
  return out;
}

const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function searchHistory(items: HistoryItem[], query: string): HistoryItem[] {
  const q = plain(query.trim());
  return q ? items.filter((i) => plain(`${i.title} ${i.team}`).includes(q)) : items;
}

const HISTORY_ROUTE: Record<HistoryType, string> = { poker: '/room/', retro: '/retro/', health: '/health-check/', review: '/showcase/', brainstorming: '/brainstorming/' };

/** Rota da sala de cada ritual. */
export function historyRoomUrl(type: HistoryType, roomId: string): string {
  return HISTORY_ROUTE[type] + roomId;
}

function createdTime(value: unknown): number {
  if (typeof value === 'string') {
    const t = new Date(value).getTime();
    return Number.isFinite(t) ? t : 0;
  }
  const maybe = (value as { toDate?: () => Date } | null)?.toDate?.();
  return maybe ? maybe.getTime() : 0;
}

export function filterHistory(items: HistoryItem[], filter: HistoryFilter): HistoryItem[] {
  return filter === 'todos' ? items : items.filter((i) => i.type === filter);
}

/** Estado da sessão: Ao vivo, Assíncrona, Planejando ou Concluída. */
export function historyStatusChip(item: HistoryItem): SessionStatusChip {
  return sessionStatusChip(item.sessionStatus ?? deriveSessionStatus(item.type, item as never));
}

/** Data de criação legível (pt-BR) ou string vazia. */
export function historyDate(value: unknown, withTime = false): string {
  const t = createdTime(value);
  if (!t) return '';
  const d = new Date(t);
  return withTime
    ? d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('pt-BR');
}

/** Squads diferentes na lista (a etiqueta de squad só vale a pena quando elas se misturam). */
export function distinctTeams(items: HistoryItem[]): string[] {
  return Array.from(new Set(items.map((i) => (i.team || '').trim()).filter(Boolean)));
}
