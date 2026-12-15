'use client';

/** Configurações › Cerimônias: a fonte do card "Próxima cerimônia" e a unidade de estimativa. */

import { PageHeader } from '@/components/page';
import { CeremonySettingsDialog } from '@/components/squad/hub/CeremonySettingsDialog';
import { LoadingSkeleton } from '@/components/page/States';
import { useUserContext } from '@/context/UserContext';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import { useNextCeremony } from '@/hooks/useNextCeremony';
import { useResetKey } from './useSquadConfigData';

export function CeremoniesConfigSection() {
  const { squadId } = useActiveSquad();
  const { userProfile } = useUserContext();
  const [resetKey, reset] = useResetKey();
  const { mode, manualCeremonies, estimationUnit, saveConfig, isLoadingConfig } = useNextCeremony(squadId, userProfile?.email || userProfile?.id || '');
  return (
    <>
      <PageHeader title="Cerimônias" />
      {!squadId || isLoadingConfig ? (
        <LoadingSkeleton variant="cards" rows={1} label="Carregando as cerimônias" />
      ) : (
        <CeremonySettingsDialog
          key={`${squadId}-${resetKey}`}
          inline
          open
          onOpenChange={reset}
          mode={mode || 'google_calendar'}
          ceremonies={manualCeremonies}
          estimationUnit={estimationUnit}
          onSave={saveConfig}
        />
      )}
    </>
  );
}
