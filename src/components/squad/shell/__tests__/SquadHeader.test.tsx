import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/components/shared/ModuleIntegrationDialog', () => ({
  ModuleIntegrationDialog: ({ open }: { open: boolean }) => (open ? <div role="dialog">Integrar Squad</div> : null),
}));

let canImport = false;
const openDialog = vi.fn();
vi.mock('@/components/squad/shell/ImportOtherSquad', () => ({
  useImportOtherSquad: () => ({ canImport, openDialog, dialog: null }),
}));

import { SquadHeader } from '../SquadHeader';

afterEach(cleanup);

const base = { squadName: 'DDWMISSI', syncLabel: 'Sincronizado há 12 h', onSync: vi.fn(), isSyncing: false };

function openMenu() {
  const trigger = screen.getByRole('button', { name: 'Mais ações' });
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
  fireEvent.keyDown(trigger, { key: 'Enter' });
}

describe('cabeçalho da squad', () => {
  it('identidade: nome da squad no h1 e a linha da sprint abaixo', () => {
    render(<SquadHeader {...base} subtitle="Sprint 12 · 01/12 a 14/12 · dia 3 de 10" />);
    expect(screen.getByRole('heading', { level: 1, name: 'DDWMISSI' })).toBeTruthy();
    expect(screen.getByText('Sprint 12 · 01/12 a 14/12 · dia 3 de 10')).toBeTruthy();
  });

  it('um só Sincronizar, com o estado ao lado, e nada de Pessoas, Configurar ou Fases', () => {
    const onSync = vi.fn();
    render(<SquadHeader {...base} onSync={onSync} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sincronizar com o Jira' }));
    expect(onSync).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Sincronizado há 12 h')).toBeTruthy();
    for (const name of ['Pessoas', 'Configurar', 'Fases', 'Atualizar']) expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it('sincronizando mostra o estado e desabilita o botão', () => {
    render(<SquadHeader {...base} isSyncing />);
    expect((screen.getByRole('button', { name: 'Sincronizar com o Jira' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('Sincronizando…')).toBeTruthy();
  });

  it('sprint encerrada desabilita o Sincronizar', () => {
    render(<SquadHeader {...base} syncDisabled syncDisabledHint="Volte para a sprint atual" />);
    expect((screen.getByRole('button', { name: 'Sincronizar com o Jira' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('o seletor de sprint aparece quando a aba o passa', () => {
    render(<SquadHeader {...base} sprintControl={<select aria-label="Escolher a sprint" />} />);
    expect(screen.getByLabelText('Escolher a sprint')).toBeTruthy();
  });

  it('Mais ações: API & MCP sempre, sem Ressincronizar quando não há ação', () => {
    render(<SquadHeader {...base} />);
    openMenu();
    expect(screen.getByRole('menuitem', { name: /API & MCP/ })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: /Ressincronizar a sprint/ })).toBeNull();
  });

  it('Mais ações: Ressincronizar aparece quando há ação (liderança em sprint encerrada)', () => {
    const onResync = vi.fn();
    render(<SquadHeader {...base} onResync={onResync} />);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Ressincronizar a sprint/ }));
    expect(onResync).toHaveBeenCalled();
  });

  it('API & MCP abre o diálogo de integração', () => {
    render(<SquadHeader {...base} />);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /API & MCP/ }));
    expect(screen.getByRole('dialog').textContent).toContain('Integrar Squad');
  });

  it('quem não lidera tem "Conectar o meu Jira" no menu', () => {
    const onConnect = vi.fn();
    render(<SquadHeader {...base} onConnectJira={onConnect} />);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Conectar o meu Jira/ }));
    expect(onConnect).toHaveBeenCalled();
  });

  it('Agile Master, People Lead e admin têm "Importar outra squad do Jira" no menu', () => {
    canImport = true;
    render(<SquadHeader {...base} />);
    openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: /Importar outra squad do Jira/ }));
    expect(openDialog).toHaveBeenCalled();
    canImport = false;
  });

  it('quem não pode importar não vê o item', () => {
    canImport = false;
    render(<SquadHeader {...base} />);
    openMenu();
    expect(screen.queryByRole('menuitem', { name: /Importar outra squad do Jira/ })).toBeNull();
  });
});
