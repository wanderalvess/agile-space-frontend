// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RefinementNotes, RefinementNotesPanel } from '../RefinementNotes';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe.each([
  ['painel', RefinementNotesPanel],
  ['janela', RefinementNotes],
])('notas de refinamento por tarefa (%s)', (_nome, Notes) => {
  const devField = () => screen.getByLabelText(/Notas técnicas/, { selector: 'textarea' }) as HTMLTextAreaElement;
  const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

  it('trocar de tarefa com o cursor no campo não leva a nota para a próxima', () => {
    const save = vi.fn();
    const { rerender } = render(<Notes activeIssueId="A" devNotes="nota da A" onUpdateNotes={save} />);
    devField().focus();
    expect(document.activeElement).toBe(devField());

    rerender(<Notes activeIssueId="B" devNotes="" onUpdateNotes={save} />);
    expect(devField().value).toBe('');
    wait(2000);
    expect(save).not.toHaveBeenCalled();
  });

  it('o que faltava salvar vai para a tarefa em que foi escrito', () => {
    const save = vi.fn();
    const { rerender } = render(<Notes activeIssueId="A" onUpdateNotes={save} />);
    devField().focus();
    fireEvent.change(devField(), { target: { value: 'nota da A' } });

    rerender(<Notes activeIssueId="B" onUpdateNotes={save} />);
    wait(2000);
    expect(save.mock.calls).toEqual([[{ devNotes: 'nota da A' }, 'A']]);
    expect(devField().value).toBe('');
  });

  it('salva sozinho uma vez, e não repete ao sair', () => {
    const save = vi.fn();
    const { unmount } = render(<Notes activeIssueId="A" onUpdateNotes={save} />);
    fireEvent.change(devField(), { target: { value: 'texto' } });
    wait(1000);
    unmount();
    expect(save.mock.calls).toEqual([[{ devNotes: 'texto' }, 'A']]);
  });

  it('voltar para a tarefa mostra a nota dela', () => {
    const { rerender } = render(<Notes activeIssueId="A" devNotes="nota da A" onUpdateNotes={vi.fn()} />);
    rerender(<Notes activeIssueId="B" devNotes="nota da B" onUpdateNotes={vi.fn()} />);
    expect(devField().value).toBe('nota da B');
    rerender(<Notes activeIssueId="A" devNotes="nota da A" onUpdateNotes={vi.fn()} />);
    expect(devField().value).toBe('nota da A');
  });
});
