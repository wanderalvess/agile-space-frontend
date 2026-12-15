'use client';

import { useCallback } from 'react';
import { useUserContext } from '@/context/UserContext';
import { useToast } from '@/hooks/use-toast';
import { getJiraCredentials } from '@/hooks/useJiraSettings';
import { SQUAD_SYNCED_EVENT } from '@/lib/squad-header';
import { useSquadStore } from '@/store/useSquadStore';

/**
 * A ação única de sincronizar com o Jira, a mesma em todas as abas da área (Sincronizar, Atualizar e
 * Sincronizar agora viraram um botão só). Sem token do Jira avisa e chama `onNeedToken`.
 */
export function useSquadSync(squadId: string, opts: { onNeedToken?: () => void; afterSync?: () => void } = {}) {
  const { userProfile } = useUserContext();
  const { toast } = useToast();
  const { onNeedToken, afterSync } = opts;
  const syncSquad = useSquadStore((s) => s.syncSquad);
  const fetchSquadDetail = useSquadStore((s) => s.fetchSquadDetail);
  const fetchMembers = useSquadStore((s) => s.fetchMembers);
  const fetchDailySnapshots = useSquadStore((s) => s.fetchDailySnapshots);

  return useCallback(
    async (forceFull?: boolean) => {
      const userIdentifier = userProfile?.id || userProfile?.email;
      if (!userIdentifier || !squadId) return;

      const creds = await getJiraCredentials(userIdentifier);
      if (!creds || !creds.token) {
        toast({
          title: 'Token do Jira não encontrado',
          description: 'Informe seu token de acesso (PAT) na configuração do Jira antes de sincronizar.',
          variant: 'destructive',
        });
        onNeedToken?.();
        return;
      }

      try {
        await syncSquad(userIdentifier, squadId, forceFull);
        fetchSquadDetail(squadId);
        fetchMembers(squadId, userIdentifier, { email: userProfile?.email, jiraAccountId: userProfile?.jiraAccountId, name: userProfile?.name });
        fetchDailySnapshots(squadId);
        afterSync?.();
        if (typeof window !== 'undefined') window.dispatchEvent(new Event(SQUAD_SYNCED_EVENT));
        toast({ title: 'Sincronizado', description: 'Métricas da squad atualizadas a partir do Jira.' });
      } catch (err: unknown) {
        toast({ title: 'Erro ao sincronizar', description: (err as Error)?.message || 'Tente novamente.', variant: 'destructive' });
      }
    },
    [userProfile?.id, userProfile?.email, userProfile?.jiraAccountId, userProfile?.name, squadId, toast, onNeedToken, afterSync, syncSquad, fetchSquadDetail, fetchMembers, fetchDailySnapshots],
  );
}
