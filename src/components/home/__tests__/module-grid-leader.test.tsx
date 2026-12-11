import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const leader = vi.hoisted(() => ({ value: false }));
vi.mock('@/hooks/useIsLeader', () => ({ useIsLeader: () => leader.value }));

import { ModuleGrid } from '../ModuleGrid';

describe('ModuleGrid e o módulo Acompanhamento', () => {
  it('quem não lidera nenhuma squad não vê o cartão', () => {
    leader.value = false;
    render(<ModuleGrid query="" />);
    expect(screen.queryByText('Acompanhamento')).toBeNull();
    expect(screen.getByText('11 módulos')).toBeTruthy();
  });

  it('quem lidera vê o cartão, que leva a /acompanhamento', () => {
    leader.value = true;
    render(<ModuleGrid query="" />);
    const link = screen.getByText('Acompanhamento').closest('a');
    expect(link?.getAttribute('href')).toBe('/acompanhamento');
    expect(screen.getByText('12 módulos')).toBeTruthy();
  });
});
