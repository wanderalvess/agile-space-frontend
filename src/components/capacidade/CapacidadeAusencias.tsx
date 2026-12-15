'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AbsencesPanel } from '@/components/sprint-planner/AbsencesPanel';
import { useToast } from '@/hooks/use-toast';
import { sprintPlanApi, type AbsenceRequest, type AbsenceView, type PlanSummary, type PlanView } from '@/lib/sprint-planner/api';
import { Card } from '@/components/ui/card';

/** O planejamento em andamento: o mais recente que ainda não foi enviado; sem ele, o mais recente de todos. */
export function pickCurrentPlan(plans: PlanSummary[]): PlanSummary | null {
  if (plans.length === 0) return null;
  const byEnd = [...plans].sort((a, b) => (b.endDate || '').localeCompare(a.endDate || ''));
  return byEnd.find((p) => p.status !== 'ENVIADO') ?? byEnd[0];
}

type State = { phase: 'loading' } | { phase: 'none' } | { phase: 'error' } | { phase: 'ready'; plan: PlanView };

/**
 * Ausências e folgas da sprint em planejamento. Os dados são os do Planejamento (mesmo endpoint): lançar aqui ou lá
 * dá no mesmo. Sem planejamento aberto, a seção avisa e leva ao Planejamento.
 */
export function CapacidadeAusencias({ squadId }: { squadId: string }) {
  const { toast } = useToast();
  const [state, setState] = useState<{ squadId: string; value: State } | null>(null);

  const fetchState = useCallback(async (): Promise<State> => {
    try {
      const current = pickCurrentPlan(await sprintPlanApi.list(squadId));
      return current ? { phase: 'ready', plan: await sprintPlanApi.get(squadId, current.id) } : { phase: 'none' };
    } catch {
      return { phase: 'error' };
    }
  }, [squadId]);

  const load = useCallback(async () => {
    if (!squadId) return;
    setState({ squadId, value: await fetchState() });
  }, [squadId, fetchState]);

  useEffect(() => {
    if (!squadId) return;
    let alive = true;
    void fetchState().then((value) => { if (alive) setState({ squadId, value }); });
    return () => { alive = false; };
  }, [squadId, fetchState]);

  const current: State = state && state.squadId === squadId ? state.value : { phase: 'loading' };

  const add = async (body: AbsenceRequest) => {
    if (current.phase !== 'ready') return false;
    try {
      await sprintPlanApi.addAbsence(squadId, current.plan.id, body);
      await load();
      return true;
    } catch (err: unknown) {
      toast({ title: 'Não foi possível lançar a ausência', description: (err as Error)?.message || 'Tente novamente.', variant: 'destructive' });
      return false;
    }
  };

  const remove = async (a: AbsenceView) => {
    if (current.phase !== 'ready') return;
    try {
      await sprintPlanApi.deleteAbsence(squadId, current.plan.id, a.id);
      await load();
    } catch (err: unknown) {
      toast({ title: 'Não foi possível remover', description: (err as Error)?.message || 'Tente novamente.', variant: 'destructive' });
    }
  };

  return (
    <Card className="flex flex-col gap-3 p-5" aria-labelledby="cap-ausencias">
      <header className="flex flex-col gap-0.5">
        <h3 id="cap-ausencias" className="text-base font-bold text-foreground">Ausências e folgas</h3>
        <p className="text-[13px] text-muted-foreground">
          {current.phase === 'ready'
            ? `Sprint ${current.plan.sprint.name}. Feriados já saem dos dias úteis de todos.`
            : 'Ausências e folgas valem para a sprint em planejamento.'}
        </p>
      </header>
      {current.phase === 'loading' && <p role="status" className="text-sm text-muted-foreground">Carregando…</p>}
      {current.phase === 'error' && <p role="alert" className="text-sm text-muted-foreground">Não foi possível carregar as ausências agora.</p>}
      {current.phase === 'none' && (
        <p role="status" className="text-sm text-muted-foreground">
          Ainda não há planejamento de sprint. Crie um no{' '}
          <Link href="/sprint-planner" className="font-semibold text-primary hover:underline">Planejamento</Link> para lançar ausências.
        </p>
      )}
      {current.phase === 'ready' && (
        <AbsencesPanel
          absences={current.plan.absences}
          holidays={current.plan.holidays}
          people={current.plan.capacity.people}
          sprint={current.plan.sprint}
          canEdit={current.plan.permissions.canEditPlan}
          onAdd={add}
          onRemove={(a) => void remove(a)}
        />
      )}
    </Card>
  );
}
