'use client';

/** Configurações › Jira: a conexão e o projeto da squad (o formulário de "Configurar a squad") e, abaixo, a fila de envios. */

import JiraEnviosPage from '@/app/envios-jira/page';
import { PageHeader } from '@/components/page';
import { SquadConfigDialog } from '@/components/squad/hub/SquadConfigDialog';
import { useResetKey, useSquadConfigData } from './useSquadConfigData';

export function JiraConfigSection() {
  const { squadId, config, saveSquadConfig, jiraSettings, isLeadership } = useSquadConfigData();
  const [resetKey, reset] = useResetKey();
  return (
    <>
      <PageHeader title="Jira" />
      {squadId && (
        <SquadConfigDialog
          key={`${squadId}-${config?.jiraProjectKey ?? ''}-${resetKey}`}
          inline
          open
          onOpenChange={reset}
          squadId={squadId}
          config={config}
          isLeadership={isLeadership}
          jiraSettings={jiraSettings}
          saveSquadConfig={saveSquadConfig}
        />
      )}
      <JiraEnviosPage />
    </>
  );
}
