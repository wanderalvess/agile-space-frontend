import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ markRead: vi.fn(), items: [] as Record<string, unknown>[] }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ session: { id: 'u1' } }) }));
vi.mock('@/hooks/home/useMessages', () => ({ useConversationList: () => ({ conversations: [], available: true }) }));
vi.mock('../MessagesPanel', () => ({ MessagesPanel: () => null }));
vi.mock('@/hooks/home/useNotifications', () => ({
  useNotifications: () => ({
    byTab: { foryou: h.items, messages: [], announcements: [] },
    unread: { foryou: 1, messages: 0, announcements: 0, total: 1 },
    unreadTotal: 1,
    markAllRead: vi.fn(),
    markRead: h.markRead,
    tick: 0,
    refresh: vi.fn(),
  }),
}));

import { NotificationCenter } from '../NotificationCenter';

afterEach(() => { cleanup(); h.markRead.mockReset(); });

describe('sino: ler uma notificação', () => {
  it('"Abrir" marca como lida; o ponto marca sem sair da tela; a já lida não tem ponto', () => {
    h.items = [
      { id: 'notification:n1', tab: 'foryou', who: 'Seus itens parados', text: '2 itens', unread: true, cta: { label: 'Abrir', href: '#itens' } },
      { id: 'notification:n2', tab: 'foryou', who: 'Obrigado por 2026', text: '', unread: false },
    ];
    render(<NotificationCenter />);
    fireEvent.click(screen.getByRole('button', { name: /Notificações/ }));
    fireEvent.click(screen.getByRole('link', { name: 'Abrir' }));
    expect(h.markRead).toHaveBeenCalledWith(h.items[0]);
    fireEvent.click(screen.getByRole('button', { name: /Marcar como lida: Seus itens parados/ }));
    expect(h.markRead).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: /Obrigado por 2026/ })).toBeNull();
  });
});
