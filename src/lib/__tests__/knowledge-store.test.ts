import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { KnowledgeDocument } from '../knowledge-types';

const KEY = 'agile-space-knowledge-store';

describe('knowledge-store', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.resetModules();
  });

  it('guarda os documentos só na memória', async () => {
    const { useKnowledgeStore } = await import('../knowledge-store');
    useKnowledgeStore.getState().setDocuments([{ id: 'd1', title: 'Segredo do time' } as KnowledgeDocument]);
    expect(useKnowledgeStore.getState().documents).toHaveLength(1);
    expect(localStorage.getItem(KEY) ?? '').not.toContain('Segredo do time');
  });

  it('ignora e apaga a cópia gravada por versões anteriores', async () => {
    localStorage.setItem(KEY, JSON.stringify({ state: { sessions: [], activeSessionId: null, documents: [{ id: 'velho' }], lastDocsFetch: Date.now() }, version: 0 }));
    const { useKnowledgeStore } = await import('../knowledge-store');
    expect(useKnowledgeStore.getState().documents).toEqual([]);
    expect(localStorage.getItem(KEY)).not.toContain('velho');
  });
});
