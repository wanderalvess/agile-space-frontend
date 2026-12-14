import { describe, expect, it } from 'vitest';
import {
  ASSIGNABLE_ROLES,
  INVITABLE_ROLES,
  LEADERSHIP_ROLE_NAMES,
  MANAGER_ROLE_NAMES,
  ROLE_CATALOG,
  canonicalRoleName,
  isLeadershipRoleName,
  isManagerRoleName,
  roleNameKey,
} from '../roles';
import { isLeadershipRole } from '../my-links';
import { INVITE_ROLES, MANAGER_ROLES, SQUAD_ROLES } from '../roster/constants';

describe('catálogo único de papéis (espelha o servidor)', () => {
  it('atribuíveis à mão = catálogo do SquadTeamService (sem os que só vêm do Jira)', () => {
    expect([...ASSIGNABLE_ROLES].sort()).toEqual(
      ['Sem papel definido', 'Developer', 'QA', 'UX/Designer', 'Designer', 'UX', 'SME', 'Stakeholder / Observador', 'Product Owner',
        'Tech Lead', 'Agile Master', 'Scrum Master', 'People Lead'].sort(),
    );
    expect(ASSIGNABLE_ROLES).not.toContain('Tribe Lead');
    expect(ASSIGNABLE_ROLES).not.toContain('Agile Coach');
  });

  it('o mesmo papel com grafias diferentes vira um nome só, e vazio é "Sem papel definido" (sem adivinhar)', () => {
    expect(canonicalRoleName('Analista de QA')).toBe('QA');
    expect(canonicalRoleName(' qa ')).toBe('QA');
    expect(canonicalRoleName('Desenvolvedor(a)')).toBe('Developer');
    expect(canonicalRoleName('Developer')).toBe('Developer');
    expect(canonicalRoleName('Desenvolvedor Backend')).toBe('Desenvolvedor Backend');
    expect(canonicalRoleName('')).toBe('Sem papel definido');
    expect(canonicalRoleName(null)).toBe('Sem papel definido');
    expect(isLeadershipRoleName('Sem papel definido')).toBe(false);
  });

  it('liderança = SquadLeadership.LEADERSHIP_ROLE_NAMES do servidor (SME fora)', () => {
    expect([...LEADERSHIP_ROLE_NAMES].sort()).toEqual(
      ['Agile Master', 'Agile Coach', 'Product Owner', 'Product Manager', 'People Lead', 'Tribe Lead', 'Team Lead', 'Tech Lead',
        'Scrum Master'].sort(),
    );
    expect(LEADERSHIP_ROLE_NAMES).not.toContain('SME');
  });

  it('gestores da equipe: Agile Master, Scrum Master, People Lead', () => {
    expect([...MANAGER_ROLE_NAMES].sort()).toEqual(['Agile Master', 'People Lead', 'Scrum Master']);
  });

  it('convite nunca dá liderança', () => {
    for (const r of INVITABLE_ROLES) expect(isLeadershipRoleName(r)).toBe(false);
  });

  it('chaves únicas e nomes únicos', () => {
    expect(new Set(ROLE_CATALOG.map((r) => r.key)).size).toBe(ROLE_CATALOG.length);
    expect(new Set(ROLE_CATALOG.map((r) => r.name)).size).toBe(ROLE_CATALOG.length);
  });

  it('as listas do roster são as do catálogo (uma fonte só)', () => {
    expect(SQUAD_ROLES).toBe(ASSIGNABLE_ROLES);
    expect(MANAGER_ROLES).toBe(MANAGER_ROLE_NAMES);
    expect(INVITE_ROLES).toBe(INVITABLE_ROLES);
  });
});

describe('isLeadershipRoleName: mesma normalização do servidor', () => {
  it.each([
    ['Agile Master', true],
    ['agile_master', true],
    ['Agile-Master', true],
    ['AGILE  MASTER', true],
    ['Scrum Master', true],
    ['Product Owner (PO)', true],
    ['PO', true],
    ['Arquiteto(a) / Tech Lead', true],
    ['Scrum Master / Agile Coach', true],
    ['admin', true],
    ['SME', false],
    ['Developer', false],
    ['Desenvolvedor(a)', false],
    ['', false],
    [null, false],
    [undefined, false],
  ])('%s -> %s', (name, expected) => {
    expect(isLeadershipRoleName(name)).toBe(expected);
  });

  it('acento não muda o resultado', () => {
    expect(roleNameKey('Gestão')).toBe('GESTAO');
  });

  it('gestor da equipe', () => {
    expect(isManagerRoleName('people lead')).toBe(true);
    expect(isManagerRoleName('Tech Lead')).toBe(false);
  });
});

describe('as regras antigas agora concordam', () => {
  it('Meus vínculos (my-links) usa a mesma regra: Scrum Master sim, SME não', () => {
    expect(isLeadershipRole('Scrum Master')).toBe(true);
    expect(isLeadershipRole('SME')).toBe(false);
    expect(isLeadershipRole('People Lead')).toBe(true);
  });
});
