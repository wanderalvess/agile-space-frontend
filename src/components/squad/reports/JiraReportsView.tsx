'use client';

/**
 * Aba Métricas: os relatórios ágeis do Jira (os mesmos da página "Relatórios" do quadro), desenhados aqui com a
 * sprint, o épico e a versão escolhidos no topo.
 */

import { useState } from 'react';
import { EmptyState } from '@/components/page';
import { ModalButton, SelectField } from '@/components/room-kit';
import { REPORT_PANELS, arrangePanels, defaultEpicKey, defaultSprintId, defaultVersionId, type ReportScope } from '@/lib/jira-reports';
import { ReportPanel, type ReportContext } from './ReportPanel';
import { useReportChoices } from './useReportChoices';

const WINDOWS = [
  { value: '30', label: 'Últimos 30 dias' },
  { value: '90', label: 'Últimos 90 dias' },
  { value: '180', label: 'Últimos 6 meses' },
  { value: '365', label: 'Último ano' },
];

const GROUPS: { scope: ReportScope; title: string }[] = [
  { scope: 'sprint', title: 'Sprint' },
  { scope: 'board', title: 'Quadro' },
  { scope: 'epic', title: 'Épico' },
  { scope: 'version', title: 'Versão' },
];

const SPRINT_STATE: Record<string, string> = { ACTIVE: 'ativa', CLOSED: 'encerrada', FUTURE: 'futura' };

export function JiraReportsView({ squadId, onOpenSettings }: { squadId: string; onOpenSettings: () => void }) {
  const { sprints, epics, versions } = useReportChoices(squadId, { epics: true, versions: true });
  const [sprintPick, setSprintPick] = useState<string>('');
  const [epicPick, setEpicPick] = useState<string>('');
  const [versionPick, setVersionPick] = useState<string>('');
  const [days, setDays] = useState('90');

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
  const sprintId = sprintPick ? Number(sprintPick) : defaultSprintId(sprintList);
  const epicKey = epicPick || defaultEpicKey(epicList);
  const versionId = versionPick ? Number(versionPick) : defaultVersionId(versionList);
  const ctx: ReportContext = { squadId, sprintId, epicKey, versionId, days: Number(days) };

  const selector: Record<ReportScope, React.ReactNode> = {
    sprint: sprintList.length > 0 && (
      <SelectField
        aria-label="Sprint dos relatórios"
        className="h-9 w-64 max-w-full"
        value={String(sprintId ?? '')}
        onChange={setSprintPick}
        options={sprintList.map((s) => ({ value: String(s.id), label: `${s.name} (${SPRINT_STATE[s.state] ?? s.state.toLowerCase()})` }))}
      />
    ),
    board: (
      <SelectField aria-label="Período do Fluxo cumulativo e do Gráfico de controle" className="h-9 w-48 max-w-full" value={days} onChange={setDays} options={WINDOWS} />
    ),
    epic: epicList.length > 0 && (
      <SelectField
        aria-label="Épico dos relatórios"
        className="h-9 w-80 max-w-full"
        value={epicKey ?? ''}
        onChange={setEpicPick}
        options={epicList.map((e) => ({ value: e.key, label: `${e.key} · ${e.name}` }))}
      />
    ),
    version: versionList.length > 0 && (
      <SelectField
        aria-label="Versão dos relatórios"
        className="h-9 w-56 max-w-full"
        value={String(versionId ?? '')}
        onChange={setVersionPick}
        options={versionList.map((v) => ({ value: String(v.id), label: v.released ? `${v.name} (lançada)` : v.name }))}
      />
    ),
  };

  return (
    <div className="flex flex-col gap-8">
      {GROUPS.map((g) => (
        <section key={g.scope} aria-label={`Relatórios de ${g.title.toLowerCase()}`} className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-foreground">{g.title}</h2>
            {selector[g.scope]}
          </div>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            {arrangePanels(REPORT_PANELS.filter((p) => p.scope === g.scope)).map(({ def, full }) => (
              <ReportPanel key={def.id} id={def.id} ctx={ctx} className={full ? 'xl:col-span-2' : undefined} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
