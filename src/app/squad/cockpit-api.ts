import { authFetch } from '@/lib/auth-client';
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
