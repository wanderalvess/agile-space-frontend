import { authFetch } from '@/lib/auth-client';
import type { NotificationPreferenceItem } from '@/lib/notification-preferences';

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

export const notificationPreferencesApi = {
  list: async () => parse(await authFetch(BASE), 'Não foi possível carregar as suas notificações.'),
  /** Liga ou desliga um tipo de aviso; devolve a lista atualizada. */
  set: async (tipo: string, ativo: boolean) =>
    parse(
      await authFetch(`${BASE}/${encodeURIComponent(tipo)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ativo }) }),
      'Não foi possível salvar a escolha.',
    ),
};
