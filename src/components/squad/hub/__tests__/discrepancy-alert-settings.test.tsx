import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getAviso = vi.fn();
const saveAviso = vi.fn();
const testAviso = vi.fn();
vi.mock('next/link', () => ({ default: ({ href, children, ...r }: { href: string; children: React.ReactNode }) => <a href={href} {...r}>{children}</a> }));
vi.mock('@/app/squad/discrepancias-api', () => ({
  LEADERSHIP_ONLY: 'Esta lista é só da liderança da squad.',
  discrepanciasApi: {
    getAviso: (...a: unknown[]) => getAviso(...a),
    saveAviso: (...a: unknown[]) => saveAviso(...a),
    testAviso: (...a: unknown[]) => testAviso(...a),
  },
}));

import { DiscrepancyAlertSettings } from '../DiscrepancyAlertSettings';
import { scheduleSummary, validateAviso } from '@/lib/discrepancias-aviso';

const ALL = ['SEM_ESTIMATIVA', 'PARADO_ALEM_DO_NORMAL', 'ATRASADO_PARA_INICIAR', 'SEM_RESPONSAVEL', 'HORAS_ACIMA_DO_ESTIMADO'];
const state = (extra: Record<string, unknown> = {}) => ({
  ativo: true, frequencia: 'DIARIA', diasSemana: [], hora: '08:00', tipos: ALL, canalChat: true, canalSino: true,
  chatConfigurado: true, ultimoEnvioEm: '2026-12-15T11:00:00Z', proximoEnvioEm: '2026-12-17T11:00:00Z', ...extra,
});

async function openIt() {
  render(<DiscrepancyAlertSettings squadId="S1" />);
  fireEvent.click(screen.getByRole('button', { name: /Configurar o aviso/ }));
  await screen.findByRole('form', { name: /Configurar o aviso automático/ });
}

beforeEach(() => {
  getAviso.mockReset(); saveAviso.mockReset(); testAviso.mockReset();
});

describe('aviso automático: helpers', () => {
  it('resume a programação em texto', () => {
    expect(scheduleSummary({ frequencia: 'DIARIA', diasSemana: [], hora: '08:00' })).toBe('Todo dia útil às 08:00');
    expect(scheduleSummary({ frequencia: 'SEMANAL', diasSemana: [3, 1], hora: '09:00' })).toBe('Segundas e quartas às 09:00');
    expect(scheduleSummary({ frequencia: 'SEMANAL', diasSemana: [1, 3, 5], hora: '14:30' })).toBe('Segundas, quartas e sextas às 14:30');
  });
  it('valida como o servidor', () => {
    const ok = { ativo: true, frequencia: 'DIARIA' as const, diasSemana: [], hora: '08:00', tipos: ALL, canalChat: true, canalSino: false };
    expect(validateAviso(ok)).toBeNull();
    expect(validateAviso({ ...ok, frequencia: 'SEMANAL' })).toMatch(/dia da semana/);
    expect(validateAviso({ ...ok, tipos: [] })).toMatch(/tipo/);
    expect(validateAviso({ ...ok, canalChat: false })).toMatch(/lugar/);
    expect(validateAviso({ ...ok, canalChat: false, ativo: false })).toBeNull();
    expect(validateAviso({ ...ok, hora: '05:30' })).toMatch(/06:00 e 20:00/);
    expect(validateAviso({ ...ok, hora: '20:30' })).toMatch(/06:00 e 20:00/);
  });
});

describe('aviso automático: tela', () => {
  it('só busca ao abrir e mostra os dados do GET, último e próximo envio e a frase de privacidade', async () => {
    getAviso.mockResolvedValue(state());
    render(<DiscrepancyAlertSettings squadId="S1" />);
    expect(getAviso).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Configurar o aviso/ }));
    await screen.findByRole('form');
    expect(getAviso).toHaveBeenCalledWith('S1');
    expect((screen.getByLabelText(/Enviar o aviso automático/) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText('Hora do envio') as HTMLSelectElement).value).toBe('08:00');
    expect(screen.getAllByText('Todo dia útil às 08:00').length).toBeGreaterThan(0);
    expect(screen.getByText(/Último envio/)).toBeTruthy();
    expect(screen.getByText(/Próximo envio/)).toBeTruthy();
    expect(screen.getByText(/só a contagem, a chave e o título dos itens, sem nomes de pessoas nem horas/)).toBeTruthy();
    expect(screen.getByLabelText('Sem estimativa')).toBeTruthy();
  });

  it('não mostra último/próximo envio quando não há', async () => {
    getAviso.mockResolvedValue(state({ ultimoEnvioEm: null, proximoEnvioEm: null }));
    await openIt();
    expect(screen.queryByText(/Último envio/)).toBeNull();
    expect(screen.queryByText(/Próximo envio/)).toBeNull();
  });

  it('semanal sem dia bloqueia o salvar e explica', async () => {
    getAviso.mockResolvedValue(state());
    await openIt();
    fireEvent.click(screen.getByLabelText('Em dias da semana escolhidos'));
    expect(screen.getByRole('alert').textContent).toMatch(/ao menos um dia/);
    expect((screen.getByRole('button', { name: /Salvar/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(saveAviso).not.toHaveBeenCalled();
  });

  it('salvar chama o PUT com o corpo certo e confirma', async () => {
    getAviso.mockResolvedValue(state());
    saveAviso.mockResolvedValue(state({ frequencia: 'SEMANAL', diasSemana: [1, 3], hora: '09:30' }));
    await openIt();
    fireEvent.click(screen.getByLabelText('Em dias da semana escolhidos'));
    fireEvent.click(screen.getByLabelText('Seg'));
    fireEvent.click(screen.getByLabelText('Qua'));
    fireEvent.change(screen.getByLabelText('Hora do envio'), { target: { value: '09:30' } });
    fireEvent.click(screen.getByLabelText('Sino do portal'));
    fireEvent.click(screen.getByRole('button', { name: /^Salvar/ }));
    await waitFor(() => expect(saveAviso).toHaveBeenCalled());
    expect(saveAviso).toHaveBeenCalledWith('S1', {
      ativo: true, frequencia: 'SEMANAL', diasSemana: [1, 3], hora: '09:30', tipos: ALL, canalChat: true, canalSino: false,
    });
    expect((await screen.findByRole('status')).textContent).toMatch(/Salvo.*Segundas e quartas às 09:30/);
  });

  it('mostra a mensagem do 409', async () => {
    getAviso.mockResolvedValue(state());
    saveAviso.mockRejectedValue(new Error('Cadastre o Google Chat antes de ligar o aviso.'));
    await openIt();
    fireEvent.click(screen.getByRole('button', { name: /^Salvar/ }));
    expect((await screen.findByRole('alert')).textContent).toBe('Cadastre o Google Chat antes de ligar o aviso.');
  });

  it('Chat não configurado desabilita o item e aponta onde cadastrar', async () => {
    getAviso.mockResolvedValue(state({ chatConfigurado: false, canalChat: true }));
    await openIt();
    const chat = screen.getByLabelText('Google Chat da squad') as HTMLInputElement;
    expect(chat.disabled).toBe(true);
    expect(chat.checked).toBe(false);
    expect(screen.getByText(/Cadastre o espaço do Google Chat da squad/)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Configurar o Google Chat da squad/ }).getAttribute('href')).toBe('/squad/configuracoes/avisos?squadId=S1');
  });

  it('teste agora mostra cada resultado e só dispara no clique', async () => {
    getAviso.mockResolvedValue(state());
    await openIt();
    expect(testAviso).not.toHaveBeenCalled();
    testAviso.mockResolvedValueOnce({ resultado: 'ENVIADO', mensagem: 'Mensagem entregue.' });
    fireEvent.click(screen.getByRole('button', { name: /Enviar um teste agora/ }));
    expect((await screen.findByRole('status')).textContent).toMatch(/Enviado.*Mensagem entregue/);
    testAviso.mockResolvedValueOnce({ resultado: 'SEM_CHAT', mensagem: 'Nenhum espaço cadastrado.' });
    fireEvent.click(screen.getByRole('button', { name: /Enviar um teste agora/ }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Sem Google Chat cadastrado.*Nenhum espaço/));
    testAviso.mockResolvedValueOnce({ resultado: 'FALHOU', mensagem: 'O Chat recusou.' });
    fireEvent.click(screen.getByRole('button', { name: /Enviar um teste agora/ }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Falhou.*O Chat recusou/));
    expect(testAviso).toHaveBeenCalledTimes(3);
  });

  it('erro de carga oferece tentar de novo; 403 mostra só liderança', async () => {
    getAviso.mockRejectedValueOnce(new Error('Falha de rede.'));
    render(<DiscrepancyAlertSettings squadId="S1" />);
    fireEvent.click(screen.getByRole('button', { name: /Configurar o aviso/ }));
    expect((await screen.findByRole('alert')).textContent).toBe('Falha de rede.');
    getAviso.mockResolvedValueOnce(state());
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }));
    await screen.findByRole('form');

    getAviso.mockReset();
    getAviso.mockRejectedValue(new Error('Esta lista é só da liderança da squad.'));
    const { unmount } = render(<DiscrepancyAlertSettings squadId="S2" />);
    unmount();
    render(<DiscrepancyAlertSettings squadId="S2" />);
    fireEvent.click(screen.getAllByRole('button', { name: /Configurar o aviso|Fechar/ }).pop()!);
    await waitFor(() => expect(screen.getAllByText(/só da liderança/).length).toBeGreaterThan(0));
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
  });
});
