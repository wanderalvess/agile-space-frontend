import { authFetch } from '@/lib/auth-client';
import type { MyChatStatus, NotificationPreferenceItem } from '@/lib/notification-preferences';
import type { PersonalAlert, PersonalAlertTest } from '@/lib/personal-alerts';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';
const BASE = `${API_BASE_URL}/me/notificacoes/preferencias`;

async function parse(res: Response, fallback: string): Promise<NotificationPreferenceItem[]> {
  if (!res.ok) {
    let message = fallback;
    try {
      const body = await res.json();
      if (typeof body?.message === 'string' && body.message) message = body.message;
    } catch {
      /* corpo sem JSON: fica a mensagem padrão */
    }
    throw new Error(message);
  }
  return res.json();
}

const CHAT = `${API_BASE_URL}/me/notificacoes/chat`;

async function parseChat(res: Response, fallback: string): Promise<MyChatStatus> {
  if (!res.ok) {
    let message = fallback;
    try {
      const body = await res.json();
      if (typeof body?.message === 'string' && body.message) message = body.message;
    } catch {
      /* corpo sem JSON: fica a mensagem padrão */
    }
    throw new Error(message);
  }
  return res.json();
}

/** "Meu Google Chat": o webhook da própria pessoa. A URL é segredo e nunca volta do servidor. */
export const myChatApi = {
  status: async () => parseChat(await authFetch(CHAT), 'Não foi possível ler o seu Google Chat.'),
  save: async (url: string) =>
    parseChat(await authFetch(CHAT, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) }), 'Não foi possível ligar o Google Chat.'),
  remove: async () => {
    const res = await authFetch(CHAT, { method: 'DELETE' });
    if (!res.ok) throw new Error('Não foi possível remover o webhook.');
  },
  test: async () => parseChat(await authFetch(`${CHAT}/teste`, { method: 'POST' }), 'Não foi possível enviar o teste.'),
};

export const notificationPreferencesApi = {
  list: async () => parse(await authFetch(BASE), 'Não foi possível carregar as suas notificações.'),
  /** Liga ou desliga um tipo de aviso; devolve a lista atualizada. */
  set: async (tipo: string, ativo: boolean) =>
    parse(
      await authFetch(`${BASE}/${encodeURIComponent(tipo)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ativo }) }),
      'Não foi possível salvar a escolha.',
    ),
};

const ALERTS = `${API_BASE_URL}/me/avisos-pessoais`;

async function parseJson<T>(res: Response, fallback: string): Promise<T> {
  if (!res.ok) {
    let message = fallback;
    try {
      const body = await res.json();
      if (typeof body?.message === 'string' && body.message) message = body.message;
    } catch {
      /* corpo sem JSON: fica a mensagem padrão */
    }
    throw new Error(message);
  }
  return res.json();
}

/** Avisos pessoais: lembrete de horas, itens parados e resumo semanal. Nascem desligados. */
export const personalAlertsApi = {
  list: async () => parseJson<PersonalAlert[]>(await authFetch(ALERTS), 'Não foi possível carregar os seus avisos.'),
  save: async (tipo: string, body: { ativo?: boolean; hora?: string; diaSemana?: number; limiteDias?: number }) =>
    parseJson<PersonalAlert>(await authFetch(`${ALERTS}/${encodeURIComponent(tipo)}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }), 'Não foi possível salvar o aviso.'),
  test: async (tipo: string) =>
    parseJson<PersonalAlertTest>(await authFetch(`${ALERTS}/${encodeURIComponent(tipo)}/teste`, { method: 'POST' }), 'Não foi possível enviar o teste.'),
};
