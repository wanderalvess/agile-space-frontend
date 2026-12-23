import { describe, expect, it } from 'vitest';
import { mostUsed, searchLibrary, type LibraryEntry } from '@/lib/biblioteca';
import { dailyAlerts, jiraBaseUrl, pendingAction, pendingChip, type PendingItem } from '@/lib/meu-espaco';
import type { MeuItem } from '@/lib/metricas-pessoais';
import { fromServer, groupByMonth, historyStatusChip, searchHistory } from '../history-utils';
import { filterKanbanCards, isArchivedCard, jiraColumn, stepsProgress } from '../kanban-utils';
import { issueKeys, noteFilters, parseTags, reminderInput, reminderLabel, reminderToServer, visibleNotes } from '../notes-utils';
import type { KanbanCardData, StickyNote } from '../types';

const now = new Date(2026, 11, 22, 15); // terça; a semana começa em 21/12
const card = (o: Partial<KanbanCardData>): KanbanCardData => ({ id: 'c', title: 't', status: 'todo', priority: 'media', tag: '', updatedAt: '2026-12-01T10:00:00Z', ...o });
const note = (o: Partial<StickyNote>): StickyNote => ({ id: 'n', content: '', color: '', updatedAt: '2026-12-20T10:00:00Z', ...o });
const pend = (o: Partial<PendingItem>): PendingItem => ({ tipo: 'ACAO', titulo: 'X', detalhe: null, dias: null, squadId: null, link: null, origemId: null, ...o });

describe('Kanban', () => {
  it('concluída antes desta segunda vira arquivada; sem data de conclusão vale a última mudança', () => {
    expect(isArchivedCard(card({ status: 'done', doneAt: '2026-12-21T12:00:00Z' }), now)).toBe(false);
    expect(isArchivedCard(card({ status: 'done', doneAt: '2026-12-18T12:00:00Z' }), now)).toBe(true);
    expect(isArchivedCard(card({ status: 'done' }), now)).toBe(true);
    expect(isArchivedCard(card({ status: 'todo' }), now)).toBe(false);
  });

  it('passos, colunas do Jira e o filtro Do Jira sem tarefa pessoal', () => {
    expect(stepsProgress(card({ steps: [{ texto: 'a', feito: true }, { texto: 'b', feito: false }] }))).toEqual({ done: 1, total: 2 });
    expect(stepsProgress(card({ steps: [] }))).toBeNull();
    const items = [{ chave: 'A', categoria: 'new' }, { chave: 'B', categoria: 'indeterminate' }, { chave: 'C', categoria: 'done' }] as MeuItem[];
    expect(jiraColumn(items, 'todo').map((i) => i.chave)).toEqual(['A']);
    expect(jiraColumn(items, 'doing').map((i) => i.chave)).toEqual(['B']);
    expect(jiraColumn(items, 'done')).toEqual([]);
    expect(filterKanbanCards([card({})], 'jira')).toEqual([]);
  });
});

describe('notas', () => {
  const notes = [
    note({ id: 'a', title: 'Cliente X', tags: ['cliente'], updatedAt: '2026-12-01T10:00:00Z', isPinned: true }),
    note({ id: 'b', content: 'ver VD-10', tags: ['Cliente', 'daily'], reminderAt: '2026-12-24T09:00:00' }),
    note({ id: 'c', content: 'velha', archived: true }),
  ];
  it('filtros só com o que existe, etiqueta sem diferenciar caixa', () => {
    expect(noteFilters(notes).map((f) => [f.id, f.count])).toEqual([['todas', 2], ['fixadas', 1], ['lembrete', 1], ['tag:cliente', 2], ['tag:daily', 1], ['arquivadas', 1]]);
  });
  it('arquivada só aparece no filtro dela; fixada vem primeiro; a busca olha título e etiqueta', () => {
    expect(visibleNotes(notes, '').map((n) => n.id)).toEqual(['a', 'b']);
    expect(visibleNotes(notes, '', 'arquivadas').map((n) => n.id)).toEqual(['c']);
    expect(visibleNotes(notes, 'DAILY').map((n) => n.id)).toEqual(['b']);
  });
  it('etiquetas, chaves de issue e lembrete', () => {
    expect(parseTags(' Daily, #cliente,, daily ')).toEqual(['Daily', 'cliente']);
    expect(issueKeys('ver VD-10, VD-10 e MEU-3; ABC-7')).toEqual(['VD-10', 'ABC-7']);
    expect(reminderToServer(reminderInput('2026-12-24T09:00:00'))).toBe('2026-12-24T09:00:00');
    expect(reminderLabel({ reminderAt: '2026-12-24T09:00:00' })).toBe('Lembrar em 24/12 às 09:00');
    expect(reminderLabel({ reminderAt: '2026-12-24T09:00:00', reminderSentAt: 'x' })).toBe('Avisado em 24/12 às 09:00');
    expect(reminderLabel({})).toBeNull();
  });
});

describe('histórico', () => {
  const items = fromServer([
    { sessao: { tool: 'SHOWCASE', id: '1', title: 'Review 42', squadId: 'A', squadName: 'Alfa', date: '2026-12-20T12:00:00Z', participantsCount: 3, status: 'LIVE', summary: '4 entregas', durationMinutes: null, link: '/showcase/1', organizador: true, detalhe: null }, minhasAcoes: 0 },
    { sessao: { tool: 'RETRO', id: '2', title: 'Retro', squadId: 'B', squadName: 'Beta', date: '2025-11-10T12:00:00Z', participantsCount: 3, status: 'FINISHED', summary: null, durationMinutes: null, link: '/retro/2', organizador: false, detalhe: null }, minhasAcoes: 2 },
  ], 'u1');
  it('traduz o servidor, com o estado que ele resolveu', () => {
    expect(items[0]).toMatchObject({ type: 'review', creatorId: 'u1', link: '/showcase/1', result: '4 entregas' });
    expect(items[1]).toMatchObject({ creatorId: '', myActions: 2 });
    expect(historyStatusChip(items[0]).label).toBe('Ao vivo');
  });
  it('agrupa por mês, com o ano só quando é outro, e busca por nome ou squad', () => {
    expect(groupByMonth(items, now).map((m) => m.label)).toEqual(['Dezembro', 'Novembro de 2025']);
    expect(searchHistory(items, 'beta').map((i) => i.id)).toEqual(['2']);
  });
});

describe('pendências', () => {
  it('etiqueta e botão de cada tipo', () => {
    expect(pendingChip(pend({ dias: -1 }))).toEqual({ label: 'Atrasada há 1 dia', tone: 'danger' });
    expect(pendingChip(pend({ dias: 0 }))?.label).toBe('Vence hoje');
    expect(pendingChip(pend({}))?.label).toBe('Sem prazo');
    expect(pendingChip(pend({ tipo: 'RADAR' }))).toBeNull();
    expect(pendingAction(pend({ link: '/retro/1' }))).toBe('Abrir a retro');
    expect(pendingAction(pend({ tipo: 'PARADO' }))).toBe('Abrir no Jira');
  });
  it('atenção da daily: parados e o que vence até amanhã', () => {
    expect(dailyAlerts({ total: 3, pendencias: [pend({ tipo: 'PARADO', titulo: 'VD-1 · Nome', dias: 4 }), pend({ titulo: 'Rever teste', dias: 1 }), pend({ titulo: 'Longe', dias: 5 })] }))
      .toEqual(['VD-1 está parado há 4 dias', 'ação "Rever teste" vence amanhã']);
  });
  it('endereço do Jira só com domínio de verdade', () => {
    expect(jiraBaseUrl('https://x.atlassian.net/')).toBe('https://x.atlassian.net');
    expect(jiraBaseUrl('x.atlassian.net')).toBe('https://x.atlassian.net');
    expect(jiraBaseUrl('javascript:alert(1)')).toBeNull();
    expect(jiraBaseUrl('')).toBeNull();
  });
});

describe('biblioteca', () => {
  const e = (o: Partial<LibraryEntry>): LibraryEntry => ({ id: 'x', kind: 'atalho', title: '', detail: '', text: '', squad: false, uses: 0, ...o });
  const all = [e({ id: '1', title: 'Consulta de lote', text: 'select' }), e({ id: '2', title: 'Ambiente', detail: 'consulta', uses: 3 }), e({ id: '3', title: 'Zebra', uses: 9 })];
  it('acha em qualquer campo, nome primeiro, sem acento', () => {
    expect(searchLibrary(all, 'CONSÚLTA').map((x) => x.id)).toEqual(['1', '2']);
    expect(searchLibrary(all, 'lote select').map((x) => x.id)).toEqual(['1']);
  });
  it('mais usados só com uso', () => {
    expect(mostUsed(all).map((x) => x.id)).toEqual(['3', '2']);
  });
});
