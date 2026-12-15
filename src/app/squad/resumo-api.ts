import { authFetch } from '@/lib/auth-client';
import type { ResumoCardData, ResumoForaHoje } from '@/lib/resumo-cards';
import { SquadApiError } from './api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

async function get<T>(path: string): Promise<T> {
  const res = await authFetch(`${API_BASE_URL}${path}`);
  if (!res.ok) throw new SquadApiError(res.status, 'Não foi possível carregar este cartão.');
  return res.json();
}

/** Cartões do Resumo: um endpoint por cartão, todos com a mesma forma de resposta. */
export const resumoApi = {
  card: (squadId: string, cardId: string) =>
    get<ResumoCardData>(`/squads/${encodeURIComponent(squadId)}/resumo/cartoes/${encodeURIComponent(cardId)}`),
  foraHoje: (squadId: string) => get<ResumoForaHoje>(`/squads/${encodeURIComponent(squadId)}/resumo/fora-hoje`),
};
