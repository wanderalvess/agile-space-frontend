import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const list = vi.fn();
const preview = vi.fn();
const send = vi.fn();
vi.mock('@/app/squad/discrepancias-api', () => ({
  LEADERSHIP_ONLY: 'Esta lista é só da liderança da squad.',
  discrepanciasApi: { list: (...a: unknown[]) => list(...a), preview: (...a: unknown[]) => preview(...a), send: (...a: unknown[]) => send(...a) },
}));
let search = '';
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(search) }));

import { Discrepancies } from '../Discrepancies';

const item = (chave: string, tipo: string, extra: Record<string, unknown> = {}) => ({
  chave, titulo: `Titulo ${chave}`, tipo, status: 'Em andamento', responsavelId: 'u1', responsavelNome: 'Ana', detalhe: `Detalhe ${chave}`,
  diasParado: null, estimativaHoras: null, lancadoHoras: null, jaNotificadoEm: null, ...extra,
});
const report = {
  sprintId: '1', sprintNome: 'Sprint 7', geradoEm: '2026-12-16T10:00:00Z',
  resumo: [
    { tipo: 'SEM_ESTIMATIVA', titulo: 'Sem estimativa', quantidade: 2, descricao: 'Itens sem horas estimadas.' },
    { tipo: 'SEM_RESPONSAVEL', titulo: 'Sem responsável', quantidade: 1, descricao: 'Ninguém assumiu.' },
    { tipo: 'TIPO_NOVO', titulo: 'Tipo novo do servidor', quantidade: 1, descricao: 'Ainda sem tela própria.' },
  ],
  itens: [
    item('MISSI-1', 'SEM_ESTIMATIVA'),
    item('MISSI-2', 'SEM_ESTIMATIVA', { responsavelNome: 'Rafa', jaNotificadoEm: '2026-12-15T12:00:00Z' }),
    item('MISSI-3', 'SEM_RESPONSAVEL', { responsavelNome: null, responsavelId: null, status: 'A fazer' }),
    item('MISSI-4', 'TIPO_NOVO'),
  ],
};

let n = 0;
const sq = () => `S-disc-${++n}`;
beforeEach(() => {
  list.mockReset(); preview.mockReset(); send.mockReset(); search = '';
});

describe('discrepâncias: lista e filtros', () => {
  it('mostra cartões por tipo, a tabela e link para o Jira; tipo desconhecido usa o título do resumo', async () => {
    list.mockResolvedValue(report);
    render(<Discrepancies squadId={sq()} jiraDomain="empresa.atlassian.net" />);
    expect(await screen.findByRole('link', { name: /MISSI-1/ })).toHaveProperty('href', 'https://empresa.atlassian.net/browse/MISSI-1');
    expect(screen.getByRole('button', { name: /Sem estimativa/ }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getAllByText('Tipo novo do servidor').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sem responsável').length).toBeGreaterThan(0);
    expect(screen.getByText(/15\/12/)).toBeTruthy();
  });

  it('o filtro vem da URL (?tipo=) e o cartão filtra a tabela', async () => {
    list.mockResolvedValue(report);
    search = 'tipo=SEM_ESTIMATIVA';
    render(<Discrepancies squadId={sq()} />);
    await screen.findByText('MISSI-1');
    expect(screen.queryByText('MISSI-3')).toBeNull();
    expect(screen.getByRole('button', { name: /Sem estimativa/ }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: /Sem estimativa/ }));
    expect(screen.getByText('MISSI-3')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Responsável'), { target: { value: 'Rafa' } });
    expect(screen.queryByText('MISSI-1')).toBeNull();
    expect(screen.getByText('MISSI-2')).toBeTruthy();
  });

  it('vazio, erro e só liderança têm texto claro', async () => {
    list.mockResolvedValue({ ...report, resumo: [], itens: [] });
    const a = render(<Discrepancies squadId={sq()} />);
    expect(await screen.findByText(/Nada fora do normal agora/)).toBeTruthy();
    a.unmount();

    list.mockRejectedValue(new Error('boom'));
    const b = render(<Discrepancies squadId={sq()} />);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy();
    b.unmount();

    list.mockRejectedValue(new Error('Esta lista é só da liderança da squad.'));
    render(<Discrepancies squadId={sq()} />);
    expect(await screen.findByText(/só da liderança/)).toBeTruthy();
  });
});

describe('discrepâncias: notificar em dois passos', () => {
  it('a prévia não envia; só o clique de confirmação chama o servidor com confirmar, e mostra o resultado por chave', async () => {
    list.mockResolvedValue(report);
    preview.mockResolvedValue([
      { chave: 'MISSI-1', responsavelNome: 'Ana', texto: 'Ana, falta estimar MISSI-1.', jaNotificadoEm: null, seraPulada: false, motivo: null },
      { chave: 'MISSI-2', responsavelNome: 'Rafa', texto: 'Rafa, falta estimar MISSI-2.', jaNotificadoEm: '2026-12-15T12:00:00Z', seraPulada: true, motivo: 'Já avisada ontem' },
    ]);
    send.mockResolvedValue([
      { chave: 'MISSI-1', resultado: 'NOTIFICADA', mensagem: null },
    ]);
    const id = sq();
    render(<Discrepancies squadId={id} />);
    await screen.findByText('MISSI-1');
    fireEvent.click(screen.getByLabelText('Escolher MISSI-1'));
    fireEvent.click(screen.getByLabelText('Escolher MISSI-2'));
    // Outro tipo fica bloqueado: o servidor avisa um tipo por vez.
    expect((screen.getByLabelText('Escolher MISSI-3') as HTMLInputElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Notificar no Jira \(2\)/ }));
    const panel = await screen.findByRole('region', { name: 'Prévia dos avisos no Jira' });
    expect(preview).toHaveBeenCalledWith(id, ['MISSI-1', 'MISSI-2'], 'SEM_ESTIMATIVA');
    expect(within(panel).getByText('Ana, falta estimar MISSI-1.')).toBeTruthy();
    expect(within(panel).getByText(/Já avisada ontem/)).toBeTruthy();
    expect(send).not.toHaveBeenCalled();

    fireEvent.click(within(panel).getByRole('button', { name: 'Confirmar e enviar 1 comentário' }));
    expect(await screen.findByRole('region', { name: 'Resultado do envio' })).toBeTruthy();
    // Só vai o que a prévia disse que seria enviado.
    expect(send).toHaveBeenCalledWith(id, ['MISSI-1'], 'SEM_ESTIMATIVA');
    expect(screen.getByText('Notificada')).toBeTruthy();
  });

  it('voltar da prévia não envia nada; limite de 25 itens por envio', async () => {
    const many = Array.from({ length: 30 }, (_, i) => item(`MISSI-${100 + i}`, 'SEM_ESTIMATIVA'));
    list.mockResolvedValue({ ...report, resumo: [report.resumo[0]], itens: many });
    preview.mockResolvedValue([{ chave: 'MISSI-100', responsavelNome: 'Ana', texto: 't', jaNotificadoEm: null, seraPulada: false, motivo: null }]);
    render(<Discrepancies squadId={sq()} />);
    await screen.findByText('MISSI-100');
    fireEvent.click(screen.getByRole('button', { name: 'Selecionar os itens da lista' }));
    expect(screen.getByRole('button', { name: /Notificar no Jira \(25\)/ })).toBeTruthy();
    expect(screen.getByText(/Limite de 25 itens por envio/)).toBeTruthy();
    expect((screen.getByLabelText('Escolher MISSI-129') as HTMLInputElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Notificar no Jira/ }));
    await screen.findByRole('region', { name: 'Prévia dos avisos no Jira' });
    fireEvent.click(screen.getByRole('button', { name: 'Voltar e ajustar a seleção' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Prévia dos avisos no Jira' })).toBeNull());
    expect(send).not.toHaveBeenCalled();
  });

  it('erro na prévia mostra o aviso e não envia', async () => {
    list.mockResolvedValue(report);
    preview.mockRejectedValue(new Error('Jira fora do ar'));
    render(<Discrepancies squadId={sq()} />);
    await screen.findByText('MISSI-1');
    fireEvent.click(screen.getByLabelText('Escolher MISSI-1'));
    fireEvent.click(screen.getByRole('button', { name: /Notificar no Jira/ }));
    expect((await screen.findByRole('alert')).textContent).toContain('Jira fora do ar');
    expect(send).not.toHaveBeenCalled();
  });
});
