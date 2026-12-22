import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ auth: true, create: vi.fn(), push: vi.fn(), ok: vi.fn(), err: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: h.auth }) }));
vi.mock('sonner', () => ({ toast: { success: h.ok, error: h.err } }));
vi.mock('@/app/support/api', async (orig) => ({ ...(await orig<object>()), supportApi: { createTicket: h.create } }));

import { NovoChamadoHost } from '../NovoChamadoHost';
import { abrirChamado, comContexto, telaAtual, usePodeAbrirChamado } from '../novo-chamado';

function Botao() {
  return usePodeAbrirChamado() ? <button onClick={() => abrirChamado()}>Abrir chamado</button> : null;
}

beforeEach(() => {
  h.auth = true;
  [h.create, h.push, h.ok, h.err].forEach((f) => f.mockReset());
  window.history.replaceState(null, '', '/room/abc?token=segredo');
  document.title = 'Refinamento | Portal Tech V&D';
});

const preencher = () => {
  fireEvent.change(screen.getByLabelText(/Assunto/), { target: { value: 'Erro ao votar' } });
  fireEvent.change(screen.getByLabelText(/Descrição/), { target: { value: 'O voto some' } });
};

describe('Abrir chamado de qualquer tela', () => {
  it('visitante não vê o botão', () => {
    h.auth = false;
    render(<><Botao /><NovoChamadoHost /></>);
    expect(screen.queryByRole('button', { name: 'Abrir chamado' })).toBeNull();
  });

  it('envia com a tela e a versão, sem os parâmetros da URL, e oferece ver o chamado', async () => {
    h.create.mockResolvedValue({ id: 't1', protocol: 'SUP-0042' });
    render(<><Botao /><NovoChamadoHost /></>);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir chamado' }));
    expect(screen.getByText(/Vai junto: a tela em que você está, Refinamento \(\/room\/abc\)/)).toBeTruthy();
    preencher();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitação' }));
    await waitFor(() => expect(h.ok).toHaveBeenCalled());
    const sent = h.create.mock.calls[0][0];
    expect(sent.message).toMatch(/^O voto some\n\nEnviado da tela: Refinamento \(\/room\/abc\) · versão v\d/);
    expect(JSON.stringify(sent)).not.toContain('segredo');
    expect(screen.queryByRole('dialog')).toBeNull();
    h.ok.mock.calls[0][1].action.onClick();
    expect(h.push).toHaveBeenCalledWith('/support?ticket=t1');
  });

  it('falha mantém a janela e o texto', async () => {
    h.create.mockRejectedValue(new Error('rede'));
    render(<><Botao /><NovoChamadoHost /></>);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir chamado' }));
    preencher();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitação' }));
    await waitFor(() => expect(h.err).toHaveBeenCalled());
    expect((screen.getByLabelText(/Assunto/) as HTMLInputElement).value).toBe('Erro ao votar');
  });

  it('pedido com tipo e assunto abre preenchido', () => {
    render(<NovoChamadoHost />);
    act(() => abrirChamado({ type: 'bug', subject: 'Sala travou' }));
    expect((screen.getByLabelText(/Assunto/) as HTMLInputElement).value).toBe('Sala travou');
    expect(screen.getByRole('radio', { name: 'Bug/Erro' }).getAttribute('aria-checked')).toBe('true');
  });

  it('o código do convite não vai no chamado e o contexto respeita o limite', () => {
    expect(telaAtual('/invite/codigo-secreto', 'Portal Tech V&D | Hub')).toBe('/invite');
    expect(comContexto('x'.repeat(100), '/a', 110)).toBe('x'.repeat(100));
  });
});
