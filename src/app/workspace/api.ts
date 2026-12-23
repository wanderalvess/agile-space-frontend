import { KanbanCardData, KanbanCardPatch, StickyNote } from '@/components/workspace/types';
import { authFetch } from '@/lib/auth-client';

export interface QuickLink {
  id?: string;
  userId?: string;
  title: string;
  url: string;
  iconType?: string;
  color?: string;
  createdAt?: string;
  useCount?: number;
}

export interface Snippet {
  id?: string;
  userId?: string;
  title: string;
  content: string;
  language: string;
  createdAt?: string;
  useCount?: number;
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

import { req as resilientReq } from '@/lib/http-client';

async function req<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await authFetch(`${API_BASE_URL}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    // O servidor responde com { message } nas validações; mostra isso em vez do JSON cru.
    let detail = '';
    try {
      const body = await res.json();
      detail = body?.message || body?.error || '';
    } catch { /* corpo vazio */ }
    throw new Error(detail || `Não foi possível concluir a operação (erro ${res.status}).`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const workspaceApi = {
  // --- Kanban ---
  async getKanbanCards(userId: string): Promise<KanbanCardData[]> {
    const list = await req<any[]>(`/workspace/${userId}/kanban`);
    return list.map(item => ({
      id: item.id,
      title: item.title,
      description: item.description,
      status: item.status,
      priority: item.priority,
      dueDate: item.dueDate,
      tag: item.tag,
      originLink: item.originLink,
      exportedAt: item.exportedAt,
      updatedAt: item.updatedAt,
      steps: item.steps,
      doneAt: item.doneAt,
      workKey: item.workKey,
    }));
  },

  async saveKanbanCard(userId: string, card: Partial<KanbanCardData>): Promise<KanbanCardData> {
    return req<KanbanCardData>(`/workspace/${userId}/kanban`, {
      method: 'POST',
      body: JSON.stringify(card)
    });
  },

  /** Escrita parcial: só os campos enviados mudam (null limpa descrição/etiqueta). */
  async patchKanbanCard(id: string, changes: KanbanCardPatch): Promise<KanbanCardData> {
    return req<KanbanCardData>(`/workspace/kanban/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(changes)
    });
  },

  async deleteKanbanCard(id: string): Promise<void> {
    return req<void>(`/workspace/kanban/${id}`, { method: 'DELETE' });
  },

  // --- Sticky Notes ---
  async getStickyNotes(userId: string): Promise<StickyNote[]> {
    return req<StickyNote[]>(`/workspace/${userId}/notes`);
  },

  async saveStickyNote(userId: string, note: Partial<StickyNote>): Promise<StickyNote> {
    return req<StickyNote>(`/workspace/${userId}/notes`, {
      method: 'POST',
      body: JSON.stringify(note)
    });
  },

  async patchStickyNote(id: string, changes: Partial<Omit<StickyNote, 'id' | 'updatedAt' | 'reminderSentAt'>>): Promise<StickyNote> {
    return req<StickyNote>(`/workspace/notes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(changes)
    });
  },

  async deleteStickyNote(id: string): Promise<void> {
    return req<void>(`/workspace/notes/${id}`, { method: 'DELETE' });
  },

  // --- Quick Links ---
  async getQuickLinks(userId: string): Promise<QuickLink[]> {
    return req<QuickLink[]>(`/workspace/${userId}/links`);
  },

  async saveQuickLink(userId: string, link: Partial<QuickLink>): Promise<QuickLink> {
    return req<QuickLink>(`/workspace/${userId}/links`, {
      method: 'POST',
      body: JSON.stringify(link)
    });
  },

  async deleteQuickLink(id: string): Promise<void> {
    return req<void>(`/workspace/links/${id}`, { method: 'DELETE' });
  },

  /** Conta um uso; quem chama não espera nem mostra erro (é só a ordem dos "Mais usados"). */
  async countUse(kind: 'links' | 'snippets', id: string): Promise<void> {
    return req<void>(`/workspace/${kind}/${id}/uso`, { method: 'POST' });
  },

  // --- Snippets ---
  async getSnippets(userId: string): Promise<Snippet[]> {
    return req<Snippet[]>(`/workspace/${userId}/snippets`);
  },

  async saveSnippet(userId: string, snippet: Partial<Snippet>): Promise<Snippet> {
    return req<Snippet>(`/workspace/${userId}/snippets`, {
      method: 'POST',
      body: JSON.stringify(snippet)
    });
  },

  async deleteSnippet(id: string): Promise<void> {
    return req<void>(`/workspace/snippets/${id}`, { method: 'DELETE' });
  }
};
