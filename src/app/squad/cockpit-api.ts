import { authFetch } from '@/lib/auth-client';
import type { ProximaSprintData } from '@/lib/proxima-sprint';
import type { CockpitData } from '@/lib/squad-cockpit';
import { SquadApiError } from './api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

/** Cockpit da sprint: o servidor monta o veredito, as ações e os critérios, em horas. */
export const cockpitApi = {
  get: async (squadId: string): Promise<CockpitData> => {
    const res = await authFetch(`${API_BASE_URL}/squads/${encodeURIComponent(squadId)}/cockpit`);
    if (!res.ok) throw new SquadApiError(res.status, 'Não foi possível carregar o cockpit da sprint.');
    return res.json();
  },
};

/** Próxima sprint: o servidor lê a sprint futura do quadro no Jira (com o token da pessoa) e soma as horas por papel. */
export const proximaSprintApi = {
  get: async (squadId: string): Promise<ProximaSprintData> => {
    const res = await authFetch(`${API_BASE_URL}/squads/${encodeURIComponent(squadId)}/proxima-sprint`);
    if (!res.ok) {
      let message = 'Não foi possível carregar a próxima sprint agora.';
      try {
        const body = await res.json();
        if (typeof body?.message === 'string' && body.message) message = body.message;
      } catch { /* corpo sem JSON: fica a mensagem padrão */ }
      throw new SquadApiError(res.status, message);
    }
    return res.json();
  },
};
