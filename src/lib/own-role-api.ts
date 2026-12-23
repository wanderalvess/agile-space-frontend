import { authFetch } from '@/lib/auth-client';
import { CARGO_DEV, CARGO_QA, canonicalCargo } from '@/lib/cargo';
import type { Membership } from '@/lib/memberships-api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_SPRING_API_URL || 'http://localhost:8002/api';

/** Os dois papéis que a própria pessoa troca sem pedir a ninguém. O servidor confere de novo. */
export type OwnRole = 'Developer' | 'QA';
export const OWN_ROLE_LABEL: Record<OwnRole, string> = { Developer: CARGO_DEV, QA: CARGO_QA };

export interface SwitchableSquad {
  projectId: string;
  projectName: string;
  role: OwnRole;
}

function ownRoleOf(roleName: string): OwnRole | null {
  const cargo = canonicalCargo(roleName);
  return cargo === CARGO_DEV ? 'Developer' : cargo === CARGO_QA ? 'QA' : null;
}

/** Squads onde a pessoa é só DEV ou QA (vínculo próprio, sem liderança nem outro papel). */
export function switchableSquads(memberships: Membership[] | null | undefined): SwitchableSquad[] {
  return (memberships ?? []).flatMap((m) => {
    if (!m.direct || m.leadership || m.roles.length === 0) return [];
    const roles = m.roles.map((r) => (r.leadership ? null : ownRoleOf(r.roleName)));
    const role = roles[0];
    return role && roles.every(Boolean) ? [{ projectId: m.projectId, projectName: m.projectName, role }] : [];
  });
}

/** Troca o próprio papel na squad entre Desenvolvedor(a) e Analista de QA. Lança com a mensagem do servidor. */
export async function changeOwnRole(projectId: string, roleName: OwnRole): Promise<void> {
  const res = await authFetch(`${API_BASE_URL}/squads/${encodeURIComponent(projectId)}/team/meu-papel`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ roleName }),
  });
  if (res.ok) return;
  let message = 'Não foi possível trocar o cargo. Tente de novo.';
  try {
    const body = await res.json();
    if (res.status < 500 && typeof body?.message === 'string' && body.message) message = body.message;
  } catch {
    /* sem JSON */
  }
  throw new Error(message);
}
