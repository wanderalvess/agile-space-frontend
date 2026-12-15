import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SquadWorkflowPhasesDialog } from '@/components/squad/SquadWorkflowPhasesDialog';
import { CeremonySettingsDialog } from '@/components/squad/hub/CeremonySettingsDialog';
import { InlinePanel } from '../../shell/InlinePanel';

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

describe('seções de Configurações: o formulário do diálogo rodando na página', () => {
  it('InlinePanel mostra título, texto de apoio, corpo e ações sem abrir janela', () => {
    render(
      <InlinePanel open onOpenChange={() => {}} title="Fases" description="Apoio" footer={<button>Salvar</button>}>
        <p>corpo</p>
      </InlinePanel>,
    );
    expect(screen.getByRole('heading', { name: 'Fases' })).toBeTruthy();
    expect(screen.getByText('corpo')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('Fases inline: sem janela, e Salvar chama a mesma gravação', () => {
    const onSave = vi.fn(async () => {});
    render(
      <SquadWorkflowPhasesDialog
        inline
        open
        onOpenChange={() => {}}
        squadId="MISSI"
        phases={[{ kind: 'dev', label: 'Codificação', color: 'bg-primary', issueTypes: ['Task'] }]}
        availableIssueTypes={['Task']}
        onSave={onSave}
      />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Salvar fases/ }));
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('Cerimônias inline: sem janela', () => {
    render(
      <CeremonySettingsDialog inline open onOpenChange={() => {}} mode="manual" ceremonies={[]} onSave={vi.fn(async () => {})} />,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByLabelText('Unidade de estimativa')).toBeTruthy();
  });
});
