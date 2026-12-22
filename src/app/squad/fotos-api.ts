import { authFetch } from '@/lib/auth-client';
import type { SprintChange, SprintPhotoComparison } from '@/lib/sprint-photo';
import { SquadApiError } from './api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

/** Fotos da sprint (primeiro e último dia). Quem lê só consulta: o servidor tira as fotos no sync do Jira. */
export const sprintPhotoApi = {
  /** Uma linha por sprint com foto do início: o quanto o escopo mexeu depois que ela começou. */
  history: async (squadId: string): Promise<SprintChange[]> => {
    const res = await authFetch(`${API_BASE_URL}/squads/${encodeURIComponent(squadId)}/sprint-photos/historico`);
    if (!res.ok) throw new SquadApiError(res.status, "Não foi possível carregar o histórico das sprints.");
    return res.json();
  },
  get: async (squadId: string, sprintId: string): Promise<SprintPhotoComparison | null> => {
    const res = await authFetch(`${API_BASE_URL}/squads/${encodeURIComponent(squadId)}/sprint-photos/${encodeURIComponent(sprintId)}`);
    if (res.status === 404) return null; // a sprint ainda não tem foto do início
    if (!res.ok) throw new SquadApiError(res.status, 'Não foi possível carregar a foto da sprint.');
    return res.json();
  },
};
