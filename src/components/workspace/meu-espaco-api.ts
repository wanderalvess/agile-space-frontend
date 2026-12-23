import { authFetch } from '@/lib/auth-client';
import type { WorkCalendar } from '@/lib/meu-trabalho-visao';
import type { MyDay, MySession } from '@/lib/meu-espaco';

const BASE = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api'}/me/meu-espaco`;

async function get<T>(path: string, fallback: string): Promise<T> {
  const res = await authFetch(`${BASE}${path}`);
  if (!res.ok) throw new Error(fallback);
  return res.json();
}

/** Leituras da própria pessoa, juntas pelo servidor. */
export const meuEspacoApi = {
  hoje: () => get<MyDay>('/hoje', 'Não foi possível ver o que precisa de você.'),
  calendario: (de: string, ate: string) => get<WorkCalendar>(`/calendario?de=${de}&ate=${ate}`, 'Não foi possível ler o calendário.'),
  historico: () => get<MySession[]>('/historico', 'Não foi possível carregar o histórico.'),
};
