'use client';

/**
 * Uma pergunta das Métricas que se responde com gráficos do Jira: o título, o que está em foco (sprint, épico, versão
 * ou período) e os painéis da pergunta, cada um com a conclusão em uma frase e o "quando usar". A janela de todos
 * os gráficos termina em hoje.
 */

import { useState } from 'react';
import { EmptyState } from '@/components/page';
import { ModalButton, SelectField } from '@/components/room-kit';
import { REPORT_PANELS, arrangePanels, defaultEpicKey, defaultSprintIdOrActive, defaultVersionId, panelDef } from '@/lib/jira-reports';
import type { MetricQuestion } from '@/lib/squad-metrics-questions';
import { ReportPanel, type ReportContext } from './ReportPanel';
import { useReportChoices } from './useReportChoices';
import { useSquadStore } from '@/store/useSquadStore';
import { SprintPhotoSection } from '@/components/squad/hub/SprintPhotoSection';

const WINDOWS = [
  { value: '30', label: 'Últimos 30 dias' },
  { value: '90', label: 'Últimos 90 dias' },
  { value: '180', label: 'Últimos 6 meses' },
  { value: '365', label: 'Último ano' },
];

const SPRINT_STATE: Record<string, string> = { ACTIVE: 'ativa', CLOSED: 'encerrada', FUTURE: 'futura' };

export function QuestionReports({ question, squadId, onOpenSettings }: { question: MetricQuestion; squadId: string; onOpenSettings: () => void }) {
  const picker = question.picker ?? null;
  const { sprints, epics, versions } = useReportChoices(squadId, { epics: picker === 'epic', versions: picker === 'version' });
  const [sprintPick, setSprintPick] = useState('');
  const [epicPick, setEpicPick] = useState('');
  const [versionPick, setVersionPick] = useState('');
  const [days, setDays] = useState('90');
  // Sprint ativa já sincronizada: os relatórios começam sem esperar a lista de sprints do Jira.
  const activeSprintId = useSquadStore((s) => (s.configSquadId === squadId ? s.config?.activeSprintId ?? null : null));
  const jiraDomain = useSquadStore((s) => s.config?.jiraDomain);

  if (sprints.error) {
    return (
      <EmptyState
        title="Não foi possível abrir os relatórios do Jira"
        description={sprints.error}
        actions={
          <>
            <ModalButton variant="primary" onClick={sprints.reload}>Tentar de novo</ModalButton>
            <ModalButton onClick={onOpenSettings}>Configurar a squad</ModalButton>
          </>
        }
      />
    );
  }

  const sprintList = sprints.data ?? [];
  const epicList = epics.data ?? [];
  const versionList = versions.data ?? [];
  const sprintId = sprintPick ? Number(sprintPick) : defaultSprintIdOrActive(sprints.data, activeSprintId);
  const epicKey = epicPick || defaultEpicKey(epicList);
  const versionId = versionPick ? Number(versionPick) : defaultVersionId(versionList);
  const ctx: ReportContext = { squadId, sprintId, epicKey, versionId, days: Number(days) };

  const sprint = sprintList.find((s) => s.id === sprintId);
  const epic = epicList.find((e) => e.key === epicKey);
  const version = versionList.find((v) => v.id === versionId);
  const subtitle =
    picker === 'sprint' ? (sprint ? `${sprint.name} (${SPRINT_STATE[sprint.state] ?? sprint.state.toLowerCase()}) · janela fechada em hoje.` : 'Janela fechada em hoje.')
      : picker === 'window' ? `Últimos ${days} dias, fechados em hoje.`
        : picker === 'epic' ? (epic ? `${epic.key} · ${epic.name} · até hoje.` : 'Até hoje.')
          : picker === 'version' ? (version ? `${version.name}${version.released ? ' (lançada)' : ''} · até hoje.` : 'Até hoje.')
            : 'Últimas sprints do quadro; só as encerradas entram na comparação.';

  const selector =
    picker === 'sprint' ? (
      sprintList.length > 0 && (
        <SelectField
          aria-label="Sprint"
          className="h-9 w-64 max-w-full"
          value={String(sprintId ?? '')}
          onChange={setSprintPick}
          options={sprintList.map((s) => ({ value: String(s.id), label: `${s.name} (${SPRINT_STATE[s.state] ?? s.state.toLowerCase()})` }))}
        />
      )
    ) : picker === 'window' ? (
      <SelectField aria-label="Período" className="h-9 w-48 max-w-full" value={days} onChange={setDays} options={WINDOWS} />
    ) : picker === 'epic' ? (
      epicList.length > 0 && (
        <SelectField
          aria-label="Épico"
          className="h-9 w-80 max-w-full"
          value={epicKey ?? ''}
          onChange={setEpicPick}
          options={epicList.map((e) => ({ value: e.key, label: `${e.key} · ${e.name}` }))}
        />
      )
    ) : picker === 'version' ? (
      versionList.length > 0 && (
        <SelectField
          aria-label="Versão"
          className="h-9 w-56 max-w-full"
          value={String(versionId ?? '')}
          onChange={setVersionPick}
          options={versionList.map((v) => ({ value: String(v.id), label: v.released ? `${v.name} (lançada)` : v.name }))}
        />
      )
    ) : null;

  const defs = (question.panels ?? []).map((id) => panelDef(id)).filter((d) => REPORT_PANELS.includes(d));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-foreground">{question.title}</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">{subtitle}</p>
        </div>
        {selector}
      </div>
      {question.id === 'escopo' && <SprintPhotoSection squadId={squadId} sprintId={sprintId ? String(sprintId) : null} jiraDomain={jiraDomain} />}
      <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-2">
        {arrangePanels(defs).map(({ def, full }) => (
          <ReportPanel key={def.id} id={def.id} ctx={ctx} showWhenToUse className={full ? 'xl:col-span-2' : undefined} />
        ))}
      </div>
    </div>
  );
}
