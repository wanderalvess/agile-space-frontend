import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
let next: () => Promise<unknown> = async () => ({ jobs: [] });
const squadQueue = {
  mockResolvedValue: (v: unknown) => { next = async () => v; },
  fail: () => { next = () => new Promise((_, reject) => reject(new Error('x'))); },
  mockReset: () => { calls.length = 0; next = async () => ({ jobs: [] }); },
  mockClear: () => { calls.length = 0; },
};
vi.mock('@/app/room/jira-publish-api', () => ({ jiraPublishApi: { squadQueue: (id: string) => { calls.push(id); return next(); } } }));

import { JiraErrorsNotice, jiraErrorsText } from '../JiraErrorsNotice';

const job = (status: string) => ({ id: status + Math.random(), status, stale: false });

describe('aviso de envios com erro no Resumo', () => {
  beforeEach(() => squadQueue.mockReset());

  it('texto no singular e no plural', () => {
    expect(jiraErrorsText(1)).toBe('1 envio ao Jira deu erro.');
    expect(jiraErrorsText(3)).toBe('3 envios ao Jira deram erro.');
  });

  it('com erro na fila, avisa e aponta para Configurações › Jira', async () => {
    squadQueue.mockResolvedValue({ jobs: [job('ERROR'), job('ERROR'), job('DONE')] });
    render(<JiraErrorsNotice squadId="MISSI" enabled />);
    expect(await screen.findByText('2 envios ao Jira deram erro.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Configurações › Jira/ }).getAttribute('href')).toBe('/squad/configuracoes/jira');
  });

  it('sem erro, ou sem ser liderança, não aparece nem consulta a fila', async () => {
    squadQueue.mockResolvedValue({ jobs: [job('DONE')] });
    const { container, rerender } = render(<JiraErrorsNotice squadId="MISSI" enabled />);
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(container.textContent).toBe('');
    squadQueue.mockClear();
    rerender(<JiraErrorsNotice squadId="MISSI" enabled={false} />);
    expect(calls.length).toBe(0);
  });

  it('falha ao consultar a fila não mostra nada', async () => {
    squadQueue.fail();
    const { container } = render(<JiraErrorsNotice squadId="MISSI" enabled />);
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(container.textContent).toBe('');
  });
});
