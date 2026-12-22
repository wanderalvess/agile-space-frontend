import { authFetch } from '@/lib/auth-client';
import type { NumerosDoAno } from '@/lib/retrospectiva-ano';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

export async function buscarNumerosDoAno(ano: number): Promise<NumerosDoAno> {
  const res = await authFetch(`${API_BASE_URL}/me/retrospectiva-do-ano/${ano}`);
  if (!res.ok) throw new Error('Não foi possível ler os seus números do ano.');
  return res.json();
}
