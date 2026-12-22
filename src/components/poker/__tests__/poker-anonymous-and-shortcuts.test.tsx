import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Issue, Participant, VotingRound } from '@/lib/types';

const { toast, semanticSearch } = vi.hoisted(() => ({ toast: vi.fn(), semanticSearch: vi.fn(async () => ({ results: [], documents: [] })) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ session: { id: 'd1' } }) }));
vi.mock('@/hooks/useTdnSettings', () => ({ useTdnSettings: () => ({ settings: {} }) }));
vi.mock('@/app/knowledge/api', () => ({ knowledgeApi: { semanticSearch } }));

import { Controls } from '../Controls';
import { PokerChat } from '../PokerChat';
import { QueueBulkModal } from '../QueueBulkModal';
import { RoundCenter } from '../Results';
import { RoundReportDialog } from '../RoundReportDialog';
import { summarizeRound } from '@/lib/poker-results';

beforeAll(() => {
  window.matchMedia = window.matchMedia || ((query: string) => ({
    matches: false, media: query, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }) as unknown as MediaQueryList);
  window.ResizeObserver = window.ResizeObserver || (class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver);
  Element.prototype.scrollIntoView = Element.prototype.scrollIntoView || (() => {});
});
afterEach(() => { cleanup(); toast.mockClear(); semanticSearch.mockClear(); });

const ana = { id: 'd1', nickname: 'Ana', role: 'dev', globalRole: 'Developer' } as unknown as Participant;
const round = {
  id: 'r1', topic: 'Login', issueId: 'i1', deckType: 'hours', timestamp: '2026-12-01T10:00:00Z',
  stats: { avg: '8', min: '8', max: '8', consensus: true },
  votes: [
    { id: 'v1', participantId: 'd1', value: '8' },
    { id: 'v2', participantId: 'gone', value: '8', participantNickname: 'Bruno', participantGlobalRole: 'QA', participantRole: 'qa' },
  ],
} as unknown as VotingRound;

describe('relatório da rodada', () => {
  const copy = async () => {
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    fireEvent.click(screen.getByRole('button', { name: /Copiar relatório/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    return writeText.mock.calls[0][0];
  };

  it('mostra e copia também quem já saiu da sala', async () => {
    render(<RoundReportDialog round={round} onClose={() => {}} participants={[ana]} />);
    expect(screen.getByText('Bruno')).toBeTruthy();
    expect(await copy()).toContain('Bruno (');
  });

  it('com revelação anônima não mostra nem copia nomes', async () => {
    render(<RoundReportDialog round={round} onClose={() => {}} participants={[ana]} anonymous />);
    expect(screen.queryByText('Ana')).toBeNull();
    expect(screen.queryByText('Bruno')).toBeNull();
    const text = await copy();
    expect(text).not.toMatch(/Ana|Bruno/);
    expect(text).toContain('8, 8');
  });
});

describe('resultado sem estimativa', () => {
  it('só "?" não aparece como N/Ah', () => {
    const summary = summarizeRound([{ participantId: 'd1', value: '?' }] as never, [ana], 'hours', {});
    const { container } = render(<RoundCenter summary={summary} deck="hours" />);
    expect(container.textContent).not.toContain('N/A');
    expect(container.textContent).toContain('Sem estimativa');
  });
});

describe('atalhos do baralho', () => {
  const setup = () => {
    const onVote = vi.fn();
    render(<><Controls deck="fibonacci" onVote={onVote} currentUserVote={null} votesRevealed={false} currentUser={ana} /><div role="menu" data-state="closed"><button>item</button></div></>);
    return onVote;
  };
  it('tecla vota, mas não com repetição nem dentro de um menu', () => {
    const onVote = setup();
    fireEvent.keyDown(window, { key: '5', repeat: true });
    fireEvent.keyDown(screen.getByText('item'), { key: '5', bubbles: true });
    expect(onVote).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: '5' });
    expect(onVote).toHaveBeenCalledTimes(1);
  });
});

describe('importação em lote', () => {
  it('só avisa e fecha depois que a sala gravou', async () => {
    let fail = true;
    const onImport = vi.fn(async () => { if (fail) throw new Error('409'); return 1; });
    const onOpenChange = vi.fn();
    render(<QueueBulkModal open onOpenChange={onOpenChange} issues={[]} onImport={onImport} />);
    fireEvent.change(document.querySelector('textarea')!, { target: { value: 'Tarefa nova' } });
    fireEvent.click(screen.getByRole('button', { name: /Revisar|Analisar|Continuar|Pré/ }));
    const go = () => fireEvent.click(screen.getByRole('button', { name: /^(Importar|Adicionar)/ }));
    go();
    await waitFor(() => expect(onImport).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(toast).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
    fail = false;
    go();
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Importado!' })));
  });
});

describe('base de conhecimento', () => {
  const issue = (title: string) => ({ id: title, title }) as unknown as Issue;
  it('a saudação acompanha a tarefa e a busca leva a tarefa só com o interruptor ligado', async () => {
    const view = render(<PokerChat isOpen onClose={() => {}} activeIssue={issue('Login')} />);
    expect(screen.getByText('Login', { selector: 'strong' })).toBeTruthy();
    view.rerender(<PokerChat isOpen onClose={() => {}} activeIssue={issue('Pagamento')} />);
    expect(screen.getByText('Pagamento', { selector: 'strong' })).toBeTruthy();
    const ask = (q: string) => {
      fireEvent.change(screen.getByPlaceholderText(/Pergunte algo/), { target: { value: q } });
      fireEvent.click(screen.getByRole('button', { name: 'Enviar pergunta' }));
    };
    ask('api');
    await waitFor(() => expect(semanticSearch).toHaveBeenCalledWith('api (tarefa: Pagamento)', 10));
    fireEvent.click(screen.getByRole('switch', { name: /tarefa em votação/i }));
    await waitFor(() => { ask('tabela'); expect(semanticSearch).toHaveBeenLastCalledWith('tabela', 10); });
  });
});
