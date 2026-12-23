import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../TicketDrawer', () => ({ TicketDrawer: ({ ticket, open }: { ticket: { id: string } | null; open: boolean }) => <div data-testid="gaveta">{open ? ticket?.id : ''}</div> }));
vi.mock('@/components/workspace/notification-preferences-api', () => ({
  supportChatApi: { status: async () => ({ configured: true, spaceHint: '1234', lastError: null, lastErrorAt: null }) },
}));
vi.mock('@/app/support/api', () => ({
  supportApi: { listAll: async () => [{ id: 't1', subject: 'Erro', message: 'm', status: 'OPEN', requesterId: 'u', createdAt: '2026-12-22T10:00:00' }] },
}));

import { TicketsManager } from '../TicketsManager';

describe('Chamados: Google Chat da equipe', () => {
  it('mostra o espaço ligado, e o link do Chat abre o chamado certo', async () => {
    render(<TicketsManager initialTicketId="t1" />);
    expect(screen.queryByRole('heading', { name: 'Chamados no Google Chat' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Google Chat' }));
    expect(await screen.findByText('Ligado · espaço …1234')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Chamados no Google Chat' })).toBeTruthy();
    expect((await screen.findByTestId('gaveta')).textContent).toBe('t1');
  });

  it('link de chamado que não existe mais avisa em vez de não fazer nada', async () => {
    render(<TicketsManager initialTicketId="sumiu" />);
    expect(await screen.findByText(/não está mais na lista/)).toBeTruthy();
  });

  it('sem link, nenhuma gaveta abre sozinha', async () => {
    render(<TicketsManager />);
    await screen.findByText('Erro');
    expect(screen.getByTestId('gaveta').textContent).toBe('');
  });
});
