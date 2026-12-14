import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ setIsEditProfileOpen: vi.fn() }));
vi.mock('@/context/UserContext', () => ({ useUserContext: () => ({ setIsEditProfileOpen: h.setIsEditProfileOpen }) }));

import { JiraTokenInProfile } from '../JiraTokenInProfile';

describe('JiraTokenInProfile: o token só se edita no Perfil', () => {
  it('sem token, avisa que falta e leva ao perfil', () => {
    h.setIsEditProfileOpen.mockClear();
    render(<JiraTokenInProfile hasToken={false} />);
    expect(screen.getByText('Falta informar')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Informar no meu perfil/ }));
    expect(h.setIsEditProfileOpen).toHaveBeenCalledWith(true);
  });

  it('com token, mostra que está salvo e não tem campo de edição', () => {
    const { container } = render(<JiraTokenInProfile hasToken />);
    expect(screen.getByText(/Salvo no seu perfil/)).toBeTruthy();
    expect(container.querySelector('input')).toBeNull();
    expect(screen.getByRole('button', { name: /Trocar no meu perfil/ })).toBeTruthy();
  });

  it('fecha o modal de quem chama antes de abrir o perfil', () => {
    const order: string[] = [];
    h.setIsEditProfileOpen.mockImplementation(() => order.push('perfil'));
    render(<JiraTokenInProfile hasToken onBeforeOpen={() => order.push('fechar')} />);
    fireEvent.click(screen.getByRole('button'));
    expect(order).toEqual(['fechar', 'perfil']);
  });
});
