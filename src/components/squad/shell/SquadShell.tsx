'use client';

/**
 * Casca comum da área Squad. Abas de ÁREA no topo (Resumo, Quadro, Cronograma, Métricas, Pessoas, Configurações) e,
 * em Pessoas e Configurações, o menu de SEÇÃO à esquerda dentro de um Card. A tela de cada seção é a que já existia:
 * ela roda por dentro desta casca (ver `EmbeddedPageProvider`), sem repetir cabeçalho nem rodapé.
 */

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { PageShell } from '@/components/page';
import { EmbeddedPageProvider } from '@/components/page/embedded';
import { useApprovalAccess, useSquadLinkRequests } from '@/components/approvals/useSquadLinkRequests';
import { Badge } from '@/components/ui/badge';
import { SquadHeader, type SquadHeaderProps } from '@/components/squad/shell/SquadHeader';
import { useSquadSync } from '@/components/squad/shell/useSquadSync';
import { useOpenProfile } from '@/components/profile/open-profile';
import { SquadLinkNotice } from '@/components/squad/shell/SquadLinkNotice';
import { useSquadFromLink } from '@/components/squad/shell/useSquadFromLink';
import { squadPhrase } from '@/lib/squad-link';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUserContext } from '@/context/UserContext';
import { useAbaAtivaVisivel } from '@/hooks/useAbaAtivaVisivel';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import { jiraPublishApi } from '@/app/room/jira-publish-api';
import { countByFilter } from '@/app/envios-jira/queue-helpers';
import {
  SQUAD_AREAS,
  sectionForPath,
  visibleAreas,
  visibleConfigSections,
  visiblePessoasSections,
  type SquadAreaId,
  type SquadSection,
} from '@/lib/squad-areas';
import { sprintHeaderLine, syncedLabel } from '@/lib/squad-header';
import { sprintDays } from '@/lib/squad-metrics';
import { latestSyncAt } from '@/lib/team-people';
import { useSquadStore } from '@/store/useSquadStore';
import { cn } from '@/lib/utils';
import { leadershipOnlyEdit } from '@/lib/leadership-copy';

export interface SquadAreaTabsProps {
  area: SquadAreaId;
  isLeadership: boolean;
}

/** Abas de área: cada uma é uma rota. Quem não lidera não vê Configurações. */
export function SquadAreaTabs({ area, isLeadership }: SquadAreaTabsProps) {
  const router = useRouter();
  const areas = visibleAreas(isLeadership);
  const fila = useAbaAtivaVisivel<HTMLDivElement>(area);
  return (
    <Tabs value={area} onValueChange={(next) => { const hit = SQUAD_AREAS.find((a) => a.id === next); if (hit) router.push(hit.href, { scroll: false }); }}>
      <TabsList ref={fila} aria-label="Áreas da squad" className="h-auto max-w-full justify-start gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {areas.map((a) => (
          <TabsTrigger key={a.id} value={a.id} className="shrink-0 px-4 max-sm:min-h-11">
            {a.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

export interface SectionMenuItem extends SquadSection {
  /** Contador ao lado do nome (Pedidos pendentes, envios com erro). Zero ou ausente não mostra nada. */
  count?: number | null;
  countLabel?: string;
}

/** Menu de seções (à esquerda, dentro de um Card). */
export function SquadSectionMenu({ label, items, activeId }: { label: string; items: SectionMenuItem[]; activeId: string }) {
  const fila = useAbaAtivaVisivel<HTMLElement>(activeId);
  return (
    <Card className="p-2 lg:self-start">
      <nav ref={fila} aria-label={label} className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
        {items.map((item) => {
          const active = item.id === activeId;
          return (
            <Link
              key={item.id}
              href={item.href}
              scroll={false}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex shrink-0 items-center justify-between gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11',
                active ? 'bg-accent text-foreground' : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
              )}
            >
              <span>{item.label}</span>
              {!!item.count && item.count > 0 && (
                <Badge variant={item.id === 'jira' ? 'destructive' : 'secondary'} aria-label={item.countLabel ? `${item.count} ${item.countLabel}` : undefined}>
                  {item.count}
                </Badge>
              )}
            </Link>
          );
        })}
      </nav>
    </Card>
  );
}

/** Contador de envios com erro para o Jira (só quando a liderança está em Configurações). Falha = sem contador. */
function useJiraErrorCount(squadId: string, enabled: boolean): number | null {
  const [state, setState] = useState<{ squadId: string; count: number } | null>(null);
  useEffect(() => {
    if (!enabled || !squadId) return;
    let alive = true;
    jiraPublishApi
      .squadQueue(squadId)
      .then((queue) => { if (alive) setState({ squadId, count: countByFilter(queue.jobs).ERROR }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [enabled, squadId]);
  return state && state.squadId === squadId ? state.count : null;
}

export interface SquadShellProps {
  area: SquadAreaId;
  children: ReactNode;
  /** Cabeçalho da squad vindo de quem já tem os dados (o hub). Sem isto a casca monta o dela, com os mesmos controles. */
  header?: SquadHeaderProps;
  /** Esconde as abas e os controles (a pessoa ainda não está em uma squad). */
  hideTabs?: boolean;
}

/** Cabeçalho das áreas sem dados próprios (Pessoas e Configurações): mesma identidade, mesmo Sincronizar, sem seletor de sprint. */
function StandaloneHeader() {
  const router = useRouter();
  const { squadId, squadName } = useActiveSquad();
  const config = useSquadStore((s) => s.config);
  const rollup = useSquadStore((s) => s.rollup);
  const isSyncing = useSquadStore((s) => s.isSyncing);
  const fetchSquad = useSquadStore((s) => s.fetchSquad);
  const openProfile = useOpenProfile();
  // Sem token pessoal, o perfil abre na linha do Jira: é o único lugar onde o token se informa.
  const sync = useSquadSync(squadId, { onNeedToken: () => openProfile('jira') });

  useEffect(() => {
    if (squadId) fetchSquad(squadId);
  }, [squadId, fetchSquad]);

  const subtitle = sprintHeaderLine({
    sprintName: rollup?.sprintName || (config?.activeSprintId ? `Sprint ${config.activeSprintId}` : ''),
    start: rollup?.extraMetrics?.activeSprintStart as string | undefined,
    end: rollup?.extraMetrics?.activeSprintEnd as string | undefined,
    days: sprintDays(rollup),
  });
  return (
    <SquadHeader
      squadName={squadName}
      subtitle={subtitle}
      syncLabel={syncedLabel(latestSyncAt(config?.lastSyncAt, rollup?.computedAt) || null)}
      onSync={() => void sync()}
      isSyncing={isSyncing}
    />
  );
}

export function SquadShell({ area, children, header, hideTabs }: SquadShellProps) {
  const pathname = usePathname() ?? '';
  const { isLeadership: isLead, isInitializing } = useUserContext();
  const isLeadership = !!isLead;
  const { squadId, squadName } = useActiveSquad();
  const fromLink = useSquadFromLink();
  const linkHoldsContent = fromLink.state.status === 'switching' || fromLink.state.status === 'not-member' || fromLink.state.status === 'failed';

  const inPessoas = area === 'pessoas';
  const inConfig = area === 'configuracoes';

  const approvals = useApprovalAccess(inPessoas && squadId ? squadId : undefined);
  const canApprove = approvals.access.canApprove;
  const requests = useSquadLinkRequests(inPessoas && squadId ? squadId : undefined, inPessoas && canApprove);
  const jiraErrors = useJiraErrorCount(squadId, inConfig && isLeadership);

  const areaLabel = SQUAD_AREAS.find((a) => a.id === area)?.label ?? 'Resumo';
  const title = 'Squad';

  let menu: ReactNode = null;
  let sectionLabel: string | undefined;
  if (inPessoas) {
    const sections = visiblePessoasSections({ isLeadership, canApprove });
    const activeId = sectionForPath(sections, pathname);
    sectionLabel = sections.find((s) => s.id === activeId)?.label;
    const items: SectionMenuItem[] = sections.map((s) =>
      s.id === 'pedidos' ? { ...s, count: requests.pendingCount, countLabel: 'pedidos pendentes' } : s,
    );
    menu = <SquadSectionMenu label="Seções de Pessoas" items={items} activeId={activeId} />;
  } else if (inConfig && isLeadership) {
    const sections = visibleConfigSections(true);
    const activeId = sectionForPath(sections, pathname);
    sectionLabel = sections.find((s) => s.id === activeId)?.label;
    const items: SectionMenuItem[] = sections.map((s) =>
      s.id === 'jira' ? { ...s, count: jiraErrors, countLabel: 'envios com erro' } : s,
    );
    menu = <SquadSectionMenu label="Seções de Configurações" items={items} activeId={activeId} />;
  }

  const blocked = inConfig && !isLeadership && !isInitializing && fromLink.state.status !== 'switching';

  return (
    <PageShell documentTitle={title} feedbackName={sectionLabel ? `Squad · ${areaLabel} · ${sectionLabel}` : `Squad · ${areaLabel}`}>
      {hideTabs ? (
        <h1 className="font-headline text-[18px] font-semibold text-foreground">Squad</h1>
      ) : header ? (
        <SquadHeader {...header} />
      ) : (
        <StandaloneHeader />
      )}

      {!hideTabs && <SquadAreaTabs area={area} isLeadership={isLeadership} />}

      <SquadLinkNotice state={fromLink.state} onDismiss={fromLink.dismiss} />

      {linkHoldsContent ? null : blocked ? (
        <Card className="flex flex-col gap-2 p-6 text-sm" role="status">
          <p className="font-semibold text-foreground">
            {leadershipOnlyEdit(`as configurações da ${squadPhrase(squadName || squadId)}`)}
          </p>
          <p className="text-muted-foreground">
            Os avisos que chegam para você ficam em{' '}
            <Link href="/workspace?aba=conta&sub=notificacoes" className="font-semibold text-foreground underline">Meu espaço › Notificações</Link>.
            Para conectar o seu Jira pessoal, use o botão Configurar no Resumo da squad.
          </p>
          <Link href="/squad" className="font-semibold text-primary hover:underline">Voltar ao Resumo</Link>
        </Card>
      ) : menu ? (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
          {menu}
          <div className="flex min-w-0 flex-col gap-5">
            <EmbeddedPageProvider value>{children}</EmbeddedPageProvider>
          </div>
        </div>
      ) : (
        <div className="flex min-w-0 flex-col gap-5">{children}</div>
      )}
    </PageShell>
  );
}
