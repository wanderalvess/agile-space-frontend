'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Download, FileSpreadsheet, SlidersHorizontal, Sparkles, Upload, Users } from 'lucide-react';
import { KpiCard, KpiRow, PageHeader } from '@/components/page';
import { ModalButton } from '@/components/room-kit';
import { RosterToolbar } from '@/components/roster/RosterToolbar';
import { RuleSheet } from '@/components/roster/RuleSheet';
import { RosterLoadError, RosterSkeleton } from '@/components/roster/RosterStates';
import { useMemberEdits } from '@/components/roster/hooks/useMemberEdits';
import { useCanManageTeam, useRosterData } from '@/components/roster/hooks/useRosterData';
import { useRosterRule } from '@/components/roster/hooks/useRosterRule';
import { Card } from '@/components/ui/card';
import { useUserContext } from '@/context/UserContext';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import { isAssignedTo, issuesOfCurrentSprint, sprintDays, uniqueSeconds } from '@/lib/squad-metrics';
import type { SquadIssueSnapshot, SquadMember } from '@/lib/types';
import { DEFAULT_DAILY_HOURS } from '@/lib/roster/constants';
import { filterMembers, methodLabel, rosterKpis, type RosterFilters } from '@/lib/roster/calc';
import { formatHours, plural } from '@/lib/roster/numbers';
import { useSquadStore } from '@/store/useSquadStore';
import { CapacidadeAusencias } from './CapacidadeAusencias';
import { CapacidadeImportDialog } from './CapacidadeImportDialog';
import { CapacidadeTable } from './CapacidadeTable';
import { useCapacitySheet } from './useCapacitySheet';

const NO_FILTERS: RosterFilters = { search: '', role: 'ALL', source: 'ALL' };
const JQL_HINT = 'assignee = currentUser() AND worklogDate >= -30d';

/** Horas estimadas no Jira por pessoa (conta do Jira), nas issues recebidas: a "carga" que antes só aparecia no Desempenho e no painel do People Lead. */
export function loadHoursByMember(members: SquadMember[], issues: SquadIssueSnapshot[]): Record<string, number> {
  const out: Record<string, number> = {};
  const seconds = uniqueSeconds(issues, 'estimate');
  for (const m of members) {
    const mine = issues.filter((i) => isAssignedTo(i, m));
    out[m.jiraAccountId] = Math.round(mine.reduce((acc, i) => acc + (seconds.get(i.jiraKey) ?? 0), 0) / 3600);
  }
  return out;
}

/**
 * Pessoas › Capacidade: a fonte única das horas. Horas sugeridas (calculadas pela regra) e reais (cadastradas),
 * a regra de cálculo, a planilha de cargas e as ausências, numa tela só. Só a liderança chega aqui: o servidor
 * não entrega horas de outras pessoas a quem não lidera.
 */
export function CapacidadeScreen() {
  const { isLeadership, isInitializing } = useUserContext();
  const { squadId } = useActiveSquad();
  const allIssues = useSquadStore((s) => s.issuesSnapshot);
  const rollup = useSquadStore((s) => s.rollup);
  const fetchSquadDetail = useSquadStore((s) => s.fetchSquadDetail);
  const canSee = !!isLeadership;

  const { config, members, phase, reload, refreshMembers } = useRosterData(canSee ? squadId : '');
  const { canManageTeam } = useCanManageTeam(canSee ? squadId : '');
  const rule = useRosterRule(squadId, config, members);
  const edits = useMemberEdits({ squadId, rule: rule.rule, canManageTeam, refreshMembers: () => refreshMembers() });
  const inputRef = useRef<HTMLInputElement>(null);
  const sheet = useCapacitySheet({ squadId, members, rule: rule.rule, inputRef });
  const [ruleOpen, setRuleOpen] = useState(false);
  const [filters, setFilters] = useState<RosterFilters>(NO_FILTERS);

  useEffect(() => {
    if (canSee && squadId) void fetchSquadDetail(squadId);
  }, [canSee, squadId, fetchSquadDetail]);

  const baseHours = rule.rule.baseHours || DEFAULT_DAILY_HOURS;
  const shown = useMemo(() => filterMembers(members, filters, baseHours), [members, filters, baseHours]);
  const kpis = useMemo(() => rosterKpis(members, rule.rule), [members, rule.rule]);
  const issues = useMemo(() => issuesOfCurrentSprint(allIssues, rollup, config), [allIssues, rollup, config]);
  // Dias úteis de verdade da sprint (com feriados); sem datas, a sprint padrão de 10 dias.
  const workdays = sprintDays(rollup)?.total;
  const load = useMemo(() => (issues.length > 0 ? loadHoursByMember(members, issues) : undefined), [members, issues]);

  if (isInitializing) return <RosterSkeleton />;

  if (!canSee) {
    return (
      <>
        <PageHeader title="Capacidade" />
        <Card className="flex flex-col gap-2 p-6 text-sm" role="status">
          <p className="font-semibold text-foreground">A capacidade da squad é da liderança.</p>
          <p className="text-muted-foreground">As horas de cada pessoa são vistas só por quem lidera a squad.</p>
          <Link href="/squad/pessoas" className="self-start font-semibold text-primary hover:underline">Voltar para o Time</Link>
        </Card>
      </>
    );
  }

  const icon = { className: 'h-4 w-4', strokeWidth: 1.5, 'aria-hidden': true } as const;

  return (
    <>
      <PageHeader
        title="Capacidade"
        subtitle="Horas por dia de cada pessoa: a sugerida pela regra e a real, combinada com a liderança."
        actions={
          <>
            <ModalButton onClick={() => setRuleOpen(true)}>
              <SlidersHorizontal {...icon} /> Regra de cálculo
            </ModalButton>
            <ModalButton onClick={sheet.downloadTemplate}>
              <FileSpreadsheet {...icon} /> Baixar modelo
            </ModalButton>
            <ModalButton onClick={sheet.pickFile} disabled={!canManageTeam}>
              <Upload {...icon} /> Importar planilha
            </ModalButton>
            <ModalButton onClick={sheet.exportSheet}>
              <Download {...icon} /> Exportar
            </ModalButton>
          </>
        }
      />
      <input ref={inputRef} type="file" accept=".csv,.txt" hidden onChange={sheet.onFileChange} data-testid="capacidade-arquivo" />

      {phase === 'loading' && <RosterSkeleton />}
      {phase === 'error' && <RosterLoadError onRetry={reload} />}
      {phase === 'ready' && (
        <>
          <KpiRow>
            <KpiCard label="Pessoas" value={plural(kpis.count, 'pessoa', 'pessoas')} hint="Todos os papéis do time" icon={Users} />
            <KpiCard label="Horas reais por dia" value={`${formatHours(kpis.totalRealPerDay)}h`} hint={`${formatHours(kpis.totalRealPerWeek)}h por semana`} icon={Clock} />
            <KpiCard label="Horas sugeridas por dia" value={`${formatHours(kpis.totalSuggestedPerDay)}h`} hint={`Regra: ${methodLabel(rule.method)}`} icon={Sparkles} />
            <KpiCard label="Ajustadas pelo gestor" value={plural(kpis.customizedCount, 'pessoa', 'pessoas')} hint="Horas reais diferentes da sugerida" icon={SlidersHorizontal} />
          </KpiRow>

          <RosterToolbar filters={filters} onChange={setFilters} shown={shown.length} total={members.length} />

          <Card className="overflow-hidden p-0">
            {members.length === 0 ? (
              <p role="status" className="p-6 text-sm text-muted-foreground">
                Ainda não há ninguém no time. Cadastre as pessoas em{' '}
                <Link href="/squad/pessoas" className="font-semibold text-primary hover:underline">Pessoas › Time</Link>.
              </p>
            ) : shown.length === 0 ? (
              <p role="status" className="p-6 text-sm text-muted-foreground">Nenhuma pessoa com estes filtros.</p>
            ) : (
              <CapacidadeTable members={shown} rule={rule.rule} edits={edits} canEdit={canManageTeam} loadHours={load} sprintWorkdays={workdays} />
            )}
          </Card>
          <p className="text-xs text-muted-foreground">
            PL, PO, SME e Agile Master não lançam horas no Jira, mas a capacidade deles pode existir e aparece aqui.
            As horas estimadas na sprint somam tudo o que a pessoa tem na sprint, inclusive o que já foi feito; tarefas sem estimativa não entram. A carga do que resta, nos dias que faltam, está em Métricas › Como está cada pessoa?.
          </p>

          <CapacidadeAusencias squadId={squadId} />
        </>
      )}

      <RuleSheet open={ruleOpen} onOpenChange={setRuleOpen} rule={rule} jqlPlaceholder={JQL_HINT} />
      <CapacidadeImportDialog sheet={sheet} />
    </>
  );
}
