import { authFetch } from '@/lib/auth-client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

export interface SquadLibraryItem {
  id: string;
  kind: 'ATALHO' | 'SNIPPET';
  title: string;
  description: string | null;
  url: string | null;
  content: string | null;
  language: string | null;
}

export type SquadLibraryInput = Omit<SquadLibraryItem, 'id'>;

export interface SquadLibrary {
  /** Quem pergunta lidera a squad (ou é administrador). */
  podeEditar: boolean;
  itens: SquadLibraryItem[];
}

async function call<T>(path: string, init: RequestInit | undefined, fallback: string): Promise<T> {
  const res = await authFetch(`${API_BASE_URL}/squads/${path}`, init);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(typeof body?.message === 'string' && body.message ? body.message : fallback);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

const json = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const base = (squadId: string) => `${encodeURIComponent(squadId)}/biblioteca`;

export const squadLibraryApi = {
  list: (squadId: string) => call<SquadLibrary>(base(squadId), undefined, 'Não foi possível carregar a biblioteca da squad.'),
  save: (squadId: string, input: SquadLibraryInput, id?: string) =>
    call<SquadLibraryItem>(id ? `${base(squadId)}/${encodeURIComponent(id)}` : base(squadId), json(id ? 'PUT' : 'POST', input), 'Não foi possível salvar.'),
  remove: (squadId: string, id: string) => call<void>(`${base(squadId)}/${encodeURIComponent(id)}`, { method: 'DELETE' }, 'Não foi possível excluir.'),
};
