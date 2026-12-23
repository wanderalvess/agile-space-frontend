'use client';

/**
 * Hub da squad: Resumo (`/squad`), Quadro (`/squad/quadro`), Cronograma (`/squad/cronograma`) e Métricas
 * (`/squad/metricas`, por perguntas: `?pergunta=`). Cada rota monta este hub com a sua aba; o
 * estado da squad é carregado aqui. O Resumo é o antigo /painel. As abas de área ficam na `SquadShell`.
 *
 * O nome da squad aparece uma vez, no seletor do cabeçalho do portal; aqui o título é "Squad".
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import { EmptyState, LoadingSkeleton } from '@/components/page';
import { ModalButton, SelectField } from '@/components/room-kit';
import { useSquadSync } from '@/components/squad/shell/useSquadSync';
import { SquadShell } from '@/components/squad/shell/SquadShell';
import { useCanManageTeam } from '@/components/roster/hooks/useRosterData';
import { useUserContext } from '@/context/UserContext';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import { useToast } from '@/hooks/use-toast';
import { useJiraSettings } from '@/hooks/useJiraSettings';
import { useSquadDashboardData } from '@/hooks/useSquadDashboardData';
import {
  CURRENT_SPRINT,
  buildSprintChoices,
  resolveHubLocation,
  selectedSprintValue,
  sprintSelectorVisible,
  type HubTab,
} from '@/lib/squad-hub';
import { sprintHeaderLine, syncedLabel } from '@/lib/squad-header';
import { formatShortDate, sprintDays } from '@/lib/squad-metrics';
import { latestSyncAt } from '@/lib/team-people';
import { useSquadStore } from '@/store/useSquadStore';
import { MetricsTab } from './MetricsTab';
import { useOpenProfile } from '@/components/profile/open-profile';
import { PastSprintBanner } from './PastSprintBanner';
import { SquadConfigDialog } from './SquadConfigDialog';
import { SummaryTab } from './SummaryTab';
import { useSummarySync } from './useSummarySync';

const SquadScrumBoard = dynamic(() => import('@/components/squad/SquadScrumBoard').then((m) => m.SquadScrumBoard), {
  ssr: false,
  loading: () => <LoadingSkeleton variant="cards" rows={3} label="Carregando o quadro" />,
});
const CronogramaView = dynamic(() => import('@/components/squad/cronograma/CronogramaView').then((m) => m.CronogramaView), {
  ssr: false,
  loading: () => <LoadingSkeleton variant="table" label="Carregando o cronograma" />,
});

export function SquadHub({ tab }: { tab: HubTab }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { userProfile, isInitializing, isLeadership: isSquadLead } = useUserContext();
  const { toast } = useToast();
  const { squadName: activeSquadName } = useActiveSquad();

  const location = resolveHubLocation(tab, searchParams.get('view'), searchParams.get('pergunta'));

  const {
    config, configSquadId, rollup, myClaim,
    viewingSprintId, viewedRollup, isForceResyncingSprint,
    isSyncing,
    fetchSquad, fetchSquadDetail, fetchMembers, fetchMyIssues, fetchDailySnapshots,
    saveSquadConfig, selectSprint, forceResyncSprint, reset: resetSquadStore,
  } = useSquadStore();

  const rawSquadId = userProfile?.squadId || '';
  const hasSquad = !!rawSquadId && rawSquadId !== 'Sem Time';
  const squadId = hasSquad ? rawSquadId : '';
  const role = userProfile?.role as string | undefined;
  // Liderança da squad ativa: a regra única do UserContext (bandeira do vínculo no servidor). Configurar, ver dado
  // nominal e abrir Pessoas seguem a mesma regra; o que só gestor da equipe faz vem de useCanManageTeam (servidor).
  const isLeadership = !!isSquadLead;
  const isLeadershipViewer = isLeadership;
  const isPeopleAdmin = isLeadership;
  const { canManageTeam } = useCanManageTeam(squadId);

  const { settings: jiraSettings, loading: jiraSettingsLoading } = useJiraSettings();
  // Enquanto as credenciais carregam, não afirma que o Jira está desconectado.
  const jiraConnected = jiraSettingsLoading || !!jiraSettings?.token;

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const openProfile = useOpenProfile();
  // Sem o token pessoal, o caminho é o perfil (linha do Jira aberta), para qualquer papel: é lá que o token se informa.
  // Com token, a liderança revisa a squad em Configurações › Jira; quem não lidera vê a janela com o que a liderança definiu.
  const connectMyJira = () => openProfile('jira');
  const openJiraSettings = () => {
    if (!jiraSettingsLoading && !jiraSettings?.token) return connectMyJira();
    if (isLeadership) router.push('/squad/configuracoes/jira');
    else setIsSettingsOpen(true);
  };

  // Dados do Resumo (placar, issues, time). A mesma sprint em foco vale para o hub inteiro (ver o seletor).
  const data = useSquadDashboardData();
  const summarySync = useSummarySync(data, tab === 'resumo');

  // ── Dados da squad na store (Quadro, Cronograma, Métricas) ──
  // Squad cuja configuração não pôde ser lida: o Quadro ainda abre, mas não grava nada por conta própria.
  const [configFailedFor, setConfigFailedFor] = useState('');
  const configReady = !!squadId && configSquadId === squadId;
  const prevSquadIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!squadId) return;
    if (prevSquadIdRef.current && prevSquadIdRef.current !== squadId) resetSquadStore();
    prevSquadIdRef.current = squadId;
    setConfigFailedFor('');
    void fetchSquad(squadId).then((ok) => { if (ok === false) setConfigFailedFor(squadId); });
  }, [squadId, fetchSquad, resetSquadStore]);

  useEffect(() => {
    if (squadId) fetchSquadDetail(squadId);
  }, [squadId, fetchSquadDetail]);

  useEffect(() => {
    const userIdentifier = userProfile?.id || userProfile?.email;
    if (userIdentifier && squadId) {
      fetchMembers(squadId, userIdentifier, { email: userProfile?.email, jiraAccountId: userProfile?.jiraAccountId, name: userProfile?.name });
    }
  }, [userProfile?.id, userProfile?.email, userProfile?.jiraAccountId, userProfile?.name, squadId, fetchMembers]);

  useEffect(() => {
    if (squadId && myClaim?.jiraAccountId) fetchMyIssues(squadId, myClaim.jiraAccountId);
  }, [squadId, myClaim?.jiraAccountId, fetchMyIssues]);

  useEffect(() => {
    if (squadId) fetchDailySnapshots(squadId);
  }, [squadId, fetchDailySnapshots]);

  // ── Sprint em foco (um seletor só, no cabeçalho) ──
  const sprintChoices = useMemo(
    () =>
      buildSprintChoices({
        currentLabel: config?.activeSprintId ? `Sprint ativa (${config.activeSprintId})` : 'Sprint atual (ao vivo)',
        history: config?.sprintHistory ?? [],
        formatDate: formatShortDate,
        issueSprints: data.sprintOptions.slice(1),
      }),
    [config?.activeSprintId, config?.sprintHistory, data.sprintOptions]
  );
  const hasHistory = (config?.sprintHistory?.length ?? 0) > 0;
  // A escolha de uma sprint encerrada vale para o hub inteiro, inclusive nas abas sem seletor (onde o estado do Resumo
  // recomeça): o nome e as datas mostrados vêm do que está mesmo em tela, não da sprint atual.
  const viewedHistory = viewingSprintId ? (config?.sprintHistory ?? []).find((h) => h.sprintId === viewingSprintId) : undefined;
  const shownRollup = viewingSprintId ? viewedRollup ?? data.rollup : data.rollup;
  const shownSprintName = viewingSprintId
    ? viewedRollup?.sprintName || viewedHistory?.sprintName || `Sprint ${viewingSprintId}`
    : data.sprintName;
  const showSprintSelector = sprintChoices.length > 0 && sprintSelectorVisible(location) && (hasHistory || tab === 'resumo');
  const sprintValue = selectedSprintValue(sprintChoices, viewingSprintId, data.selectedSprint);

  const handleSelectSprint = async (value: string) => {
    const sprintId = value === CURRENT_SPRINT ? null : value;
    data.setSelectedSprint(sprintId ?? 'current');
    if (!hasHistory) return;
    try {
      await selectSprint(squadId, sprintId, { isLeadershipViewer, myClaimedAssigneeId: myClaim?.jiraAccountId });
    } catch (err: unknown) {
      toast({ title: 'Não foi possível abrir a sprint', description: (err as Error)?.message || 'Tente novamente.', variant: 'destructive' });
      data.setSelectedSprint('current');
      await selectSprint(squadId, null, { isLeadershipViewer, myClaimedAssigneeId: myClaim?.jiraAccountId }).catch(() => {});
    }
  };

  // ── Ações do cabeçalho ──
  // A mesma ação de sincronizar serve ao botão do cabeçalho, ao Resumo e ao Cronograma.
  const refreshData = data.refresh;
  const handleSync = useSquadSync(squadId, {
    onNeedToken: connectMyJira,
    afterSync: () => { void refreshData(); },
  });

  const handleResyncSprint = async () => {
    const userIdentifier = userProfile?.id || userProfile?.email;
    if (!userIdentifier || !squadId || !viewingSprintId) return;
    try {
      await forceResyncSprint(userIdentifier, squadId, viewingSprintId);
      void data.refresh();
      toast({ title: 'Sprint ressincronizada', description: 'Os números desta sprint foram refeitos a partir do Jira.' });
    } catch (err: unknown) {
      toast({ title: 'Erro ao ressincronizar', description: (err as Error)?.message || 'Tente novamente.', variant: 'destructive' });
    }
  };

  // ── Cabeçalho da página ──
  const dataSyncedAt = latestSyncAt(config?.lastSyncAt, rollup?.computedAt);
  const subtitle = hasSquad
    ? sprintHeaderLine({
        sprintName: shownRollup?.sprintName || (viewingSprintId ? shownSprintName : config?.activeSprintId ? `Sprint ${config.activeSprintId}` : ''),
        start: shownRollup?.extraMetrics?.activeSprintStart as string | undefined,
        end: shownRollup?.extraMetrics?.activeSprintEnd as string | undefined,
        days: sprintDays(shownRollup),
      })
    : undefined;

  const sprintControl = showSprintSelector ? (
    <SelectField
      value={sprintValue}
      onChange={handleSelectSprint}
      options={sprintChoices}
      aria-label="Escolher a sprint"
      className="h-9 w-44 sm:w-56"
    />
  ) : undefined;

  const header = {
    squadName: activeSquadName,
    subtitle,
    sprintControl,
    syncLabel: syncedLabel(dataSyncedAt || null),
    onSync: () => void handleSync(),
    isSyncing,
    syncDisabled: viewingSprintId !== null,
    syncDisabledHint: 'Volte para a sprint atual para sincronizar',
    onResync: viewingSprintId && isLeadership ? () => void handleResyncSprint() : undefined,
    isResyncing: isForceResyncingSprint,
    onConnectJira: connectMyJira,
  };

  return (
    <SquadShell area={tab} header={header} hideTabs={isInitializing || !hasSquad}>

      {isInitializing ? (
        <LoadingSkeleton variant="cards" rows={3} label="Carregando a squad" />
      ) : !hasSquad ? (
        <EmptyState
          title="Você ainda não está em uma squad"
          description="Entre em um time para ver sprint, quadro, cronograma e métricas aqui."
          actions={
            <ModalButton variant="primary" onClick={() => router.push('/onboarding')}>
              Escolher meu time
            </ModalButton>
          }
        />
      ) : (
        <>
          <div className="flex flex-col gap-5 animate-in fade-in duration-300 motion-reduce:animate-none">
            {(data.viewingPastSprint || viewingSprintId !== null) && (
              <PastSprintBanner tab={tab} sprintName={shownSprintName} onBack={() => void handleSelectSprint(CURRENT_SPRINT)} />
            )}
            {tab === 'resumo' && (
              <SummaryTab
                data={data}
                userKey={userProfile?.email || userProfile?.id || ''}
                userEmail={userProfile?.email}
                userName={userProfile?.name}
                userRole={role}
                sync={summarySync}
                canManageTeam={canManageTeam && isPeopleAdmin}
                canOpenPeople={isPeopleAdmin}
                canSyncNow={viewingSprintId === null && !isSyncing}
                onSyncNow={() => handleSync()}
              />
            )}

            {/* Espera a configuração desta squad: sem ela o Quadro acharia que não há quadro escolhido. */}
            {tab === 'quadro' && !configReady && configFailedFor !== squadId && (
              <LoadingSkeleton variant="cards" rows={3} label="Carregando o quadro" />
            )}
            {tab === 'quadro' && (configReady || configFailedFor === squadId) && (
              <SquadScrumBoard
                key={squadId}
                squadId={squadId}
                jiraProjectKey={config?.jiraProjectKey || squadId}
                rapidViewId={config?.rapidViewId || ''}
                rememberBoard={configReady}
                jiraDomain={config?.jiraDomain || jiraSettings?.domain || ''}
                onOpenSettings={openJiraSettings}
              />
            )}

            {tab === 'cronograma' && (
              <CronogramaView
                squadId={squadId}
                jiraConnected={jiraConnected}
                onConnectJira={connectMyJira}
                onSync={() => handleSync()}
                canConfigure={isLeadership}
              />
            )}

            {tab === 'metricas' && (
              <MetricsTab
                question={location.question}
                squadId={squadId}
                onOpenSettings={openJiraSettings}
              />
            )}

          </div>
        </>
      )}

      <SquadConfigDialog
        open={isSettingsOpen}
        onOpenChange={setIsSettingsOpen}
        squadId={squadId}
        config={config}
        isLeadership={isLeadership}
        jiraSettings={jiraSettings}
        saveSquadConfig={saveSquadConfig}
      />
    </SquadShell>
  );
}
