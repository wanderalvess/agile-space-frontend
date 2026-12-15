/**
 * Feriados da squad (Configurações › Datas): cadastrados uma vez e descontados em Capacidade, Cronograma,
 * Planejamento e Acompanhamento. Rotas: GET/POST /api/squads/{squadId}/holidays e DELETE /holidays/{id}.
 * Leitura: membro da squad; escrita: só a liderança (o servidor decide).
 */
import { authFetch } from '@/lib/auth-client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_SPRING_API_URL || 'http://localhost:8002/api';

export interface SquadHoliday {
  id: string;
  /** AAAA-MM-DD. Se `recurring`, o ano é só o de origem. */
  day: string;
  label: string | null;
  recurring: boolean;
}

export class SquadHolidayError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'SquadHolidayError';
    this.status = status;
  }
}

const base = (squadId: string) => `${API_BASE_URL}/squads/${encodeURIComponent(squadId)}/holidays`;

async function readMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = await res.json();
    if (typeof body?.message === 'string' && body.message) return body.message;
  } catch {
    // corpo vazio ou que não é JSON
  }
  if (res.status === 403) return 'Só a liderança da squad pode alterar os feriados.';
  return `${fallback} (erro ${res.status}).`;
}

export async function listSquadHolidays(squadId: string): Promise<SquadHoliday[]> {
  const res = await authFetch(base(squadId));
  if (!res.ok) throw new SquadHolidayError(res.status, await readMessage(res, 'Não foi possível carregar os feriados'));
  const raw = await res.json();
  return Array.isArray(raw) ? (raw as SquadHoliday[]) : [];
}

export async function addSquadHoliday(
  squadId: string,
  body: { day: string; label: string | null; recurring: boolean },
): Promise<SquadHoliday> {
  const res = await authFetch(base(squadId), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new SquadHolidayError(res.status, await readMessage(res, 'Não foi possível cadastrar o feriado'));
  return (await res.json()) as SquadHoliday;
}

export async function removeSquadHoliday(squadId: string, id: string): Promise<void> {
  const res = await authFetch(`${base(squadId)}/${encodeURIComponent(id)}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) throw new SquadHolidayError(res.status, await readMessage(res, 'Não foi possível remover o feriado'));
}

function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/**
 * Dias de feriado entre duas datas (AAAA-MM-DD, inclusive), já com os recorrentes repetidos em cada ano.
 * Devolve só os que caem na janela, ordenados por dia.
 */
export function expandHolidays(list: SquadHoliday[], from: string, to: string): Array<{ day: string; label: string | null }> {
  if (!from || !to || to < from) return [];
  const y0 = Number(from.slice(0, 4));
  const y1 = Number(to.slice(0, 4));
  const out = new Map<string, string | null>();
  for (const h of list) {
    const md = h.day.slice(5);
    for (let y = y0; y <= y1; y += 1) {
      if (!h.recurring && Number(h.day.slice(0, 4)) !== y) continue;
      if (md === '02-29' && !isLeap(y)) continue;
      const day = `${y}-${md}`;
      if (day >= from && day <= to && !out.has(day)) out.set(day, h.label);
    }
  }
  return [...out.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, label]) => ({ day, label }));
}

/** "25/12" para o que se repete todo ano; "25/12/2026" para o de um ano só. */
export function formatHolidayDay(h: Pick<SquadHoliday, 'day' | 'recurring'>): string {
  const [y, m, d] = h.day.split('-');
  return h.recurring ? `${d}/${m}` : `${d}/${m}/${y}`;
}
