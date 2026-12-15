'use client';

/**
 * Casca comum da área Squad. Abas de ÁREA no topo (Resumo, Quadro, Cronograma, Métricas, Pessoas, Configurações) e,
 * em Pessoas e Configurações, o menu de SEÇÃO à esquerda dentro de um Card. A tela de cada seção é a que já existia:
 * ela roda por dentro desta casca (ver `EmbeddedPageProvider`), sem repetir cabeçalho nem rodapé.
 */

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { PageHeader, PageShell } from '@/components/page';
import { EmbeddedPageProvider } from '@/components/page/embedded';
import { useApprovalAccess, useSquadLinkRequests } from '@/components/approvals/useSquadLinkRequests';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUserContext } from '@/context/UserContext';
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
import { cn } from '@/lib/utils';

export interface SquadAreaTabsProps {
  area: SquadAreaId;
  isLeadership: boolean;
}

/** Abas de área: cada uma é uma rota. Quem não lidera não vê Configurações. */
export function SquadAreaTabs({ area, isLeadership }: SquadAreaTabsProps) {
  const router = useRouter();
  const areas = visibleAreas(isLeadership);
  return (
    <Tabs value={area} onValueChange={(next) => { const hit = SQUAD_AREAS.find((a) => a.id === next); if (hit) router.push(hit.href, { scroll: false }); }}>
      <TabsList aria-label="Áreas da squad" className="h-auto max-w-full justify-start gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
  return (
    <Card className="p-2 lg:sticky lg:top-4 lg:self-start">
      <nav aria-label={label} className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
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
  subtitle?: ReactNode;
  /** Botões do cabeçalho (o hub usa para Sincronizar, sprint etc.). */
  actions?: ReactNode;
  /** Esconde as abas (a pessoa ainda não está em uma squad). */
  hideTabs?: boolean;
  /** Rótulo da última migalha, quando difere do nome da área. */
  crumb?: string;
}

export function SquadShell({ area, children, subtitle, actions, hideTabs, crumb }: SquadShellProps) {
  const pathname = usePathname() ?? '';
  const { isLeadership: isLead, isInitializing } = useUserContext();
  const isLeadership = !!isLead;
  const { squadId } = useActiveSquad();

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

  const breadcrumb = [
    { label: 'Home', href: '/' },
    { label: 'Squad', href: area === 'resumo' && !crumb ? undefined : '/squad' },
    ...(area === 'resumo' && !crumb ? [] : [{ label: crumb ?? areaLabel, href: sectionLabel ? SQUAD_AREAS.find((a) => a.id === area)?.href : undefined }]),
    ...(sectionLabel ? [{ label: sectionLabel }] : []),
  ];

  const blocked = inConfig && !isLeadership && !isInitializing;

  return (
    <PageShell documentTitle={title} feedbackName={sectionLabel ? `Squad · ${areaLabel} · ${sectionLabel}` : `Squad · ${areaLabel}`}>
      <PageHeader title={title} module="squad" breadcrumb={breadcrumb} subtitle={subtitle} actions={actions} />

      {!hideTabs && <SquadAreaTabs area={area} isLeadership={isLeadership} />}

      {blocked ? (
        <Card className="flex flex-col gap-2 p-6 text-sm" role="status">
          <p className="font-semibold text-foreground">As configurações da squad são da liderança.</p>
          <p className="text-muted-foreground">Para conectar o seu Jira pessoal, use o botão Configurar no Resumo da squad.</p>
          <Link href="/squad" className="font-semibold text-primary hover:underline">Voltar ao Resumo</Link>
        </Card>
      ) : menu ? (
        <div className="grid gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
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
