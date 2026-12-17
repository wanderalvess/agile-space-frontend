import { authFetch } from '@/lib/auth-client';
import type { WorkResult } from '@/lib/meu-trabalho';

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
  return res.json();
}

export const meuTrabalhoApi = {
  list: async (de: string, ate: string) =>
    parse<WorkResult>(await authFetch(`${BASE}?de=${encodeURIComponent(de)}&ate=${encodeURIComponent(ate)}`), 'Não foi possível ler o seu trabalho no Jira.'),
  saveNote: async (chave: string, body: { stack: string; observacao: string }) =>
    parse<{ chave: string; stack: string; observacao: string }>(await authFetch(`${BASE}/${encodeURIComponent(chave)}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }), 'Não foi possível salvar.'),
};
