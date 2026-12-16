import { authFetch } from '@/lib/auth-client';
import type { MeuTrabalho, Precisao } from '@/lib/metricas-pessoais';
import { SquadApiError } from './api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

async function get<T>(squadId: string, path: string, fallback: string): Promise<T> {
  const res = await authFetch(`${API_BASE_URL}/squads/${encodeURIComponent(squadId)}/metricas/${path}`);
  if (!res.ok) {
    let message = fallback;
    try {
      const body = await res.json();
      if (typeof body?.message === 'string' && body.message) message = body.message;
    } catch {
      /* corpo sem JSON: fica a mensagem padrão */
    }
    throw new SquadApiError(res.status, message);
  }
  return res.json();
}

export const metricasPessoaisApi = {
  /** Só os itens de quem pergunta (qualquer membro da squad). */
  meuTrabalho: (squadId: string) => get<MeuTrabalho>(squadId, 'meu-trabalho', 'Não foi possível carregar os seus itens.'),
  /** Estimado x lançado nos itens concluídos, no agregado (qualquer membro da squad). */
  estimativas: (squadId: string) => get<Precisao>(squadId, 'estimativas', 'Não foi possível carregar a precisão das estimativas.'),
};
