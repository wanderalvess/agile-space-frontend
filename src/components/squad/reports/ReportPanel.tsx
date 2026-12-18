'use client';

/**
 * Um painel de relatório do Jira: carrega os dados do que foi pedido (sprint, épico, versão ou o quadro) e desenha
 * o gráfico. Usado na aba Métricas (todos os painéis) e no Resumo (os que a pessoa escolheu).
 */

import { useState } from 'react';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import { PAGE_CARD } from '@/components/page';
import { jiraReportsApi } from '@/app/squad/jira-reports-api';
import { useJiraReport, type ReportState } from '@/hooks/useJiraReport';
import {
  burndownConclusion, burndownPace, burnupConclusion, comparisonConclusion, comparisonRowWarning, comparisonUnreliable, controlConclusion, flowConclusion, formatDays, formatRate, sayDoText,
  scopeBurndownConclusion, scopeReportConclusion, sprintReportConclusion, velocityConclusion, type Conclusion,
} from '@/lib/jira-conclusions';
import {
  SPRINT_GROUP_LABEL, VELOCITY_FROM_REPORTS_NOTE, formatValue, formatDay, panelDef, progressByItems, scopeUsesIssueCount, unitLabel, velocityEmptyText,
  type BurndownMeasure, type BurndownView, type ComparisonMeasure, type ReportPanelId, type SprintComparison, type ScopeReport, type SprintIssueGroup, type SprintProgress, type SprintReport,
} from '@/lib/jira-reports';
import { SEM_ESTIMATIVA } from '@/lib/discrepancias';
import { PANEL_WHEN_TO_USE, questionHref } from '@/lib/squad-metrics-questions';
import { cn } from '@/lib/utils';
import {
  BurndownChart, BurnupChart, ControlScatterChart, CumulativeFlowChart, ScopeProgressChart, SprintBarsChart, SprintComparisonChart, VelocityChart,
} from './charts';

export interface ReportContext {
  squadId: string;
  sprintId: number | null;
  epicKey: string | null;
  versionId: number | null;
  /** Janela, em dias, do Fluxo cumulativo e do Gráfico de controle. */
  days: number;
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate text-[13px] text-muted-foreground">{label}</p>
      <p className="text-lg font-bold tabular-nums text-foreground">{value}</p>
    </div>
  );
}

const TONE_DOT: Record<Conclusion['tone'], string> = {
  good: 'bg-emerald-500',
  warn: 'bg-amber-500',
  bad: 'bg-destructive',
  neutral: 'bg-primary',
};

/** A conclusão do painel em uma frase, montada com os números que o servidor devolveu. "Sem dado" fica discreto. */
function ConclusionLine({ c, extra, show }: { c: Conclusion; extra?: string | null; show: boolean }) {
  if (!show) return null;
  return (
    <p data-testid="report-conclusion" data-tone={c.tone} className="mb-3 flex items-start gap-2 text-sm">
      <span aria-hidden="true" className={cn('mt-[7px] h-2 w-2 shrink-0 rounded-full', c.noData ? 'bg-muted-foreground/40' : TONE_DOT[c.tone])} />
      <span className={c.noData ? 'text-muted-foreground' : 'font-semibold text-foreground'}>
        {c.text}
        {extra && <span className="font-normal text-muted-foreground"> {extra}</span>}
      </span>
    </p>
  );
}

/** Escolha do usuário entre poucas opções (medida e visão do burndown). */
function Choice<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { id: T; text: string }[]; onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex items-center gap-1 rounded-lg border border-border p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            'h-8 rounded-md px-3 text-[13px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-sm:h-11',
            value === o.id ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.text}
        </button>
      ))}
    </div>
  );
}

function Stats({ children }: { children: React.ReactNode }) {
  return <div className="mb-3 flex flex-wrap gap-x-8 gap-y-2">{children}</div>;
}

function Body<T>({ state, missing, empty, children }: {
  state: ReportState<T>;
  /** Texto quando falta escolher algo (sprint, épico, versão). */
  missing?: string | null;
  empty?: (data: T) => string | null;
  children: (data: T) => React.ReactNode;
}) {
  if (missing) return <p className="py-10 text-center text-sm text-muted-foreground">{missing}</p>;
  if (state.error) {
    return (
      <div role="alert" className="py-8 text-center">
        <p className="text-sm text-foreground">{state.error}</p>
        <button type="button" onClick={state.reload} className="mt-2 rounded-md text-[13px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Tentar de novo
        </button>
      </div>
    );
  }
  if (!state.data) {
    return <div aria-busy="true" aria-label="Carregando o relatório" className="h-[260px] animate-pulse rounded-lg bg-muted/50 motion-reduce:animate-none" />;
  }
  const emptyText = empty?.(state.data);
  if (emptyText) return <p className="py-10 text-center text-sm text-muted-foreground">{emptyText}</p>;
  return <>{children(state.data)}</>;
}

const noPoints = (d: SprintProgress) => (d.points.every((p) => p.scope === 0) ? 'Esta sprint não tem estimativa nem horas lançadas no Jira.' : null);

function SprintReportBody({ data, compact }: { data: SprintReport; compact: boolean }) {
  const groups = (Object.keys(SPRINT_GROUP_LABEL) as SprintIssueGroup[]).filter((g) => data.groups[g]?.count > 0);
  return (
    <>
      <Stats>
        {(Object.keys(SPRINT_GROUP_LABEL) as SprintIssueGroup[]).map((g) => (
          <Stat key={g} label={SPRINT_GROUP_LABEL[g]} value={`${data.groups[g]?.count ?? 0}`} />
        ))}
        <Stat label="Entraram depois do início" value={`${data.addedDuringSprint}`} />
      </Stats>
      {data.sprint.goal && <p className="mb-3 whitespace-pre-line text-sm text-muted-foreground"><span className="font-semibold text-foreground">Objetivo: </span>{data.sprint.goal}</p>}
      {/* No Resumo (compacto) a lista rola dentro do cartão; em Métricas ela ocupa a altura toda, sem caixa com rolagem. */}
      <div className={cn('rounded-lg border border-border', compact ? 'max-h-[360px] overflow-auto' : 'overflow-x-auto')}>
        <table className="w-full text-left text-[13px]">
          <thead className="sticky top-0 bg-muted text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 font-semibold">Item</th>
              <th scope="col" className="px-3 py-2 font-semibold">Situação</th>
              <th scope="col" className="hidden px-3 py-2 font-semibold md:table-cell">Responsável</th>
              <th scope="col" className="px-3 py-2 text-right font-semibold">Estimativa</th>
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g}>
              <tr className="bg-muted/40">
                <th scope="colgroup" colSpan={4} className="px-3 py-1.5 text-left font-semibold text-foreground">
                  {SPRINT_GROUP_LABEL[g]} ({data.groups[g].count}{data.groups[g].estimate > 0 ? ` · ${formatValue(data.groups[g].estimate, data.unit)}` : ''})
                </th>
              </tr>
              {data.issues.filter((i) => i.group === g).map((i) => (
                <tr key={i.key} className="border-t border-border">
                  <td className="px-3 py-2">
                    <span className="font-semibold text-foreground">{i.key}</span>
                    {i.addedDuringSprint && <span className="ml-1.5 rounded border border-border px-1 text-[12px] text-muted-foreground" title="Entrou na sprint depois do início">entrou depois</span>}
                    <span className="block text-muted-foreground">{i.summary}</span>
                  </td>
                  <td className="px-3 py-2 text-foreground">{i.status || '-'}<span className="block text-muted-foreground">{i.type}</span></td>
                  <td className="hidden px-3 py-2 text-foreground md:table-cell">{i.assignee || 'Sem responsável'}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-foreground">{formatValue(i.estimate, data.unit)}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </>
  );
}

/** "Ritmo para fechar": quanto é preciso concluir por dia útil, contra o ritmo de hoje. Some quando não há base. */
function BurndownPaceStat({ data }: { data: SprintProgress }) {
  const pace = burndownPace(data);
  if (!pace || pace.required == null) return null;
  return (
    <div className="min-w-0">
      <p className="truncate text-[13px] text-muted-foreground">Ritmo para fechar</p>
      <p className="text-lg font-bold tabular-nums text-foreground">
        {formatRate(pace.required, data.unit)}
        <span className="ml-1.5 text-[13px] font-medium text-muted-foreground">
          {pace.current == null ? 'ritmo de hoje: sem dado' : `hoje ${formatRate(pace.current, data.unit)}`}
        </span>
      </p>
    </div>
  );
}

/** As mesmas sprints em tabela: combinado, o que entrou e saiu, concluído, o que ficou e o % concluído. */
function ComparisonTable({ data }: { data: SprintComparison }) {
  const est = (v: number, unit: SprintComparison['unit']) => formatValue(v, unit);
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead>
          <tr className="border-b border-border text-[13px] text-muted-foreground">
            <th scope="col" className="py-2 pr-3 font-semibold">Sprint</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">Combinado</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">Entrou</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">Saiu</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">Concluído</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">Ficou</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">% concluído</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">Sem estimativa</th>
            <th scope="col" className="py-2 text-right font-semibold">Itens (feitos/combinados)</th>
          </tr>
        </thead>
        <tbody>
          {data.sprints.map((s) => {
            const warning = comparisonRowWarning(s);
            return (
            <tr key={s.id} className="border-b border-border/60 last:border-0">
              <th scope="row" className="py-2 pr-3 font-medium text-foreground">
                {s.name}
                {Number.isFinite(Date.parse(s.endDate ?? "")) && <span className="ml-1.5 text-[12px] font-normal text-muted-foreground">até {formatDay(Date.parse(s.endDate as string))}</span>}
                {warning && <span className="mt-0.5 block break-words text-[13px] font-normal text-amber-700 dark:text-amber-400">Atenção: {warning}.</span>}
              </th>
              <td className="py-2 pr-3 text-right tabular-nums">{est(s.committed, s.unit)}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{est(s.added, s.unit)}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{est(s.removed, s.unit)}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{est(s.completed, s.unit)}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{est(s.carried, s.unit)}</td>
              <td className="py-2 pr-3 text-right tabular-nums">
                {s.completionPct === null ? 'sem estimativa' : `${String(s.completionPct).replace('.', ',')}%`}
                {comparisonUnreliable(s) && <span className="block text-[13px] font-normal text-amber-700 dark:text-amber-400">não confiável</span>}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums">{s.itemsUnestimated}</td>
              <td className="py-2 text-right tabular-nums">{s.itemsDone}/{s.itemsCommitted + s.itemsAdded}</td>
            </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function ScopeStats({ data }: { data: ScopeReport }) {
  const byCount = scopeUsesIssueCount(data);
  return (
    <Stats>
      <Stat label="Itens concluídos" value={`${data.totals.issuesDone} de ${data.totals.issues}`} />
      {!byCount && <Stat label={`Concluído (${unitLabel(data.unit)})`} value={`${formatValue(data.totals.completed, data.unit)} de ${formatValue(data.totals.scope, data.unit)}`} />}
      <Stat label="Itens sem estimativa" value={`${data.totals.issuesUnestimated}`} />
    </Stats>
  );
}

export interface ReportPanelProps {
  id: ReportPanelId;
  ctx: ReportContext;
  className?: string;
  /** Escreve a conclusão do painel em uma frase acima dos números. Padrão: sim. */
  showConclusion?: boolean;
  /** Mostra no rodapé a frase "Quando usar". Padrão: não (o Resumo é enxuto). */
  showWhenToUse?: boolean;
  /** Cartão do Resumo: listas longas rolam dentro do cartão. Em Métricas (padrão) usam a altura toda. */
  compact?: boolean;
}

export function ReportPanel({ id, ctx, className, showConclusion = true, showWhenToUse = false, compact = false }: ReportPanelProps) {
  const def = panelDef(id);
  const { squadId, sprintId, epicKey, versionId, days } = ctx;
  const sprintKey = squadId && sprintId ? `${squadId}|sprint|${sprintId}` : null;
  const [measure, setMeasure] = useState<BurndownMeasure>('time');
  const [view, setView] = useState<BurndownView>('restante');
  const [cmpMeasure, setCmpMeasure] = useState<ComparisonMeasure>('estimate');

  const progress = useJiraReport(
    (id === 'burndown' || id === 'burnup') && sprintKey ? `${sprintKey}|progress` : null,
    (r) => jiraReportsApi.sprintProgress(squadId, sprintId!, r));
  const sprintReport = useJiraReport(id === 'sprint-report' && sprintKey ? `${sprintKey}|report` : null,
    (r) => jiraReportsApi.sprintReport(squadId, sprintId!, r));
  const velocity = useJiraReport(id === 'velocity' && squadId ? `${squadId}|velocity` : null, (r) => jiraReportsApi.velocity(squadId, r));
  const comparison = useJiraReport(id === 'sprint-comparison' && squadId ? `${squadId}|comparison` : null, (r) => jiraReportsApi.sprintComparison(squadId, r));
  const flow = useJiraReport(id === 'cumulative-flow' && squadId ? `${squadId}|cfd|${days}` : null, (r) => jiraReportsApi.cumulativeFlow(squadId, days, r));
  const control = useJiraReport(id === 'control-chart' && squadId ? `${squadId}|control|${days}` : null, (r) => jiraReportsApi.controlChart(squadId, days, r));
  const epic = useJiraReport(def.scope === 'epic' && squadId && epicKey ? `${squadId}|epic|${epicKey}` : null, (r) => jiraReportsApi.epic(squadId, epicKey!, r));
  const version = useJiraReport(def.scope === 'version' && squadId && versionId ? `${squadId}|version|${versionId}` : null, (r) => jiraReportsApi.version(squadId, versionId!, r));

  const active: ReportState<unknown> =
    def.scope === 'epic' ? epic : def.scope === 'version' ? version
      : id === 'sprint-report' ? sprintReport : id === 'velocity' ? velocity : id === 'sprint-comparison' ? comparison
        : id === 'cumulative-flow' ? flow : id === 'control-chart' ? control : progress;

  const needsSprint = def.scope === 'sprint' && !sprintId ? 'O quadro desta squad ainda não tem sprint no Jira.' : null;
  const needsEpic = !epicKey ? 'O quadro desta squad não tem épico no Jira.' : null;
  const needsVersion = !versionId ? 'O projeto desta squad não tem versão no Jira.' : null;
  const noSprintBars = (d: ScopeReport) => (d.sprints.length === 0 ? 'Nenhuma sprint trabalhou neste escopo ainda.' : null);
  const noScope = (d: ScopeReport) => (d.totals.issues === 0 ? 'Ainda não há itens neste escopo.' : null);

  return (
    <section className={cn(PAGE_CARD, 'flex min-w-0 flex-col p-5', className)} aria-label={def.title}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-foreground">{def.title}</h3>
          <p className="text-[13px] text-muted-foreground">{def.description}</p>
        </div>
        <button
          type="button"
          onClick={active.reload}
          disabled={active.loading}
          title="Buscar de novo no Jira"
          aria-label={`Atualizar ${def.title}`}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 max-sm:h-11 max-sm:w-11"
        >
          <RefreshCw className={cn('h-4 w-4', active.loading && 'animate-spin motion-reduce:animate-none')} strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>

      {id === 'burndown' && (
        <Body state={progress} missing={needsSprint} empty={noPoints}>
          {(raw) => {
            const byItems = measure === 'items';
            const d = byItems ? progressByItems(raw) : raw;
            const last = d.points[d.points.length - 1];
            const semEstimativa = raw.points[raw.points.length - 1].issuesUnestimated;
            return (
              <>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <Choice<BurndownMeasure> label="Medir por" value={measure} onChange={setMeasure}
                    options={[{ id: 'time', text: 'Horas' }, { id: 'items', text: 'Itens' }]} />
                  <Choice<BurndownView> label="Mostrar" value={view} onChange={setView}
                    options={[{ id: 'restante', text: 'O que falta' }, { id: 'escopo', text: 'Escopo e concluído' }]} />
                </div>
                {!byItems && <ConclusionLine c={burndownConclusion(raw)} show={showConclusion} />}
                <Stats>
                  <Stat label={byItems ? 'Itens restantes agora' : 'Restante agora'} value={byItems ? `${last.remaining} de ${last.scope}` : formatValue(last.remaining, d.unit)} />
                  <Stat label={byItems ? 'Itens no início da sprint' : 'No início da sprint'} value={byItems ? `${d.points[0].remaining}` : formatValue(d.points[0].remaining, d.unit)} />
                  {byItems ? <Stat label="Itens concluídos" value={`${last.completed}`} /> : <BurndownPaceStat data={d} />}
                  {!byItems && semEstimativa > 0 && <Stat label="Itens sem estimativa" value={`${semEstimativa} de ${last.issues}`} />}
                </Stats>
                {view === 'restante' ? <BurndownChart data={d} /> : <BurnupChart data={d} />}
              </>
            );
          }}
        </Body>
      )}
      {id === 'burnup' && (
        <Body state={progress} missing={needsSprint} empty={noPoints}>
          {(d) => (
            <>
              <ConclusionLine c={burnupConclusion(d)} show={showConclusion} />
              <Stats>
                <Stat label={d.timeTracking ? 'Horas lançadas' : 'Concluído'} value={formatValue(d.points[d.points.length - 1].completed, d.unit)} />
                <Stat label="Escopo" value={formatValue(d.points[d.points.length - 1].scope, d.unit)} />
              </Stats>
              <BurnupChart data={d} />
            </>
          )}
        </Body>
      )}
      {id === 'sprint-report' && (
        <Body state={sprintReport} missing={needsSprint} empty={(d) => (d.issues.length === 0 ? 'Esta sprint não tem itens.' : null)}>
          {(d) => (
            <>
              <ConclusionLine c={sprintReportConclusion(d)} show={showConclusion} />
              <SprintReportBody data={d} compact={compact} />
            </>
          )}
        </Body>
      )}
      {id === 'velocity' && (
        <Body state={velocity} empty={velocityEmptyText}>
          {(d) => (
            <>
              <ConclusionLine c={velocityConclusion(d)} extra={sayDoText(d)} show={showConclusion} />
              <Stats>
                <Stat label="Média concluída por sprint" value={formatValue(d.averageCompleted, d.unit)} />
                <Stat label="Sprints no gráfico" value={`${d.sprints.length}`} />
              </Stats>
              {d.source === 'relatorios-de-sprint' && <p className="text-[12px] text-muted-foreground">{VELOCITY_FROM_REPORTS_NOTE}</p>}
              <VelocityChart data={d} />
            </>
          )}
        </Body>
      )}
      {id === 'sprint-comparison' && (
        <Body state={comparison} empty={(d) => (d.sprints.length === 0 ? 'Ainda não há sprint encerrada neste quadro para comparar.' : null)}>
          {(d) => (
            <>
              <ConclusionLine c={comparisonConclusion(d)} show={showConclusion} />
              <div className="mb-3">
                <Choice<ComparisonMeasure> label="Medir por" value={cmpMeasure} onChange={setCmpMeasure}
                  options={[{ id: 'estimate', text: 'Estimativa' }, { id: 'items', text: 'Itens' }]} />
              </div>
              <SprintComparisonChart data={d} measure={cmpMeasure} />
              <ComparisonTable data={d} />
              {d.sprints.some((s) => s.itemsUnestimated > 0) && (
                <p className="mt-3 text-[13px]">
                  <Link
                    href={questionHref('discrepancias', { tipo: SEM_ESTIMATIVA })}
                    className="font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [.theme-totvs:not(.dark)_&]:text-foreground max-sm:inline-flex max-sm:min-h-11 max-sm:items-center"
                  >
                    Ver itens sem estimativa
                  </Link>
                </p>
              )}
            </>
          )}
        </Body>
      )}
      {id === 'cumulative-flow' && (
        <Body state={flow} empty={(d) => (d.columns.length === 0 || d.days.length === 0 ? 'O quadro ainda não tem movimentação.' : null)}>
          {(d) => (
            <>
              <ConclusionLine c={flowConclusion(d)} show={showConclusion} />
              <CumulativeFlowChart data={d} />
            </>
          )}
        </Body>
      )}
      {id === 'control-chart' && (
        <Body state={control} empty={(d) => (d.points.length === 0 ? `Nenhum item foi concluído nos últimos ${d.windowDays} dias.` : null)}>
          {(d) => (
            <>
              <ConclusionLine c={controlConclusion(d)} show={showConclusion} />
              <Stats>
                <Stat label="Tempo de ciclo médio" value={formatDays(d.averageDays)} />
                <Stat label="Mediana" value={formatDays(d.medianDays)} />
                <Stat label="Itens concluídos" value={`${d.points.length}`} />
              </Stats>
              <ControlScatterChart data={d} />
            </>
          )}
        </Body>
      )}
      {(id === 'epic-report' || id === 'version-report') && (
        <Body state={id === 'epic-report' ? epic : version} missing={id === 'epic-report' ? needsEpic : needsVersion} empty={noScope}>
          {(d) => (
            <>
              <ConclusionLine c={scopeReportConclusion(d as ScopeReport & { releaseDate?: number }, id === 'epic-report' ? 'épico' : 'versão')} show={showConclusion} />
              <ScopeStats data={d} />
              <ScopeProgressChart data={d} deadline={(d as ScopeReport & { releaseDate?: number }).releaseDate} />
            </>
          )}
        </Body>
      )}
      {(id === 'epic-burndown' || id === 'release-burndown') && (
        <Body state={id === 'epic-burndown' ? epic : version} missing={id === 'epic-burndown' ? needsEpic : needsVersion} empty={(d) => noScope(d) ?? noSprintBars(d)}>
          {(d) => (
            <>
              <ConclusionLine c={scopeBurndownConclusion(d, id === 'epic-burndown' ? 'épico' : 'versão')} show={showConclusion} />
              <ScopeStats data={d} />
              <SprintBarsChart data={d} />
            </>
          )}
        </Body>
      )}
      {showWhenToUse && (
        <div className="mt-auto pt-3">
          <p className="border-t border-border pt-3 text-[13px] text-muted-foreground">{PANEL_WHEN_TO_USE[id]}</p>
        </div>
      )}
    </section>
  );
}
