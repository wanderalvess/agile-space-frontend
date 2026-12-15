import type { SquadMember } from '@/lib/types';

const accountKey = (m: SquadMember) => (m.jiraAccountId || '').trim().toLowerCase();
const emailKey = (m: SquadMember) => (m.email || '').trim().toLowerCase();

/** Mesma pessoa no time: a MESMA conta do Jira (sem caixa nem espaços) ou o MESMO e-mail. Nunca pelo nome. */
export function sameTeamPerson(a: SquadMember, b: SquadMember): boolean {
  if (a === b) return false;
  const ia = accountKey(a);
  if (ia && ia === accountKey(b)) return true;
  const ea = emailKey(a);
  return !!ea && ea === emailKey(b);
}

/** Para cada linha duplicada, a outra linha que é a mesma pessoa (a primeira que casa). Quem não repete fica de fora. */
export function findDuplicates(members: SquadMember[]): Record<string, SquadMember> {
  const out: Record<string, SquadMember> = {};
  for (const a of members) {
    const other = members.find((b) => b !== a && b.jiraAccountId !== a.jiraAccountId && sameTeamPerson(a, b));
    if (other) out[a.jiraAccountId] = other;
  }
  return out;
}

/** Quantos pares existem (cada par conta uma vez). */
export function duplicateCount(dups: Record<string, SquadMember>): number {
  return Math.ceil(Object.keys(dups).length / 2);
}
