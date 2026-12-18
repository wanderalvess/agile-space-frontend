import { authFetch } from '@/lib/auth-client';
import type { ImportApplied, ImportCheck, ManualInput, WorkItem, WorkResult } from '@/lib/meu-trabalho';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';
const BASE = `${API_BASE_URL}/me/meu-trabalho`;

async function parse<T>(res: Response, fallback: string): Promise<T> {
  if (!res.ok) {
    let message = fallback;
    try {
      const body = await res.json();
      if (typeof body?.message === 'string' && body.message) message = body.message;
    } catch {
      /* corpo sem JSON: fica a mensagem padrão */
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

const json = (method: string, body: unknown): RequestInit => ({
  method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});

export const meuTrabalhoApi = {
  list: async (de: string, ate: string) =>
    parse<WorkResult>(await authFetch(`${BASE}?de=${encodeURIComponent(de)}&ate=${encodeURIComponent(ate)}`), 'Não foi possível ler o seu trabalho no Jira.'),
  saveNote: async (chave: string, body: { stack: string; observacao: string }) =>
    parse<{ chave: string; stack: string; observacao: string }>(await authFetch(`${BASE}/${encodeURIComponent(chave)}`, json('PUT', body)), 'Não foi possível salvar.'),

  createManual: async (body: ManualInput) =>
    parse<WorkItem>(await authFetch(`${BASE}/manuais`, json('POST', body)), 'Não foi possível criar a tarefa.'),
  updateManual: async (chave: string, body: ManualInput) =>
    parse<WorkItem>(await authFetch(`${BASE}/manuais/${encodeURIComponent(chave)}`, json('PUT', body)), 'Não foi possível salvar.'),
  deleteManual: async (chave: string) =>
    parse<void>(await authFetch(`${BASE}/manuais/${encodeURIComponent(chave)}`, { method: 'DELETE' }), 'Não foi possível excluir.'),

  checkImport: async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return parse<ImportCheck>(await authFetch(`${BASE}/importar/conferir`, { method: 'POST', body: form }), 'Não foi possível ler a planilha.');
  },
  findIssue: async (chave: string) =>
    parse<{ chave: string; titulo: string; tipo: string }>(await authFetch(`${BASE}/importar/issue/${encodeURIComponent(chave)}`), 'Não achei essa issue no Jira.'),
  applyImport: async (body: { itens: { chave: string; stack: string; observacao: string }[]; manuais: { titulo: string; data: string; stack: string; observacao: string }[]; substituir: boolean }) =>
    parse<ImportApplied>(await authFetch(`${BASE}/importar/aplicar`, json('POST', body)), 'Não foi possível importar.'),
};
