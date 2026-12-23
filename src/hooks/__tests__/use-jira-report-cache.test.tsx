import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useJiraReport } from '../useJiraReport';

function View({ k, loader }: { k: string; loader: () => Promise<string> }) {
  const r = useJiraReport(k, loader);
  return <p>{r.loading ? 'carregando' : r.data ?? r.error}</p>;
}

afterEach(() => vi.useRealTimers());

describe('useJiraReport: voltar à tela não esvazia', () => {
  it('ao montar de novo mostra na hora o último resultado, sem ir ao servidor se é recente', async () => {
    const loader = vi.fn(async () => 'relatório 1');
    const first = render(<View k="r1" loader={loader} />);
    expect(await screen.findByText('relatório 1')).toBeTruthy();
    first.unmount();
    render(<View k="r1" loader={loader} />);
    expect(screen.getByText('relatório 1')).toBeTruthy();
    expect(screen.queryByText('carregando')).toBeNull();
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('resultado antigo aparece na hora e é trocado pelo novo quando chega', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const loader = vi.fn().mockResolvedValueOnce('versão velha').mockResolvedValueOnce('versão nova');
    const first = render(<View k="r2" loader={loader} />);
    expect(await screen.findByText('versão velha')).toBeTruthy();
    first.unmount();
    act(() => { vi.advanceTimersByTime(61_000); });
    render(<View k="r2" loader={loader} />);
    expect(screen.getByText('versão velha')).toBeTruthy();
    expect(await screen.findByText('versão nova')).toBeTruthy();
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('se a atualização por trás falhar, a tela fica com o resultado antigo', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const loader = vi.fn().mockResolvedValueOnce('bom').mockRejectedValueOnce(new Error('Jira fora'));
    const first = render(<View k="r3" loader={loader} />);
    expect(await screen.findByText('bom')).toBeTruthy();
    first.unmount();
    act(() => { vi.advanceTimersByTime(61_000); });
    render(<View k="r3" loader={loader} />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByText('bom')).toBeTruthy();
    expect(screen.queryByText('Jira fora')).toBeNull();
  });
});

describe('useJiraReport: depois de sincronizar', () => {
  it('relê o que está na tela sem esvaziar, e o que estava guardado de outra tela', async () => {
    const loader = vi.fn().mockResolvedValueOnce('antes').mockResolvedValue('depois');
    const outra = vi.fn().mockResolvedValueOnce('outra antes').mockResolvedValue('outra depois');
    render(<View k="s2" loader={outra} />).unmount();
    await act(async () => { await Promise.resolve(); });
    render(<View k="s1" loader={loader} />);
    expect(await screen.findByText('antes')).toBeTruthy();
    act(() => { window.dispatchEvent(new Event('squad:synced')); });
    expect(screen.queryByText('carregando')).toBeNull();
    expect(await screen.findByText('depois')).toBeTruthy();
    render(<View k="s2" loader={outra} />);
    expect(await screen.findByText('outra depois')).toBeTruthy();
  });
});
