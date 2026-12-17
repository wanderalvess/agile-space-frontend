'use client';

/**
 * Seções de Configurações e de Pessoas que ainda não têm tela própria: cada uma mostra o componente atual
 * (o diálogo, aberto por um botão) ou um aviso de "em construção" com o caminho da tela que existe hoje.
 * Nada aqui inventa função: só reaproveita o que o hub já abre por diálogo.
 */

import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { PageHeader } from '@/components/page';
import { SquadWorkflowPhasesDialog } from '@/components/squad/SquadWorkflowPhasesDialog';
import { CeremonySettingsDialog } from '@/components/squad/hub/CeremonySettingsDialog';
import { SquadConfigDialog } from '@/components/squad/hub/SquadConfigDialog';
import { ModalButton } from '@/components/room-kit';
import { Card } from '@/components/ui/card';
import { useUserContext } from '@/context/UserContext';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import { useJiraSettings } from '@/hooks/useJiraSettings';
import { useNextCeremony } from '@/hooks/useNextCeremony';
import { useToast } from '@/hooks/use-toast';
import type { SquadWorkflowPhase } from '@/lib/types';
import { useSquadStore } from '@/store/useSquadStore';
import JiraEnviosPage from '@/app/envios-jira/page';
import { ChatSettings } from '@/app/acompanhamento/ChatSettings';
import { useSquadChat } from '@/app/acompanhamento/useSquadChat';

/** Aviso de seção ainda não construída, com o caminho para o que existe hoje. */
export function SectionNotice({ title, children, href, linkLabel }: { title: string; children: ReactNode; href?: string; linkLabel?: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Card className="flex flex-col gap-2 p-6 text-sm" role="status">
        <p className="font-semibold text-foreground">Em construção</p>
        <p className="text-muted-foreground">{children}</p>
        {href && (
          <Link href={href} className="self-start font-semibold text-primary hover:underline">
            {linkLabel ?? 'Abrir a tela atual'}
          </Link>
        )}
      </Card>
    </>
  );
}

/** Configuração da squad na store, carregada como o hub faz. */
function useSquadConfigData() {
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

function OpenCard({ text, button, onOpen, disabled }: { text: ReactNode; button: string; onOpen: () => void; disabled?: boolean }) {
  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm">
      <p className="max-w-2xl text-muted-foreground">{text}</p>
      <ModalButton variant="primary" onClick={onOpen} disabled={disabled}>{button}</ModalButton>
    </Card>
  );
}

/** Jira: a configuração da conexão (diálogo atual) e, abaixo, a fila de Envios para o Jira. */
export function JiraSection() {
  const { squadId, config, saveSquadConfig, jiraSettings, isLeadership } = useSquadConfigData();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PageHeader title="Jira" />
      <OpenCard
        text={
          config?.jiraProjectKey
            ? `Projeto ${config.jiraProjectKey}${config.jiraDomain ? ` em ${config.jiraDomain}` : ''}. Aqui ficam o projeto, o filtro (JQL) e a conexão da squad com o Jira.`
            : 'Defina o projeto, o filtro (JQL) e a conexão da squad com o Jira.'
        }
        button="Configurar o Jira"
        onOpen={() => setOpen(true)}
        disabled={!squadId}
      />
      <SquadConfigDialog
        open={open}
        onOpenChange={setOpen}
        squadId={squadId}
        config={config}
        isLeadership={isLeadership}
        jiraSettings={jiraSettings}
        saveSquadConfig={saveSquadConfig}
      />
      <JiraEnviosPage />
    </>
  );
}

/** Fases: o diálogo que já existe no hub, com a mesma regra de gravação. */
export function PhasesSection() {
  const { toast } = useToast();
  const { squadId, config, issuesSnapshot, saveSquadConfig } = useSquadConfigData();
  const [open, setOpen] = useState(false);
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
      setOpen(false);
      toast({ title: 'Fases salvas', description: 'O cronograma passa a usar essa ordem e cor.' });
    } catch (err: unknown) {
      toast({ title: 'Erro ao salvar fases', description: (err as Error)?.message || 'Tente novamente.', variant: 'destructive' });
    }
  };

  return (
    <>
      <PageHeader title="Fases" />
      <OpenCard
        text={phases.length > 0 ? `${phases.length} fases mapeadas. Elas definem a ordem e a cor das barras do Cronograma.` : 'Nenhuma fase mapeada ainda. As fases definem a ordem e a cor das barras do Cronograma.'}
        button="Editar as fases"
        onOpen={() => setOpen(true)}
        disabled={!squadId}
      />
      <SquadWorkflowPhasesDialog open={open} onOpenChange={setOpen} squadId={squadId} phases={phases} availableIssueTypes={availableIssueTypes} onSave={save} />
    </>
  );
}

/** Cerimônias: a fonte do card "Próxima cerimônia" (diálogo atual). */
export function CeremoniesSection() {
  const { squadId } = useActiveSquad();
  const { userProfile } = useUserContext();
  const [open, setOpen] = useState(false);
  const { mode, manualCeremonies, estimationUnit, saveConfig, isLoadingConfig } = useNextCeremony(squadId, userProfile?.email || userProfile?.id || '');
  return (
    <>
      <PageHeader title="Cerimônias" />
      <OpenCard
        text={`Fonte atual: ${mode === 'manual' ? `cadastro manual (${manualCeremonies.length} cerimônias)` : 'Google Calendar de cada pessoa'}. Alimenta o card "Próxima cerimônia" do Resumo.`}
        button="Editar as cerimônias"
        onOpen={() => setOpen(true)}
        disabled={!squadId || isLoadingConfig}
      />
      <CeremonySettingsDialog
        open={open}
        onOpenChange={setOpen}
        mode={mode || 'google_calendar'}
        ceremonies={manualCeremonies}
        estimationUnit={estimationUnit}
        onSave={saveConfig}
      />
    </>
  );
}

/** Quadro: o quadro do Jira (rapidView) é um campo da configuração do Jira. */
export function BoardSection() {
  const { squadId, config, saveSquadConfig, jiraSettings, isLeadership } = useSquadConfigData();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PageHeader title="Quadro" />
      <OpenCard
        text={config?.rapidViewId ? `Quadro do Jira em uso: ${config.rapidViewId}. Hoje ele se escolhe junto da conexão com o Jira.` : 'Nenhum quadro do Jira escolhido. Hoje ele se escolhe junto da conexão com o Jira.'}
        button="Abrir a configuração do Jira"
        onOpen={() => setOpen(true)}
        disabled={!squadId}
      />
      <SquadConfigDialog open={open} onOpenChange={setOpen} squadId={squadId} config={config} isLeadership={isLeadership} jiraSettings={jiraSettings} saveSquadConfig={saveSquadConfig} />
    </>
  );
}

export function DatesSection() {
  return (
    <SectionNotice title="Datas" href="/squad/configuracoes" linkLabel="Ir para a configuração do Jira">
      Esta tela ainda não existe. Por enquanto as datas da sprint vêm do Jira, na sincronização da squad.
    </SectionNotice>
  );
}

export function CapacitySection() {
  return (
    <SectionNotice title="Capacidade" href="/squad/pessoas" linkLabel="Ver as horas por dia no Time">
      Esta tela ainda não existe. A capacidade de cada pessoa (horas por dia e a regra de cálculo) está hoje no Time.
    </SectionNotice>
  );
}

/**
 * Avisos da squad: o Google Chat que recebe os avisos da squad (horas, entregas e discrepâncias da sprint). É uma
 * configuração da squad, por isso mora aqui; o que cada pessoa quer receber no sino fica em Pessoas › Avisos.
 */
export function AvisosSection() {
  const { squadId } = useActiveSquad();
  const chat = useSquadChat();
  const status = squadId ? chat.byId[squadId] : undefined;
  return (
    <>
      <PageHeader
        title="Avisos"
        subtitle="Onde a squad recebe os avisos automáticos. O que chega no seu sino você escolhe em Pessoas › Avisos."
      />
      {status && squadId ? (
        <Card className="p-5">
          <ChatSettings squadId={squadId} status={status} chat={chat} />
        </Card>
      ) : (
        <Card className="p-5 text-sm text-muted-foreground" role="status">
          {chat.loaded ? "O Google Chat é da liderança da squad: você não lidera esta squad." : "Carregando as configurações de aviso…"}
        </Card>
      )}
    </>
  );
}
