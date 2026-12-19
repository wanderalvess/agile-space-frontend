import { authFetch } from '@/lib/auth-client';
import type { DiscrepancyReport, NotifyPreviewItem, NotifyResultItem } from '@/lib/discrepancias';
import type { AvisoConfig, AvisoState, AvisoTestResult, PessoalConfig, PessoalState } from '@/lib/discrepancias-aviso';
import { SquadApiError } from './api';
import { leadershipOnlyView } from '@/lib/leadership-copy';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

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
    throw new SquadApiError(res.status, message);
  }
  return res.json();
}

/** O servidor responde com a prévia e os resultados no mesmo objeto; só um dos dois vem preenchido. */
interface NotifyResponse {
  confirmado: boolean;
  previa?: NotifyPreviewItem[];
  resultados?: NotifyResultItem[];
}

/** Mensagem da recusa 403: a tela a reconhece e mostra o aviso de "só liderança". */
export const LEADERSHIP_ONLY = leadershipOnlyView();

const base = (squadId: string) => `/squads/${encodeURIComponent(squadId)}/discrepancias`;

/** Discrepâncias dos dados do Jira na sprint e o aviso aos responsáveis (só liderança). */
export const discrepanciasApi = {
  list: (squadId: string) =>
    call<DiscrepancyReport>(base(squadId), 'Não foi possível carregar o que está fora do normal.').catch((e: unknown) => {
      if (e instanceof SquadApiError && e.status === 403) throw new SquadApiError(403, LEADERSHIP_ONLY);
      throw e;
    }),
  /** Prévia: devolve o texto exato de cada comentário e quem será pulado. Não envia nada. */
  preview: (squadId: string, chaves: string[], tipo: string) =>
    call<NotifyResponse>(`${base(squadId)}/notificar`, 'Não foi possível montar a prévia.', {
      method: 'POST', body: JSON.stringify({ chaves, tipo, confirmar: false }),
    }).then((r) => r.previa ?? []),
  /** Envia de verdade os comentários no Jira. Só chamar depois do clique de confirmação do usuário. */
  send: (squadId: string, chaves: string[], tipo: string) =>
    call<NotifyResponse>(`${base(squadId)}/notificar`, 'Não foi possível enviar os avisos.', {
      method: 'POST', body: JSON.stringify({ chaves, tipo, confirmar: true }),
    }).then((r) => r.resultados ?? []),

  /** Programação do aviso automático (só liderança). */
  getAviso: (squadId: string) =>
    call<AvisoState>(`${base(squadId)}/aviso`, 'Não foi possível carregar o aviso automático.').catch((e: unknown) => {
      if (e instanceof SquadApiError && e.status === 403) throw new SquadApiError(403, LEADERSHIP_ONLY);
      throw e;
    }),
  saveAviso: (squadId: string, config: AvisoConfig) =>
    call<AvisoState>(`${base(squadId)}/aviso`, 'Não foi possível salvar o aviso automático.', { method: 'PUT', body: JSON.stringify(config) }),
  /** Escreve numa conversa real: só chamar no clique explícito do botão de teste. */
  /** Preferências do aviso da própria pessoa (qualquer membro da squad; só sino). */
  getMeuAviso: (squadId: string) =>
    call<PessoalState>(`${base(squadId)}/meu-aviso`, 'Não foi possível carregar os seus avisos.'),
  saveMeuAviso: (squadId: string, config: PessoalConfig) =>
    call<PessoalState>(`${base(squadId)}/meu-aviso`, 'Não foi possível salvar os seus avisos.', { method: 'PUT', body: JSON.stringify(config) }),
  testAviso: (squadId: string) =>
    call<AvisoTestResult>(`${base(squadId)}/aviso/testar`, 'Não foi possível enviar o teste.', { method: 'POST' }),
};
