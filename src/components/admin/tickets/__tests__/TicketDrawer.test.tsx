import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ getReplies: vi.fn(), addReply: vi.fn(), updateStatus: vi.fn(), deleteTicket: vi.fn() }));
vi.mock('@/app/support/api', () => ({ supportApi: api }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ session: { name: 'Admin', email: 'a@x.com' } }) }));
vi.mock('@/lib/audit', () => ({ logSystemEvent: vi.fn() }));

import type { SupportTicket, SupportTicketStatus } from '@/app/support/api';
import { TicketDrawer } from '../TicketDrawer';

const ticket = (status: SupportTicketStatus): SupportTicket => ({
  id: 't1', subject: 'Erro', message: 'Não abre', status, requesterId: 'u1', requesterName: 'Ana', createdAt: '2026-12-22T10:00:00Z', awaitingTeam: true,
});

function setup(status: SupportTicketStatus) {
  const onChanged = vi.fn();
  render(<TicketDrawer ticket={ticket(status)} open onOpenChange={() => {}} onChanged={onChanged} onDeleted={() => {}} />);
  return onChanged;
}
const write = () => fireEvent.change(screen.getByLabelText('Sua resposta de governança'), { target: { value: 'Resolvi' } });

describe('Responder um chamado', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.getReplies.mockResolvedValue([]);
    api.addReply.mockImplementation(async (_id: string, p: { message: string; status: string }) => ({
      id: 'r1', ticketId: 't1', isAdmin: true, message: p.message, createdAt: '2026-12-22T11:00:00Z', ticketStatus: p.status,
    }));
    api.updateStatus.mockImplementation(async (_id: string, s: SupportTicketStatus) => ticket(s));
  });

  it('chamado aberto respondido passa para em andamento, numa gravação só', async () => {
    const onChanged = setup('OPEN');
    write();
    expect(screen.getByText(/Ao responder, o chamado passa para/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar e salvar status' }));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ status: 'IN_PROGRESS', awaitingTeam: false })));
    expect(api.addReply).toHaveBeenCalledWith('t1', expect.objectContaining({ message: 'Resolvi', status: 'IN_PROGRESS' }));
    expect(api.updateStatus).not.toHaveBeenCalled();
  });

  it('a escolha da pessoa vale: responder mantendo Aberto', async () => {
    setup('OPEN');
    write();
    fireEvent.click(screen.getByRole('button', { name: 'Aberto' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resposta' }));
    await waitFor(() => expect(api.addReply).toHaveBeenCalledWith('t1', expect.objectContaining({ status: 'OPEN' })));
  });

  it('responder um chamado resolvido não reabre', async () => {
    setup('CLOSED');
    write();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resposta' }));
    await waitFor(() => expect(api.addReply).toHaveBeenCalledWith('t1', expect.objectContaining({ status: 'CLOSED' })));
  });

  it('servidor antigo (sem ticketStatus): o status vai em seguida, como antes', async () => {
    api.addReply.mockResolvedValue({ id: 'r1', ticketId: 't1', isAdmin: true, message: 'Resolvi', createdAt: '2026-12-22T11:00:00Z' });
    const onChanged = setup('OPEN');
    write();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar e salvar status' }));
    await waitFor(() => expect(api.updateStatus).toHaveBeenCalledWith('t1', 'IN_PROGRESS'));
    await waitFor(() => expect(onChanged).toHaveBeenCalledWith(expect.objectContaining({ status: 'IN_PROGRESS', awaitingTeam: false })));
  });
});
