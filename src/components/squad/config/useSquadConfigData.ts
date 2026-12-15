'use client';

/** Configuração da squad na store, carregada como o hub faz, mais o que as seções de Configurações precisam. */

import { useEffect, useState } from 'react';
import { useUserContext } from '@/context/UserContext';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import { useJiraSettings } from '@/hooks/useJiraSettings';
import { useSquadStore } from '@/store/useSquadStore';

export function useSquadConfigData() {
  const { squadId } = useActiveSquad();
  const { isLeadership } = useUserContext();
  const { settings: jiraSettings } = useJiraSettings();
  const config = useSquadStore((s) => s.config);
  const issuesSnapshot = useSquadStore((s) => s.issuesSnapshot);
  const fetchSquad = useSquadStore((s) => s.fetchSquad);
  const fetchSquadDetail = useSquadStore((s) => s.fetchSquadDetail);
  const saveSquadConfig = useSquadStore((s) => s.saveSquadConfig);

  useEffect(() => {
    if (!squadId) return;
    fetchSquad(squadId);
    fetchSquadDetail(squadId);
  }, [squadId, fetchSquad, fetchSquadDetail]);

  return { squadId, config, issuesSnapshot, saveSquadConfig, jiraSettings, isLeadership: !!isLeadership };
}

/** Chave que muda a cada "Cancelar"/"Salvar": remonta o formulário da seção a partir do que está salvo. */
export function useResetKey(): [number, () => void] {
  const [key, setKey] = useState(0);
  return [key, () => setKey((k) => k + 1)];
}
