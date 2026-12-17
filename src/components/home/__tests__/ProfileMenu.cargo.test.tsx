import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({ profile: null as Record<string, unknown> | null }));

vi.mock('@/context/UserContext', () => ({
  useUserContext: () => ({ userProfile: h.profile, logout: vi.fn(), setIsEditProfileOpen: vi.fn(), requestIdentity: vi.fn() }),
}));
vi.mock('@/components/common/ProfileAvatar', () => ({ ProfileAvatar: () => <span data-testid="avatar" /> }));
vi.mock('@/components/brand/ModuleIcon', () => ({ ModuleIcon: () => null }));
// O menu do Radix não abre neste ambiente: os itens são desenhados direto para conferir os destinos.
vi.mock('@/components/ui/dropdown-menu', () => {
  const Pass = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
  return {
    DropdownMenu: Pass,
    DropdownMenuTrigger: Pass,
    DropdownMenuContent: Pass,
    DropdownMenuSeparator: () => null,
    DropdownMenuItem: ({ children }: { children?: React.ReactNode }) => <div role="menuitem">{children}</div>,
  };
});

import { ProfileMenu } from '../ProfileMenu';

describe('ProfileMenu: cargo no cabeçalho', () => {
  beforeEach(() => {
    h.profile = null;
  });

  it('mostra o cargo unificado (o mesmo de Minha identidade), não o papel bruto da sessão', () => {
    h.profile = { id: 'u1', name: 'Marina Duarte', role: 'Developer', cargo: 'Analista de QA' };
    render(<ProfileMenu />);
    expect(screen.getByText('Analista de QA')).toBeTruthy();
    expect(screen.queryByText('Developer')).toBeNull();
  });

  it('sem cargo definido na administração mostra "Sem cargo", nem para admin se inventa outro rótulo', () => {
    h.profile = { id: 'u2', name: 'Ana', role: 'admin', cargo: '' };
    render(<ProfileMenu />);
    expect(screen.getByText('Sem cargo')).toBeTruthy();
    expect(screen.queryByText('Administrador')).toBeNull();
  });

  it('admin com cargo mostra o cargo', () => {
    h.profile = { id: 'u3', name: 'Ana', role: 'admin', cargo: 'Tech Lead' };
    render(<ProfileMenu />);
    expect(screen.getByText('Tech Lead')).toBeTruthy();
  });

  it('quem não é admin e não tem cargo também mostra "Sem cargo"', () => {
    h.profile = { id: 'u4', name: 'Rui', role: 'user', cargo: '' };
    render(<ProfileMenu />);
    expect(screen.getByText('Rui')).toBeTruthy();
    expect(screen.getByText('Sem cargo')).toBeTruthy();
  });

  it("o menu tem o atalho para as notificações, logo depois de Meu espaço", () => {
    h.profile = { id: "u5", name: "Rui", role: "user", cargo: "" };
    render(<ProfileMenu />);
    const link = screen.getByRole("link", { name: "Notificações" });
    expect(link.getAttribute("href")).toBe("/workspace?aba=conta&sub=notificacoes");
    const ordem = screen.getAllByRole("menuitem").map((m) => m.textContent);
    expect(ordem.indexOf("Notificações")).toBe(ordem.indexOf("Meu espaço") + 1);
  });
});
