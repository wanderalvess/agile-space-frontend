/**
 * Papéis na squad: o vocabulário ÚNICO do frontend (Fase 1 da arrumação de cargos, 2026-12-11).
 *
 * Espelha o servidor:
 * - nomes atribuíveis à mão = catálogo do SquadTeamService (backend);
 * - liderança = SquadLeadership.LEADERSHIP_ROLE_NAMES (backend), com a mesma normalização (sem acento, sem caixa,
 *   hífen/underscore viram espaço). SME NÃO é liderança.
 *
 * Quem é liderança de verdade é decidido pelo servidor (bandeira `leadership` do vínculo). `isLeadershipRoleName`
 * só serve de reserva quando essa bandeira não veio (backend antigo, dado incompleto).
 */

export interface RoleDef {
  /** Nome exibido e gravado (igual ao do servidor). */
  name: string;
  /** Chave estável do servidor (role_key). */
  key: string;
  /** Dá liderança na squad (Acompanhamento, painéis, configuração, aprovações). */
  leadership: boolean;
  /** Gere a equipe (adicionar, remover, trocar papel): só um administrador atribui. */
  manager: boolean;
  /** Pode ser atribuído à mão na Equipe da squad (senão vem só do Jira). */
  assignable: boolean;
  /** Papel de contribuidor: entra por convite (convite nunca dá liderança). */
  invitable: boolean;
}

export const SEM_PAPEL = 'Sem papel definido';

export const ROLE_CATALOG: readonly RoleDef[] = [
  // Quem o Jira não classifica: o sistema não adivinha. A liderança acerta na importação ou depois, na Equipe.
  { name: SEM_PAPEL, key: 'SEM_PAPEL', leadership: false, manager: false, assignable: true, invitable: false },
  { name: 'Developer', key: 'DEVELOPER', leadership: false, manager: false, assignable: true, invitable: true },
  { name: 'QA', key: 'QA', leadership: false, manager: false, assignable: true, invitable: true },
  { name: 'UX/Designer', key: 'UX_DESIGNER', leadership: false, manager: false, assignable: true, invitable: true },
  { name: 'Designer', key: 'DESIGNER', leadership: false, manager: false, assignable: true, invitable: false },
  { name: 'UX', key: 'UX', leadership: false, manager: false, assignable: true, invitable: false },
  { name: 'SME', key: 'SME', leadership: false, manager: false, assignable: true, invitable: true },
  { name: 'Stakeholder / Observador', key: 'STAKEHOLDER', leadership: false, manager: false, assignable: true, invitable: false },
  { name: 'Product Owner', key: 'PRODUCT_OWNER', leadership: true, manager: false, assignable: true, invitable: false },
  { name: 'Tech Lead', key: 'TECH_LEAD', leadership: true, manager: false, assignable: true, invitable: false },
  { name: 'Agile Master', key: 'AGILE_MASTER', leadership: true, manager: true, assignable: true, invitable: false },
  { name: 'Scrum Master', key: 'SCRUM_MASTER', leadership: true, manager: true, assignable: true, invitable: false },
  { name: 'People Lead', key: 'PEOPLE_LEAD', leadership: true, manager: true, assignable: true, invitable: false },
  // Só do Jira: o servidor não atribui à mão.
  { name: 'Tribe Lead', key: 'TRIBE_LEAD', leadership: true, manager: false, assignable: false, invitable: false },
  { name: 'Agile Coach', key: 'AGILE_COACH', leadership: true, manager: false, assignable: false, invitable: false },
  { name: 'Product Manager', key: 'PRODUCT_MANAGER', leadership: true, manager: false, assignable: false, invitable: false },
  { name: 'Team Lead', key: 'TEAM_LEAD', leadership: true, manager: false, assignable: false, invitable: false },
];

/** Papéis que a Equipe da squad atribui à mão (é o que o servidor aceita na troca de papel). */
export const ASSIGNABLE_ROLES: readonly string[] = ROLE_CATALOG.filter((r) => r.assignable).map((r) => r.name);
/** Agile Master, Scrum Master e People Lead gerem a equipe: só administrador atribui. */
export const MANAGER_ROLE_NAMES: readonly string[] = ROLE_CATALOG.filter((r) => r.manager).map((r) => r.name);
/** Convite não concede liderança (o servidor recusa). */
export const INVITABLE_ROLES = ['Developer', 'QA', 'UX/Designer', 'SME'] as const;
/** Todos os papéis com liderança, na ordem do catálogo (para explicar quem tem acesso). */
export const LEADERSHIP_ROLE_NAMES: readonly string[] = ROLE_CATALOG.filter((r) => r.leadership).map((r) => r.name);

/** Grafias do mesmo papel que o servidor unifica (RoleNames.java): "Analista de QA" é "QA", "Desenvolvedor(a)" é "Developer". */
const SAME_ROLE: Record<string, string> = {
  QA: 'QA',
  'ANALISTA DE QA': 'QA',
  'QUALITY ASSURANCE': 'QA',
  'DESENVOLVEDOR A': 'Developer',
  DESENVOLVEDOR: 'Developer',
  DESENVOLVEDORA: 'Developer',
  DEV: 'Developer',
  DEVELOPER: 'Developer',
  'SEM PAPEL': SEM_PAPEL,
};

/** Nome do papel como o servidor grava, para a lista de escolha não mostrar o mesmo papel duas vezes. Vazio vira "Sem papel definido". */
export function canonicalRoleName(name?: string | null): string {
  const t = (name ?? '').trim();
  if (!t) return SEM_PAPEL;
  return SAME_ROLE[roleNameKey(t)] ?? t;
}

/** Mesma normalização do servidor: sem acento, maiúsculas, tudo que não é letra vira um espaço. */
export function roleNameKey(name?: string | null): string {
  if (!name) return '';
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]+/g, ' ')
    .trim();
}

/** Grafias antigas ou curtas que ainda aparecem em dados e telas legadas. */
const ALIASES: Record<string, string> = {
  PO: 'PRODUCT OWNER',
  'PRODUCT OWNER PO': 'PRODUCT OWNER',
  'ARQUITETO A TECH LEAD': 'TECH LEAD',
  'SCRUM MASTER AGILE COACH': 'SCRUM MASTER',
  TL: 'TECH LEAD',
  PL: 'PEOPLE LEAD',
};

const LEADERSHIP_KEYS = new Set([...LEADERSHIP_ROLE_NAMES.map(roleNameKey), 'ADMIN']);

/**
 * O nome de papel é de liderança? Reserva para quando o servidor não mandou a bandeira `leadership`.
 * "admin" conta (nível de conta), SME não.
 */
export function isLeadershipRoleName(name?: string | null): boolean {
  const key = roleNameKey(name);
  if (!key) return false;
  return LEADERSHIP_KEYS.has(ALIASES[key] ?? key);
}

/** O papel gere a equipe (Agile Master, Scrum Master, People Lead)? */
export function isManagerRoleName(name?: string | null): boolean {
  const key = roleNameKey(name);
  const canonical = ALIASES[key] ?? key;
  return MANAGER_ROLE_NAMES.some((r) => roleNameKey(r) === canonical);
}
