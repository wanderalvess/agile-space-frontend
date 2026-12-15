'use client';

/** Configurações › Fases: a ordem e a cor das fases do cronograma (mesma regra de gravação do diálogo antigo). */

import { useMemo } from 'react';
import { PageHeader } from '@/components/page';
import { SquadWorkflowPhasesDialog } from '@/components/squad/SquadWorkflowPhasesDialog';
import { useToast } from '@/hooks/use-toast';
import type { SquadWorkflowPhase } from '@/lib/types';
import { useResetKey, useSquadConfigData } from './useSquadConfigData';

export function PhasesConfigSection() {
  const { toast } = useToast();
  const { squadId, config, issuesSnapshot, saveSquadConfig } = useSquadConfigData();
  const [resetKey, reset] = useResetKey();
  const availableIssueTypes = useMemo(() => {
    const set = new Set<string>();
    issuesSnapshot.forEach((i) => { if (i.type) set.add(i.type); });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [issuesSnapshot]);
  const phases = useMemo(() => config?.phases || [], [config?.phases]);

  const save = async (next: SquadWorkflowPhase[]) => {
    if (!squadId) return;
    if (!config) {
      toast({ title: 'Configure a squad primeiro', description: 'Defina o projeto e o filtro do Jira em Jira antes de mapear fases.', variant: 'destructive' });
      return;
    }
    try {
      await saveSquadConfig(squadId, { phases: next });
      reset();
      toast({ title: 'Fases salvas', description: 'O cronograma passa a usar essa ordem e cor.' });
    } catch (err: unknown) {
      toast({ title: 'Erro ao salvar fases', description: (err as Error)?.message || 'Tente novamente.', variant: 'destructive' });
    }
  };

  return (
    <>
      <PageHeader title="Fases" />
      {squadId && (
        <SquadWorkflowPhasesDialog
          key={`${squadId}-${config ? 'ok' : 'wait'}-${resetKey}`}
          inline
          open
          onOpenChange={reset}
          squadId={squadId}
          phases={phases}
          availableIssueTypes={availableIssueTypes}
          onSave={save}
        />
      )}
    </>
  );
}
