'use client';

/**
 * Aba Métricas, por perguntas: à esquerda a lista de perguntas do time ("A sprint vai fechar?", "Onde o trabalho
 * trava?"), à direita o painel que responde a escolhida. Cada painel escreve a conclusão em uma frase e diz quando usar.
 * A pergunta mora na URL (`?pergunta=`), então o link de uma pergunta se compartilha.
 *
 * A lista é agrupada (Sprint, Pessoas, Entrega, Qualidade, Épico e versão, Painéis). Configuração não entra na lista:
 * a de avisos mora em Meu espaço › Notificações › Minhas squads (links em "O que está comigo?" e no que está fora do normal).
 */

import { useMemo } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { LoadingSkeleton } from '@/components/page';
import { Card } from '@/components/ui/card';
import { useUserContext } from '@/context/UserContext';
import { resolvePanelsAccess } from '@/lib/dashboard-roles';
import { QUESTION_GROUPS, isSuggestedFor, questionById, questionHref, visibleQuestions, type MetricQuestionId } from '@/lib/squad-metrics-questions';
import { useSquadStore } from '@/store/useSquadStore';
import { useAbaAtivaVisivel } from '@/hooks/useAbaAtivaVisivel';
import { cn } from '@/lib/utils';
import { MINHAS_SQUADS_HREF } from '@/lib/squad-link';
import { MyWork } from '@/components/squad/hub/MyWork';
import { EstimateAccuracy } from '@/components/squad/hub/EstimateAccuracy';
import { SprintScopeHistory } from '@/components/squad/hub/SprintScopeHistory';

const SquadPerformanceView = dynamic(() => import('@/components/squad/SquadPerformanceView').then((m) => m.SquadPerformanceView), {
  ssr: false,
  loading: () => <LoadingSkeleton variant="cards" rows={3} label="Carregando o ritmo do time" />,
});
const RoleMetrics = dynamic(() => import('@/components/squad/hub/RoleMetrics').then((m) => m.RoleMetrics), {
  ssr: false,
  loading: () => <LoadingSkeleton variant="cards" rows={2} label="Carregando as métricas por papel" />,
});
const PeopleMetrics = dynamic(() => import('@/components/squad/hub/PeopleMetrics').then((m) => m.PeopleMetrics), {
  ssr: false,
  loading: () => <LoadingSkeleton variant="cards" rows={2} label="Carregando as pessoas da sprint" />,
});
const Discrepancies = dynamic(() => import('@/components/squad/hub/Discrepancies').then((m) => m.Discrepancies), {
  ssr: false,
  loading: () => <LoadingSkeleton variant="cards" rows={2} label="Carregando o que está fora do normal" />,
});
const QuestionReports = dynamic(() => import('@/components/squad/reports/QuestionReports').then((m) => m.QuestionReports), {
  ssr: false,
  loading: () => <LoadingSkeleton variant="cards" rows={3} label="Carregando os relatórios" />,
});
const SquadPanelsTab = dynamic(() => import('@/components/squad/panels/SquadPanelsTab'), {
  ssr: false,
  loading: () => <LoadingSkeleton variant="cards" rows={3} label="Carregando os painéis" />,
});

export interface MetricsTabProps {
  question: MetricQuestionId;
  squadId: string;
  onOpenSettings: () => void;
}

/** A escolha dos avisos saiu de Métricas: mora em Meu espaço, com um bloco por squad (sem depender da squad ativa). */
function AlertsMoved() {
  return (
    <Card className="flex flex-col gap-2 p-5 text-sm">
      <p className="font-semibold text-foreground">Os seus avisos agora ficam em Meu espaço › Notificações.</p>
      <p className="text-muted-foreground">
        Lá cada squad tem um bloco com o nome dela, então a escolha vale sempre para a squad certa: os seus itens sem
        estimativa ou parados, ou o panorama da squad para quem lidera.
      </p>
      <Link href={MINHAS_SQUADS_HREF} className="font-semibold text-primary hover:underline">
        Abrir Minhas squads
      </Link>
    </Card>
  );
}

export function MetricsTab({ question, squadId, onOpenSettings }: MetricsTabProps) {
  const { userProfile, isLeadership } = useUserContext();
  const jiraDomain = useSquadStore((s) => s.config?.jiraDomain);
  const access = useMemo(() => resolvePanelsAccess(userProfile?.role as string | undefined, isLeadership), [userProfile?.role, isLeadership]);
  // As métricas por papel e as discrepâncias citam pessoas: só a liderança vê (o servidor também recusa).
  const list = useMemo(
    () => visibleQuestions(access.tabs.map((t) => t.id)).filter((q) => (q.kind !== 'papeis' && q.kind !== 'discrepancias' && q.kind !== 'pessoas') || isLeadership),
    [access.tabs, isLeadership],
  );
  // Pergunta que a pessoa não pode ver (link de outro papel): abre a primeira, sem tela de erro.
  // A pergunta de avisos não está na lista (só diz que eles mudaram para Meu espaço), mas o endereço antigo ainda abre.
  const current = questionById(list.some((q) => q.id === question) || questionById(question).hidden ? question : list[0].id);
  const fila = useAbaAtivaVisivel<HTMLElement>(current.id);
  const groups = QUESTION_GROUPS.map((g) => ({ ...g, items: list.filter((q) => q.group === g.id) })).filter((g) => g.items.length > 0);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
      <Card className="p-2 lg:sticky lg:top-4 lg:self-start">
        <nav ref={fila} aria-label="Perguntas" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
          {groups.map((g) => (
            <div key={g.id} role="group" aria-label={g.label} className="flex shrink-0 gap-1 lg:flex-col lg:[&:not(:first-of-type)]:pt-2">
              <p className="hidden px-3 pb-1 pt-2 text-xs font-semibold text-muted-foreground lg:block">{g.label}</p>
          {g.items.map((q) => {
            const active = q.id === current.id;
            const suggested = isSuggestedFor(q, access.defaultTabId);
            return (
              <Link
                key={q.id}
                href={questionHref(q.id)}
                scroll={false}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex shrink-0 flex-col rounded-md px-3 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-11',
                  active ? 'bg-accent' : 'hover:bg-accent/60'
                )}
              >
                <span className={cn('text-sm font-semibold', active ? 'text-foreground' : 'text-muted-foreground')}>{q.title}</span>
                <span className="text-xs text-muted-foreground">
                  {q.hint}
                  {suggested && <span className="ml-1.5 font-semibold text-primary">· para o seu papel</span>}
                </span>
              </Link>
            );
          })}
            </div>
          ))}
        </nav>
      </Card>

      <div className="flex min-w-0 flex-col gap-5">
        {current.kind === 'reports' ? (
          <QuestionReports key={current.id} question={current} squadId={squadId} onOpenSettings={onOpenSettings} />
        ) : current.kind === 'pessoas' ? (
          <PeopleMetrics squadId={squadId} jiraDomain={jiraDomain} />
        ) : current.kind === 'papeis' ? (
          <RoleMetrics squadId={squadId} />
        ) : current.kind === 'discrepancias' ? (
          <Discrepancies squadId={squadId} jiraDomain={jiraDomain} />
        ) : current.kind === 'meutrabalho' ? (
          <MyWork squadId={squadId} jiraDomain={jiraDomain} />
        ) : current.kind === 'estimativas' ? (
          <EstimateAccuracy squadId={squadId} jiraDomain={jiraDomain} />
        ) : current.kind === 'historico' ? (
          <SprintScopeHistory squadId={squadId} />
        ) : current.kind === 'avisos' ? (
          <AlertsMoved />
        ) : current.kind === 'desempenho' ? (
          <SquadPerformanceView />
        ) : current.panelTab ? (
          <SquadPanelsTab key={current.id} only={current.panelTab} focusTitle={current.title} />
        ) : (
          <SquadPanelsTab key={current.id} />
        )}
      </div>
    </div>
  );
}
