'use client';

/**
 * Aba Métricas do hub: os relatórios ágeis do Jira (Burndown, Burnup, Velocidade, Relatório de sprint, Fluxo
 * cumulativo, Controle, épico e versão), o "Desempenho do time" e os painéis por papel (antiga aba Painéis). Substituem o placar antigo, montado só com o que a
 * sincronização guardava.
 */

import dynamic from 'next/dynamic';
import { LoadingSkeleton } from '@/components/page';
import type { MetricsView } from '@/lib/squad-hub';
import { cn } from '@/lib/utils';

const SquadPerformanceView = dynamic(() => import('@/components/squad/SquadPerformanceView').then((m) => m.SquadPerformanceView), { ssr: false });
const JiraReportsView = dynamic(() => import('@/components/squad/reports/JiraReportsView').then((m) => m.JiraReportsView), {
  ssr: false,
  loading: () => <LoadingSkeleton variant="cards" rows={3} label="Carregando os relatórios" />,
});

const SquadPanelsTab = dynamic(() => import('@/components/squad/panels/SquadPanelsTab'), {
  ssr: false,
  loading: () => <LoadingSkeleton variant="cards" rows={3} label="Carregando os painéis" />,
});

const VIEWS: { id: MetricsView; label: string }[] = [
  { id: 'sprint', label: 'Relatórios do Jira' },
  { id: 'desempenho', label: 'Desempenho do time' },
  { id: 'paineis', label: 'Painéis por papel' },
];

export interface MetricsTabProps {
  view: MetricsView;
  onViewChange: (view: MetricsView) => void;
  squadId: string;
  onOpenSettings: () => void;
}

export function MetricsTab({ view, onViewChange, squadId, onOpenSettings }: MetricsTabProps) {
  return (
    <div className="flex flex-col gap-5">
      <div role="group" aria-label="O que mostrar nas métricas" className="inline-flex self-start overflow-hidden rounded-[10px] border border-border">
        {VIEWS.map((v, i) => (
          <button
            key={v.id}
            type="button"
            aria-pressed={view === v.id}
            onClick={() => onViewChange(v.id)}
            className={cn(
              'h-10 px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              i > 0 && 'border-l border-border',
              view === v.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )}
          >
            {v.label}
          </button>
        ))}
      </div>

      {view === 'desempenho' ? (
        <SquadPerformanceView />
      ) : view === 'paineis' ? (
        <SquadPanelsTab />
      ) : (
        <JiraReportsView squadId={squadId} onOpenSettings={onOpenSettings} />
      )}
    </div>
  );
}
