import { authFetch } from '@/lib/auth-client';
import type { CartaoId, HistoriaDaSquad, MuralDaVirada, Reacao, TipoFrase } from '@/lib/nosso-ano';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

async function pedir<T>(caminho: string, falha: string, method = 'GET', corpo?: unknown): Promise<T> {
  const res = await authFetch(`${API_BASE_URL}/nosso-ano/${caminho}`, {
    method,
    ...(corpo === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }),
  });
  if (!res.ok) {
    const texto = await res.json().then((b) => (typeof b?.message === 'string' ? b.message : ''), () => '');
    throw new Error(texto || falha);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const squad = (ano: number, squadId: string) => `${ano}/squads/${encodeURIComponent(squadId)}`;
const NAO_SALVOU = 'Não foi possível salvar. Tente de novo.';

export interface Montagem { ocultos: CartaoId[]; destaques: string; desejo: string; escolhidas: string[] }

export const nossoAnoApi = {
  mural: (ano: number) => pedir<MuralDaVirada>(`${ano}/mural`, 'Não foi possível abrir o mural.'),
  historia: (ano: number, id: string) => pedir<HistoriaDaSquad>(squad(ano, id), 'Não foi possível abrir a história.'),
  montar: (ano: number, id: string, m: Montagem) => pedir<HistoriaDaSquad>(squad(ano, id), NAO_SALVOU, 'PUT', m),
  compartilhar: (ano: number, id: string, ligar: boolean) => pedir<HistoriaDaSquad>(`${squad(ano, id)}/compartilhar`, NAO_SALVOU, ligar ? 'POST' : 'DELETE'),
  googleChat: (ano: number, id: string) => pedir<{ resultado: 'ENVIADO' | 'SEM_CHAT' | 'FALHOU' }>(`${squad(ano, id)}/google-chat`, 'Não foi possível enviar.', 'POST'),
  minhaFrase: (ano: number, id: string, tipo: TipoFrase, texto: string) => pedir<HistoriaDaSquad>(`${squad(ano, id)}/minhas-frases/${tipo}`, NAO_SALVOU, 'PUT', { texto }),
  reagir: (ano: number, id: string, tipo: Reacao, ligar: boolean) => pedir<void>(`${squad(ano, id)}/reacoes/${tipo}`, NAO_SALVOU, ligar ? 'PUT' : 'DELETE'),
  recado: (ano: number, id: string, texto: string) => pedir<void>(`${squad(ano, id)}/recados`, NAO_SALVOU, 'POST', { texto }),
  apagarRecado: (ano: number, id: string, recado: string) => pedir<void>(`${squad(ano, id)}/recados/${recado}`, NAO_SALVOU, 'DELETE'),
};
