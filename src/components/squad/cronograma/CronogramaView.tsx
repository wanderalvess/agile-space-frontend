'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CalendarRange } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SquadDataState, deriveSquadDataState } from '@/components/squad/SquadDataState';
import { useSquadStore } from '@/store/useSquadStore';
import { dayFromYmd, formatDay, isoOfDay, parseDay, setSquadOffDays } from '@/lib/cronograma/dates';
import { expandHolidays } from '@/lib/squad-holidays/api';
import { useSquadHolidays } from '@/lib/squad-holidays/useSquadHolidays';
import { withoutClosedSprints } from '@/lib/squad-metrics';
import { computeKpis, inferredSubtasks, type DateSource, type Simulation } from '@/lib/cronograma/schedule';
import {
  EMPTY_FILTERS, axisDays, buildRows, countEmptyClosed, filterStories, presetRange, quickCounts, sprintRange, uniqueValues,
  type DayRange, type Filters, type Grouping, type HierarchyLevel, type PeriodPreset,
} from '@/lib/cronograma/view';
import { CronogramaToolbar } from './CronogramaToolbar';
import { GanttGrid, type Selection } from './GanttGrid';
import { InferredBanner } from './InferredBanner';
import { IssueSheet } from './IssueSheet';
import { CronogramaKpis, CronogramaLegend } from './Summary';
import { DAY_W, LEFT_W } from './styles';
import { useCronogramaModel, useNowMs } from './useCronogramaModel';

export interface CronogramaViewProps {
  squadId: string;
  jiraConnected?: boolean;
  onConnectJira?: () => void;
  onSync?: () => void;
  /** Quem pode configurar a squad (escolhe os campos de data do Jira). */
  canConfigure?: boolean;
}

/** Rota onde ficam os campos de data do Jira e os feriados da squad. */
export const DATES_SETTINGS_HREF = '/squad/configuracoes/datas';

/**
 * Cronograma da squad. Os feriados da squad (Configurações › Datas) viram dias não úteis nas contas e no fundo
 * do quadro; quando eles chegam e mudam o calendário, o corpo é remontado para recalcular tudo com eles.
 */
export function CronogramaView(props: CronogramaViewProps) {
  const { holidays } = useSquadHolidays(props.squadId);
  // Janela larga o bastante para qualquer sprint ou período livre.
  const days = useMemo(() => {
    const year = new Date().getFullYear();
    return expandHolidays(holidays, `${year - 1}-01-01`, `${year + 1}-12-31`)
      .map((h) => { const [y, m, d] = h.day.split('-').map(Number); return dayFromYmd(y, m, d); });
  }, [holidays]);
  const sig = days.join(',');
  // O calendário vale para o módulo de datas inteiro e precisa estar pronto antes de o corpo calcular: por isso
  // é gravado durante a renderização (é idempotente), e a mudança de `sig` remonta o corpo.
  useMemo(() => setSquadOffDays(days), [days]);
  useEffect(() => () => setSquadOffDays([]), []);
  return <CronogramaBody key={sig} {...props} />;
}

function CronogramaBody({ jiraConnected = true, onConnectJira, onSync, canConfigure = false }: CronogramaViewProps) {
  const router = useRouter();
  const openDateSettings = () => router.push(DATES_SETTINGS_HREF);
  const { issuesSnapshot, viewingSprintId, viewedIssuesSnapshot, rollup, viewedRollup, config, isSyncing, members, myClaim } = useSquadStore();
  const myAccountId = myClaim?.jiraAccountId || undefined;
  const issues = useMemo(
    () => (viewingSprintId ? viewedIssuesSnapshot : withoutClosedSprints(issuesSnapshot, rollup, config)),
    [viewingSprintId, viewedIssuesSnapshot, issuesSnapshot, rollup, config],
  );
  const activeRollup = viewingSprintId ? viewedRollup : rollup;
  const nowMs = useNowMs();

  const sprint = useMemo<DayRange>(() => {
    const meta = activeRollup?.extraMetrics as Record<string, unknown> | undefined;
    return sprintRange(meta?.activeSprintStart as string | undefined, meta?.activeSprintEnd as string | undefined, nowMs);
  }, [activeRollup, nowMs]);

  const [grouping, setGrouping] = useState<Grouping>('story');
  const [level, setLevel] = useState<HierarchyLevel>('story-to-subtask');
  const [source, setSource] = useState<DateSource>('jira');
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [preset, setPreset] = useState<PeriodPreset>('SPRINT_CURRENT');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [dayWidth, setDayWidth] = useState<number>(DAY_W.initial);
  const [leftWidth, setLeftWidth] = useState<number>(LEFT_W.initial);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [selection, setSelection] = useState<Selection | null>(null);
  const [sim, setSim] = useState<Simulation | null>(null);
  const [showEmptyClosed, setShowEmptyClosed] = useState(false);

  const { tasks, stories } = useCronogramaModel({
    issues,
    phases: config?.phases,
    members,
    squadDefaultHours: config?.defaultDailyCapacityHours,
    source,
    sprintStartDay: sprint.start,
    sprintEndDay: sprint.end,
    sim,
    nowMs,
  });

  const range = useMemo<DayRange>(() => {
    if (preset === 'CUSTOM') {
      const s = parseDay(customStart);
      const e = parseDay(customEnd);
      return s !== null && e !== null ? { start: s, end: e } : sprint;
    }
    return presetRange(preset, sprint, nowMs);
  }, [preset, customStart, customEnd, sprint, nowMs]);
  const days = useMemo(() => axisDays(range), [range]);

  const filterCtx = useMemo(() => ({ myAccountId, hideEmptyClosed: !showEmptyClosed }), [myAccountId, showEmptyClosed]);
  const visible = useMemo(() => filterStories(stories, filters, filterCtx), [stories, filters, filterCtx]);
  const hiddenClosed = useMemo(() => countEmptyClosed(stories), [stories]);
  const counts = useMemo(() => quickCounts(stories, { myAccountId }), [stories, myAccountId]);
  const rows = useMemo(() => buildRows(visible, { grouping, level, collapsed }), [visible, grouping, level, collapsed]);
  const kpis = useMemo(() => computeKpis(stories, sprint.end), [stories, sprint.end]);
  const inferred = useMemo(() => inferredSubtasks(visible.flatMap((v) => v.tasks.map((t) => t.task))), [visible]);

  const statuses = useMemo(() => uniqueValues(tasks, (t) => t.status), [tasks]);
  const types = useMemo(() => uniqueValues(tasks, (t) => t.type), [tasks]);
  const assignees = useMemo(() => uniqueValues(tasks, (t) => t.assigneeName), [tasks]);

  const selectedTask = useMemo(() => {
    if (selection?.kind !== 'task') return null;
    for (const s of stories) {
      const p = s.tasks.find((t) => t.task.key === selection.key);
      if (p) return p;
    }
    return null;
  }, [selection, stories]);
  const selectedStory = useMemo(
    () => (selection?.kind === 'story' ? stories.find((s) => s.key === selection.key) ?? null : null),
    [selection, stories],
  );

  const choosePreset = useCallback((p: PeriodPreset) => {
    if (p === 'CUSTOM') {
      setCustomStart((v) => v || isoOfDay(range.start));
      setCustomEnd((v) => v || isoOfDay(range.end));
    }
    setPreset(p);
  }, [range]);

  const toggle = useCallback((key: string) => setCollapsed((c) => ({ ...c, [key]: !c[key] })), []);
  const close = useCallback(() => setSelection(null), []);
  const zoom = useCallback((delta: number) => setDayWidth((w) => Math.min(DAY_W.max, Math.max(DAY_W.min, w + delta))), []);

  const simForSelected = sim && selection?.kind === 'task' && sim.key === selection.key ? sim.days : 0;

  const subtitle = `${activeRollup?.sprintName || issues[0]?.sprintName || 'Sprint'} · ${formatDay(sprint.start)} a ${formatDay(sprint.end)}`;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary" aria-hidden="true">
            <CalendarRange className="h-5 w-5" strokeWidth={1.5} />
          </span>
          <div className="flex flex-col gap-0.5">
            <h2 className="m-0 text-xl font-bold text-foreground">Cronograma</h2>
            <p className="m-0 text-sm text-muted-foreground">{subtitle}</p>
          </div>
        </div>
      </header>

      {issues.length === 0 ? (
        <SquadDataState
          kind={deriveSquadDataState({ jiraConnected, lastSyncAt: config?.lastSyncAt, lastSyncStatus: config?.lastSyncStatus })}
          subject="o Cronograma"
          isSyncing={isSyncing}
          errorMessage={config?.lastSyncError}
          onConnect={onConnectJira}
          onSync={onSync}
        />
      ) : (
        <>
          {inferred.inferred > 0 && (
            <InferredBanner
              inferred={inferred.inferred}
              total={inferred.total}
              suggesting={source === 'horas'}
              canConfigure={canConfigure}
              onSuggest={() => setSource('horas')}
              onChooseFields={openDateSettings}
            />
          )}

          <CronogramaKpis kpis={kpis} quick={filters.quick} onQuick={(quick) => setFilters((f) => ({ ...f, quick }))} />

          <CronogramaToolbar
            filters={filters} onFilters={setFilters}
            statuses={statuses} types={types} assignees={assignees}
            grouping={grouping} onGrouping={setGrouping}
            level={level} onLevel={setLevel}
            source={source} onSource={setSource}
            preset={preset} onPreset={choosePreset}
            sprintLabel={`Sprint atual · ${formatDay(sprint.start)} a ${formatDay(sprint.end)}`}
            customStart={customStart} customEnd={customEnd}
            onCustomStart={setCustomStart} onCustomEnd={setCustomEnd}
            dayWidth={dayWidth} onZoom={zoom}
            simulating={!!sim} onClearSim={() => setSim(null)}
            canConfigure={canConfigure} onOpenFields={openDateSettings}
            counts={counts} canMine={!!myAccountId}
          />

          <section aria-label="Cronograma" className="overflow-hidden rounded-2xl border border-border bg-card">
            {days.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">O período escolhido não tem dias. Confira as datas de início e de fim.</p>
            ) : (
              <GanttGrid
                rows={rows} days={days} dayWidth={dayWidth} leftWidth={leftWidth} onLeftWidth={setLeftWidth}
                grouping={grouping} nowMs={nowMs} selected={selection} onSelect={setSelection} onToggle={toggle}
              />
            )}
            {hiddenClosed > 0 && (
              <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-2.5 text-sm text-muted-foreground">
                <span>
                  {showEmptyClosed
                    ? `${hiddenClosed} ${hiddenClosed === 1 ? 'fase fechada sem datas aparece' : 'fases fechadas sem datas aparecem'} na lista.`
                    : `${hiddenClosed} ${hiddenClosed === 1 ? 'fase fechada sem datas fica oculta' : 'fases fechadas sem datas ficam ocultas'}.`}
                </span>
                <Button type="button" variant="outline" onClick={() => setShowEmptyClosed((v) => !v)} className="h-8 rounded-lg px-3 text-sm font-semibold">
                  {showEmptyClosed ? 'Ocultar' : 'Mostrar'}
                </Button>
              </div>
            )}
            <CronogramaLegend phases={config?.phases} />
          </section>
        </>
      )}

      <IssueSheet
        task={selectedTask}
        story={selectedStory}
        jiraBaseUrl={config?.jiraDomain}
        simDays={simForSelected}
        onSimDays={(d) => { if (selection?.kind === 'task') setSim(d > 0 ? { key: selection.key, days: d } : null); }}
        onClose={close}
      />
    </div>
  );
}
