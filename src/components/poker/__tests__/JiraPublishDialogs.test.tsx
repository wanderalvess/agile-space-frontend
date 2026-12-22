import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Issue } from '@/lib/types';
import type { JiraPublishPreview } from '@/app/room/jira-publish-api';

const api = vi.hoisted(() => ({ preview: vi.fn(), submit: vi.fn() }));
vi.mock('@/app/room/jira-publish-api', () => ({ jiraPublishApi: api }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { JiraPublishDialog } from '../JiraPublishDialog';
import { JiraBatchPublishDialog } from '../JiraBatchPublishDialog';
import { DecisionBar } from '../DecisionPanel';

const issue = (id: string) => ({ id, key: id, title: `Tarefa ${id}`, status: 'completed', type: 'dev', estimatedPoints: '4' }) as Issue;
const preview = (id: string, hours = 4) => ({
  roomId: 'r', issueId: id, squadId: 's', projectKey: 'P', parentKey: id, currentSummary: 't', hoursDeck: true, warnings: [],
  steps: [{ index: 0, kind: 'CREATE_SUBTASK', issueType: 'Sub', summary: `Dev ${id}`, estimateHours: hours, role: 'DEV' }],
}) as unknown as JiraPublishPreview;

beforeEach(() => { api.preview.mockReset(); api.submit.mockReset(); });
afterEach(cleanup);

const sendButton = () => screen.getByRole('button', { name: /^Enviar/ }) as HTMLButtonElement;

describe('envio de uma tarefa ao Jira', () => {
  it('trocar de tarefa não deixa enviar o rascunho da anterior, nem com resposta atrasada', async () => {
    const pending: Record<string, (p: JiraPublishPreview) => void> = {};
    api.preview.mockImplementation((_r: string, id: string) => new Promise(res => { pending[id] = res; }));
    const ui = (id: string) => <JiraPublishDialog roomId="r" issue={issue(id)} open onOpenChange={() => {}} />;
    const { rerender } = render(ui('A-1'));
    await act(async () => pending['A-1'](preview('A-1')));
    expect(sendButton().disabled).toBe(false);

    rerender(ui('B-2'));
    expect(sendButton().disabled).toBe(true);
    expect(screen.queryByDisplayValue('Dev A-1')).toBeNull();

    rerender(ui('C-3'));
    await act(async () => pending['C-3'](preview('C-3')));
    await act(async () => pending['B-2'](preview('B-2')));
    expect(screen.getByDisplayValue('Dev C-3')).toBeTruthy();
    expect(screen.queryByDisplayValue('Dev B-2')).toBeNull();
  });

  it('digitar 1,5 tecla a tecla envia 1,5 hora', async () => {
    api.preview.mockResolvedValue(preview('A-1'));
    api.submit.mockResolvedValue({ id: 'j', status: 'DONE', parentKey: 'A-1', steps: [] });
    render(<JiraPublishDialog roomId="r" issue={issue('A-1')} open onOpenChange={() => {}} />);
    const hours = await screen.findByLabelText('Horas da sub-tarefa Dev A-1') as HTMLInputElement;
    for (const text of ['1', '1,', '1,5']) {
      fireEvent.change(hours, { target: { value: text } });
      expect(hours.value).toBe(text);
    }
    fireEvent.blur(hours);
    await act(async () => { fireEvent.click(sendButton()); });
    expect(api.submit.mock.calls[0][2][0].estimateHours).toBe(1.5);
  });
});

describe('envio de várias tarefas', () => {
  const list = [issue('A-1')];
  const ui = (open: boolean) => <JiraBatchPublishDialog roomId="r" issues={list} open={open} onOpenChange={() => {}} jobs={[]} onRetry={() => {}} />;

  it('reabrir busca a prévia de novo, com as horas atuais', async () => {
    api.preview.mockResolvedValueOnce(preview('A-1', 4)).mockResolvedValueOnce(preview('A-1', 9));
    const { rerender } = render(ui(true));
    expect(await screen.findByDisplayValue('4')).toBeTruthy();
    rerender(ui(false));
    rerender(ui(true));
    expect(await screen.findByDisplayValue('9')).toBeTruthy();
  });

  it('prévia que falhou pode ser montada de novo', async () => {
    api.preview.mockRejectedValueOnce(new Error('Jira fora do ar')).mockResolvedValueOnce(preview('A-1'));
    render(ui(true));
    fireEvent.click(await screen.findByRole('button', { name: 'Montar a prévia de novo' }));
    expect(await screen.findByDisplayValue('Dev A-1')).toBeTruthy();
    await waitFor(() => expect(sendButton().disabled).toBe(false));
  });
});

describe('nota de decisão', () => {
  it('sair do campo sem mudar o texto não grava a sala', () => {
    const onSave = vi.fn();
    render(<DecisionBar deck="hours" canDecide adjusted={{}} onAdjust={() => {}} presentCategories={[]} onClear={() => {}}
      summary={{ activeRoles: [], byRole: {} } as never} decisionNote={{ key: 'a', value: 'risco', onSave }} />);
    const field = screen.getByLabelText('Nota de decisão');
    fireEvent.blur(field);
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: 'risco alto' } });
    fireEvent.blur(field);
    expect(onSave).toHaveBeenCalledWith('risco alto');
  });
});
