import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const leader = vi.hoisted(() => ({ value: false, role: 'MEMBER', designated: false }));
vi.mock('@/hooks/useDesignatedAccess', () => ({ useIsDesignated: () => leader.designated }));
vi.mock('@/context/UserContext', () => ({ useUserContext: () => ({ userProfile: { role: leader.role } }) }));
vi.mock('@/hooks/useIsLeader', () => ({ useIsLeader: () => leader.value }));

import { ModuleGrid } from '../ModuleGrid';

describe('ModuleGrid e o módulo Acompanhamento', () => {
  it('quem não lidera nenhuma squad não vê o cartão', () => {
    leader.value = false;
    leader.role = 'MEMBER';
    leader.designated = false;
    render(<ModuleGrid query="" />);
    expect(screen.queryByText('Acompanhamento')).toBeNull();
    expect(screen.getByText('11 módulos')).toBeTruthy();
  });

  it('quem lidera vê o cartão, que leva a /acompanhamento', () => {
    leader.value = true;
    leader.role = 'MEMBER';
    render(<ModuleGrid query="" />);
    const link = screen.getByText('Acompanhamento').closest('a');
    expect(link?.getAttribute('href')).toBe('/squad/pessoas/acompanhamento');
    expect(screen.getByText('12 módulos')).toBeTruthy();
  });
  it('administrador também vê o cartão, mesmo sem liderar nenhuma squad', () => {
    leader.value = false;
    leader.role = 'ADMIN';
    render(<ModuleGrid query="" />);
    expect(screen.getByText('Acompanhamento').closest('a')?.getAttribute('href')).toBe('/squad/pessoas/acompanhamento');
  });

  it('quem foi designado por uma liderança também vê o cartão, mesmo sem liderar', () => {
    leader.value = false;
    leader.role = 'MEMBER';
    leader.designated = true;
    render(<ModuleGrid query="" />);
    expect(screen.getByText('Acompanhamento').closest('a')?.getAttribute('href')).toBe('/squad/pessoas/acompanhamento');
    leader.designated = false;
  });
});
