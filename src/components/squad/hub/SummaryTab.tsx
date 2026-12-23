'use client';

/**
 * Aba Resumo do hub da squad (era a página /painel + a "Visão geral"): a leitura de 3 segundos do que a squad
 * está entregando agora, com link para o detalhe nas outras abas.
 *
 * Todo número vem de dado real (useSquadDashboardData -> rollup + issues + members). Sem mock: quando a squad
 * ainda não sincronizou, a tela diz isso.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CircleAlert, Clock, CloudDownload } from 'lucide-react';
import { LinkedTeamWelcome } from '@/components/home/LinkedTeamWelcome';
import { Notice } from '@/components/home/Notice';
import { JiraErrorsNotice } from './JiraErrorsNotice';
import { EmptyState, LoadingSkeleton, PageColumns } from '@/components/page';
import { Modal, ModalButton } from '@/components/room-kit';
import { JiraProfieldsImport } from '@/components/jira/JiraProfieldsImport';
import { useToast } from '@/hooks/use-toast';
import { invalidateTeamAvatars, useTeamAvatars } from '@/hooks/useTeamAvatars';
import type { SquadDashboardData } from '@/hooks/useSquadDashboardData';
import { discrepanciasApi } from '@/app/squad/discrepancias-api';
import { staleDiscrepancies, totalDiscrepancies, type DiscrepancyReport } from '@/lib/discrepancias';
import { buildAttention, byUpdatedDesc, isCapacityMissing, sprintStats } from '@/lib/squad-summary';
import { latestSyncAt, mergeTeamPeople } from '@/lib/team-people';
import { NextCeremonyCard } from './NextCeremonyCard';
import { SprintPhotoSection } from './SprintPhotoSection';
import { SprintCard } from './SprintCard';
import { useSquadStore } from '@/store/useSquadStore';
import { cockpitApi } from '@/app/squad/cockpit-api';
import { useJiraReport } from '@/hooks/useJiraReport';
import type { CockpitData } from '@/lib/squad-cockpit';
import { ForaHojeSection } from '@/components/squad/resumo/ForaHojeSection';
import { SummaryPanels } from '@/components/squad/reports/SummaryPanels';
import { AttentionSection, ExploreSection, MovementsSection, TeamSection } from './SummaryAside';
import { SummaryWelcome, type JiraSyncState } from './SummaryWelcome';

const capacityKey = (squadId: string) => `agileSpace_painel_capacityNotice_${squadId}`;

export interface SummaryTabProps {
  data: SquadDashboardData;
  /** Chave de quem lê (e-mail ou id): a agenda do Google é pessoal. */
  userKey: string;
  userEmail?: string;
  userName?: string;
  userRole?: string;
  sync: { syncState: JiraSyncState; syncError: string | null; runJiraSync: () => Promise<void> };
  /** Gerencia o time (mesma regra do roster): vê "Configurar" no aviso de capacidade. */
  canManageTeam: boolean;
  /** Pode abrir a tela de Pessoas (liderança da squad). */
  canOpenPeople: boolean;
  /** Sincronização do cabeçalho em andamento ou sprint histórica em tela: some o convite para sincronizar. */
  canSyncNow: boolean;
  onSyncNow: () => void;
}

export function SummaryTab({
  data,
  userKey,
  userEmail,
  userName,
  userRole,
  sync,
  canManageTeam,
  canOpenPeople,
  canSyncNow,
  onSyncNow,
}: SummaryTabProps) {
  const router = useRouter();
  const { toast } = useToast();
  const { squadId, hasSquad, loading, error, rollup, issues, members, sprintName, viewingPastSprint } = data;
  const { avatarFor, members: rosterMembers } = useTeamAvatars(squadId);
  // Uma única contagem de pessoas: Jira + cadastro do projeto, sem repetir ninguém (ver lib/team-people).
  const people = useMemo(() => mergeTeamPeople(members, rosterMembers), [members, rosterMembers]);

  const [jiraImportOpen, setJiraImportOpen] = useState(false);
  const [dismissedError, setDismissedError] = useState<string | null>(null);
  const [capacityDismissed, setCapacityDismissed] = useState(true);

  // Veredito da sprint: se o servidor não responder, o cartão da sprint segue como sempre (sem erro na tela).
  const jiraDomain = useSquadStore((st) => (st.configSquadId === squadId ? st.config?.jiraDomain : undefined));
  const photoSprintId = useSquadStore((st) => (st.configSquadId === squadId ? st.viewingSprintId ?? st.config?.activeSprintId ?? null : null));
  const projectKey = useSquadStore((st) => (st.configSquadId === squadId ? st.config?.jiraProjectKey ?? squadId : squadId));
  const cockpit = useJiraReport<CockpitData>(squadId ? `${squadId}|cockpit` : null, () => cockpitApi.get(squadId));

  // Itens fora do normal (só liderança): se o servidor não responder, o cartão simplesmente não os cita.
  const discrepancies = useJiraReport<DiscrepancyReport>(squadId && canOpenPeople ? `${squadId}|discrepancias` : null, () => discrepanciasApi.list(squadId));

  const stats = useMemo(() => sprintStats(rollup, issues), [rollup, issues]);
  const movements = useMemo(() => [...issues].sort(byUpdatedDesc).slice(0, 5), [issues]);
  const lastSync = useMemo(() => latestSyncAt(...issues.map((i) => i.syncedAt), rollup?.computedAt), [issues, rollup]);

  const myRole = useMemo(() => {
    const email = (userEmail || '').toLowerCase().trim();
    const name = (userName || '').toLowerCase().trim();
    const me = members.find(
      (m) => (!!email && (m.email || '').toLowerCase().trim() === email) || (!!name && (m.displayName || '').toLowerCase().trim() === name)
    );
    return me?.role || userRole || '';
  }, [members, userEmail, userName, userRole]);

  const hasData = issues.length > 0 || !!rollup;

  // Capacidade: ninguém do time tem hora/dia definida (nem manual, nem calculada) — a sprint até aparece,
  // mas a capacidade sai torta. É um aviso dispensável de propósito: não é tarefa obrigatória de onboarding.
  // Só para a liderança: o servidor não manda as horas do time a quem não lidera, e para essa pessoa faltaria sempre.
  const capacityMissing = useMemo(() => canOpenPeople && isCapacityMissing(members), [canOpenPeople, members]);

  useEffect(() => {
    if (!squadId) return;
    try {
      setCapacityDismissed(localStorage.getItem(capacityKey(squadId)) === '1');
    } catch {
      setCapacityDismissed(false);
    }
  }, [squadId]);

  const dismissCapacity = useCallback(() => {
    setCapacityDismissed(true);
    try {
      localStorage.setItem(capacityKey(squadId), '1');
    } catch {
      /* modo privado / storage bloqueado: some só nesta sessão */
    }
  }, [squadId]);

  const attention = useMemo(
    () =>
      buildAttention({
        overdue: rollup?.overdueIssues ?? 0,
        stale: rollup?.staleIssues ?? 0,
        hasRollup: !!rollup,
        peopleCount: people.length,
        canSync: canSyncNow,
        canOpenPeople,
        discrepancies: discrepancies.data ? totalDiscrepancies(discrepancies.data) : null,
      }),
    [rollup, people.length, canSyncNow, canOpenPeople, discrepancies.data]
  );

  if (!hasSquad) {
    return (
      <EmptyState
        title="Você ainda não está em uma squad"
        description="Entre em um time para ver sprint, board e movimentos aqui."
        actions={
          <ModalButton variant="primary" onClick={() => router.push('/onboarding')}>
            Escolher meu time
          </ModalButton>
        }
      />
    );
  }

  if (loading) return <LoadingSkeleton variant="cards" rows={3} label="Carregando o resumo da squad" />;

  const staleDataVisible = !!error && error !== dismissedError;

  return (
    <div className="flex flex-col gap-5">
      <LinkedTeamWelcome showPainelLink={false} />

      {!hasData ? (
        <>
        <SummaryWelcome
          squadId={squadId}
          syncState={sync.syncState}
          syncError={sync.syncError ?? error}
          myRole={myRole}
          squadMembers={members}
          onRetry={sync.runJiraSync}
          onConnectJira={() => setJiraImportOpen(true)}
        />
          <SummaryPanels squadId={squadId} leadership={canOpenPeople} />
        </>
      ) : (
        <>
          {staleDataVisible && (
            <Notice
              compact
              variant="important"
              icon={CircleAlert}
              title="Alguns dados podem estar defasados:"
              text={error ?? undefined}
              dismissLabel="Dispensar aviso de dados defasados"
              onDismiss={() => setDismissedError(error)}
            />
          )}

          <JiraErrorsNotice squadId={squadId} enabled={canOpenPeople} />

          {capacityMissing && !capacityDismissed && (
            <Notice
              compact
              variant="important"
              icon={Clock}
              title="A capacidade da sprint fica mais precisa com as horas do time."
              text={canManageTeam ? 'Leva 1 minuto e não precisa ser agora.' : 'Quem gerencia o time pode preencher.'}
              action={canManageTeam ? { label: 'Configurar', href: '/squad/pessoas/capacidade' } : undefined}
              dismissLabel="Dispensar aviso de capacidade"
              onDismiss={dismissCapacity}
            />
          )}

          <PageColumns
            asideWidth={400}
            aside={
              <>
                <NextCeremonyCard squadId={squadId} userKey={userKey} />
                {canOpenPeople && !viewingPastSprint && <AttentionSection items={attention} onSync={onSyncNow} />}
                <ForaHojeSection squadId={squadId} />
                <TeamSection people={people} myRole={myRole} avatarFor={avatarFor} canOpenPeople={canOpenPeople} />
                <MovementsSection items={movements} avatarFor={avatarFor} />
                <ExploreSection />
              </>
            }
          >
            {/* Sprint encerrada em tela: só os números dela. Saúde, ações, "o que pede atenção" e Meu painel falam da
                sprint atual, então somem até voltar (a faixa do topo do hub diz isso e tem o botão de voltar). */}
            <SprintCard
              sprintName={sprintName}
              rollup={rollup}
              stats={stats}
              lastSync={lastSync}
              cockpit={viewingPastSprint ? null : cockpit.data}
              jiraDomain={jiraDomain}
              projectKey={projectKey}
              staleServer={viewingPastSprint ? undefined : staleDiscrepancies(discrepancies.data)}
            />
            <SprintPhotoSection squadId={squadId} sprintId={photoSprintId} jiraDomain={jiraDomain} />
            {!viewingPastSprint && <SummaryPanels squadId={squadId} leadership={canOpenPeople} />}
          </PageColumns>
        </>
      )}

      {/* Importação do Jira: disponível sempre, para refazer a prévia (nova foto, pessoas, cargos). */}
      <Modal
        open={jiraImportOpen}
        onOpenChange={setJiraImportOpen}
        size="xl"
        className="sm:max-w-4xl"
        icon={CloudDownload}
        title={`Importar a ${squadId} do Jira`}
        description="Traz projeto, pessoas e papéis do Profields. Nada é gravado até você conferir a prévia."
      >
          <JiraProfieldsImport
            initialProjectKey={squadId}
            onImported={({ project }) => {
              setJiraImportOpen(false);
              toast({ title: `${project.id} importado`, description: 'Pessoas e papéis vieram do Jira.' });
              invalidateTeamAvatars(project.id);
              void sync.runJiraSync();
            }}
          />
      </Modal>
    </div>
  );
}
