import { authFetch } from '@/lib/auth-client';
import type { AvisoTestResult } from '@/lib/discrepancias-aviso';
import { SquadApiError } from './api';
import { LEADERSHIP_ONLY } from './discrepancias-api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

/** Aviso diário das ações da sprint ("O que fazer agora"). */
export interface AcoesAvisoConfig {
  ativo: boolean;
  hora: string;
  canalChat: boolean;
  canalSino: boolean;
}

export interface AcoesAvisoState extends AcoesAvisoConfig {
  chatConfigurado: boolean;
  ultimoEnvioEm: string | null;
  /** Próxima leitura: o envio só acontece se houver ação nova. */
  proximoEnvioEm: string | null;
}

async function call<T>(path: string, fallback: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(`${API_BASE_URL}${path}`, { headers: { 'Content-Type': 'application/json' }, ...init });
  if (!res.ok) {
    let message = fallback;
    try {
      const body = await res.json();
      if (typeof body?.message === 'string' && body.message) message = body.message;
    } catch {
      /* corpo sem JSON: fica a mensagem padrão */
    }
    throw new SquadApiError(res.status, res.status === 403 ? LEADERSHIP_ONLY : message);
  }
  return res.json();
}

const base = (squadId: string) => `/squads/${encodeURIComponent(squadId)}/acoes/aviso`;

export const acoesAvisoApi = {
  get: (squadId: string) => call<AcoesAvisoState>(base(squadId), 'Não foi possível carregar o aviso das ações.'),
  save: (squadId: string, config: AcoesAvisoConfig) =>
    call<AcoesAvisoState>(base(squadId), 'Não foi possível salvar o aviso das ações.', { method: 'PUT', body: JSON.stringify(config) }),
  /** Escreve numa conversa real: só chamar no clique explícito do botão de teste. */
  test: (squadId: string) => call<AvisoTestResult>(`${base(squadId)}/testar`, 'Não foi possível enviar o teste.', { method: 'POST' }),
};
