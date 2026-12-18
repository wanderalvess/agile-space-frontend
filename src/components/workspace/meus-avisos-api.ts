import { authFetch } from '@/lib/auth-client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

/** Uma squad da pessoa, com o que ela precisa saber para escolher os avisos dali (só sim/não, nunca dados de outras pessoas). */
export interface MySquadAvisos {
  squadId: string;
  name: string;
  key: string | null;
  /** A pessoa é liderança nesta squad. */
  lidero: boolean;
  /** A liderança recebe o resumo diário das horas lançadas no Jira (envio ligado no portal e squad com projeto do Jira). */
  horasParaLideranca: boolean;
  /** A squad tem um espaço do Google Chat ligado. */
  chatDaSquad: boolean;
  /** O portal sabe qual é a conta do Jira da pessoa nesta squad (precisa para os avisos dos próprios itens). */
  contaJiraReconhecida: boolean;
}

export interface MyAvisosSquads {
  squads: MySquadAvisos[];
  horasEnvioAtivo: boolean;
  discrepanciasEnvioAtivo: boolean;
}

async function readMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = await res.json();
    if (typeof body?.message === 'string' && body.message) return body.message;
  } catch {
    /* sem JSON: fica a padrão */
  }
  return fallback;
}

export const meusAvisosApi = {
  async squads(): Promise<MyAvisosSquads> {
    const res = await authFetch(`${API_BASE_URL}/me/avisos/squads`);
    if (!res.ok) throw new Error(await readMessage(res, 'Não foi possível carregar as suas squads.'));
    const body = (await res.json()) as Partial<MyAvisosSquads>;
    return {
      squads: body.squads ?? [],
      horasEnvioAtivo: !!body.horasEnvioAtivo,
      discrepanciasEnvioAtivo: !!body.discrepanciasEnvioAtivo,
    };
  },
};
