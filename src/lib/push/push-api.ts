import { authFetch } from '@/lib/auth-client';

const BASE = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api'}/me/aparelhos`;

export interface Aparelho {
  id: string;
  nome: string;
  criadoEm: string;
  ultimoEnvio: string | null;
  ultimoErro: string | null;
}

export interface SituacaoAparelhos {
  /** false = o servidor não tem as chaves; a tela não oferece o recurso. */
  disponivel: boolean;
  chavePublica: string | null;
  aparelhos: Aparelho[];
}

async function ler<T>(res: Response, fallback: string): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(typeof body?.message === 'string' && body.message ? body.message : fallback);
  }
  return res.json();
}

export const pushApi = {
  situacao: async () => ler<SituacaoAparelhos>(await authFetch(BASE), 'Não foi possível carregar os seus aparelhos.'),
  ligar: async (sub: PushSubscriptionJSON, nome: string) =>
    ler<Aparelho>(await authFetch(BASE, { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint, keys: sub.keys, nome }) }), 'Não foi possível ligar os avisos neste aparelho.'),
  desligar: async (id: string) => {
    const res = await authFetch(`${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 404) throw new Error('Não foi possível desligar este aparelho.');
  },
  testar: async (id: string) =>
    ler<{ ok: boolean; mensagem: string }>(await authFetch(`${BASE}/${encodeURIComponent(id)}/teste`, { method: 'POST' }), 'Não foi possível enviar o teste.'),
};
