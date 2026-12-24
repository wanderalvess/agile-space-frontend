import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  situacao: vi.fn(), desligar: vi.fn(), testar: vi.fn(), ligarNesteAparelho: vi.fn(), esquecer: vi.fn(), registro: vi.fn(), suporte: vi.fn(),
}));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ session: { id: 'ana' } }) }));
vi.mock('@/lib/push/push-api', () => ({ pushApi: { situacao: h.situacao, desligar: h.desligar, testar: h.testar } }));
vi.mock('@/lib/push/push', () => ({ ligarNesteAparelho: h.ligarNesteAparelho, esquecerRegistro: h.esquecer, lerRegistro: h.registro, suporte: h.suporte }));

import { AparelhosCard } from '../AparelhosCard';

const ap = (id: string, nome: string) => ({ id, nome, criadoEm: '2026-12-20T12:00:00', ultimoEnvio: null, ultimoErro: null });
const sit = (...aparelhos: ReturnType<typeof ap>[]) => ({ disponivel: true, chavePublica: 'K', aparelhos });

beforeEach(() => {
  Object.values(h).forEach((f) => f.mockReset());
  h.suporte.mockReturnValue('ok');
  h.registro.mockReturnValue(null);
  h.situacao.mockResolvedValue(sit());
});

describe('Avisos no aparelho', () => {
  it('servidor sem o recurso: o cartão não aparece', async () => {
    h.situacao.mockResolvedValue({ disponivel: false, chavePublica: null, aparelhos: [] });
    const { container } = render(<AparelhosCard />);
    await waitFor(() => expect(h.situacao).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });

  it('liga, passa a mostrar teste e desligar', async () => {
    h.ligarNesteAparelho.mockImplementation(async () => {
      h.registro.mockReturnValue({ userId: 'ana', id: 'a1', endpoint: 'e' });
      h.situacao.mockResolvedValue(sit(ap('a1', 'Chrome no Windows')));
    });
    render(<AparelhosCard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Receber neste aparelho' }));
    expect(await screen.findByRole('button', { name: 'Enviar teste' })).toBeTruthy();
    expect(h.ligarNesteAparelho).toHaveBeenCalledWith('ana', 'K');
    expect(screen.getByText('Ligado neste aparelho')).toBeTruthy();
  });

  it('iPhone sem instalar: explica e abre o passo a passo', async () => {
    h.suporte.mockReturnValue('instalar-primeiro');
    render(<AparelhosCard />);
    expect(await screen.findByText(/instale o portal na tela de início primeiro/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Receber neste aparelho' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Como instalar o portal' }));
    fireEvent.click(await screen.findByRole('tab', { name: 'iPhone e iPad' }));
    expect(screen.getByText(/Adicionar à Tela de Início/)).toBeTruthy();
  });

  it('tirar outro aparelho pede confirmação e não mexe neste', async () => {
    h.registro.mockReturnValue({ userId: 'ana', id: 'a1', endpoint: 'e' });
    h.situacao.mockResolvedValue(sit(ap('a1', 'Chrome no Windows'), ap('a2', 'Safari no iPhone')));
    render(<AparelhosCard />);
    fireEvent.click(await screen.findByRole('button', { name: /Tirar Safari no iPhone/ }));
    expect(h.desligar).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar aparelho' }));
    await waitFor(() => expect(h.desligar).toHaveBeenCalledWith('a2'));
    expect(h.esquecer).not.toHaveBeenCalled();
  });

  it('falha ao ligar mostra o motivo', async () => {
    h.ligarNesteAparelho.mockRejectedValue(new Error('O navegador bloqueou os avisos deste site.'));
    render(<AparelhosCard />);
    fireEvent.click(await screen.findByRole('button', { name: 'Receber neste aparelho' }));
    expect(await screen.findByText(/bloqueou os avisos/)).toBeTruthy();
  });
});
