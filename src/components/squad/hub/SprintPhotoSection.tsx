'use client';

import { Camera } from 'lucide-react';
import { sprintPhotoApi } from '@/app/squad/fotos-api';
import { SidePanelSection } from '@/components/page';
import { useJiraReport } from '@/hooks/useJiraReport';
import { jiraIssueUrl } from '@/lib/discrepancias';
import {
  changeLabel,
  hoursLabel,
  totalsByType,
  photoMoment,
  signedHours,
  type PhotoChange,
  type PhotoLine,
  type SprintPhotoComparison,
} from '@/lib/sprint-photo';
import { plural } from '@/lib/plural';

function IssueKey({ k, jiraDomain }: { k: string; jiraDomain?: string | null }) {
  const href = jiraIssueUrl(jiraDomain, k);
  if (!href) return <span className="font-semibold">{k}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [.theme-totvs:not(.dark)_&]:text-foreground">
      {k}<span className="sr-only"> (abre no Jira)</span>
    </a>
  );
}

function Group({ title, summary, children, count }: { title: string; summary: string; children: React.ReactNode; count: number }) {
  if (count === 0) return null;
  return (
    <details className="rounded-md border border-border/60 px-3 py-2">
      <summary className="cursor-pointer text-[13px] font-semibold text-foreground">
        {title} <span className="font-normal text-muted-foreground">· {summary}</span>
      </summary>
      <ul className="mt-2 flex flex-col gap-1.5">{children}</ul>
    </details>
  );
}

function LineItem({ l, jiraDomain, right }: { l: PhotoLine | PhotoChange; jiraDomain?: string | null; right: string }) {
  return (
    <li className="flex items-baseline justify-between gap-3 text-[13px]">
      <span className="min-w-0 truncate">
        <IssueKey k={l.key} jiraDomain={jiraDomain} /> {l.type && <span className="text-muted-foreground">[{l.type}] </span>}<span className="text-muted-foreground">{l.title}</span>
      </span>
      <span className="shrink-0 tabular-nums text-foreground">{right}</span>
    </li>
  );
}

function Stat({ label, count, hours }: { label: string; count: number; hours: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-md bg-muted/50 px-3 py-2">
      <span className="text-xs font-semibold text-muted-foreground">{label}</span>
      <span className="text-lg font-bold tabular-nums text-foreground">{count}</span>
      <span className="text-xs tabular-nums text-muted-foreground">{hours}</span>
    </div>
  );
}

/** Por tipo: "Tarefa 2 · 9 h, Bug 1 · 4 h". Some quando o grupo está vazio. */
function TypeBreakdown({ label, lines }: { label: string; lines: PhotoLine[] }) {
  if (lines.length === 0) return null;
  return (
    <p className="text-[13px] text-muted-foreground">
      <span className="font-semibold text-foreground">{label}</span>{' '}
      {totalsByType(lines).map((t, i) => (
        <span key={t.type}>
          {i > 0 && ', '}
          {t.type} {t.count} · {hoursLabel(t.estimateSec)}
        </span>
      ))}
    </p>
  );
}

/** O corpo da foto: puro, para testar sem rede. */
export function SprintPhotoBody({ photo, jiraDomain }: { photo: SprintPhotoComparison; jiraDomain?: string | null }) {
  const { diff, end } = photo;
  if (!diff || !end) {
    return (
      <p className="text-[13px] text-muted-foreground">
        Foto do início: {plural(photo.start.count, 'item', 'itens')} · {hoursLabel(photo.start.estimateSec)}, tirada em {photoMoment(photo.startAt)}.
        Esta sprint não tem foto do fim, então não há o que comparar.
      </p>
    );
  }
  const endLabel = photo.endKind === 'FIM' ? `fim (${photoMoment(photo.endAt)})` : 'agora';
  const settled = diff.added.length + diff.removed.length + diff.changed.length === 0;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[13px] text-foreground">
        <span className="font-semibold">Início ({photoMoment(photo.startAt)}):</span> {plural(photo.start.count, 'item', 'itens')} · {hoursLabel(photo.start.estimateSec)}
        <br />
        <span className="font-semibold">{photo.endKind === 'FIM' ? 'Fim' : 'Agora'}{photo.endKind === 'FIM' ? ` (${photoMoment(photo.endAt)})` : ''}:</span> {plural(end.count, 'item', 'itens')} · {hoursLabel(end.estimateSec)}
        <span className="sr-only"> Comparação com {endLabel}.</span>
      </p>
      {settled ? (
        <p className="text-[13px] text-muted-foreground">Nada entrou, saiu nem mudou de estimativa desde o início.</p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          <Stat label="Entraram" count={diff.added.length} hours={signedHours(diff.addedSec)} />
          <Stat label="Saíram" count={diff.removed.length} hours={signedHours(-diff.removedSec)} />
          <Stat label="Estimativa mudou" count={diff.changed.length} hours={signedHours(diff.changedNetSec)} />
        </div>
      )}
      <TypeBreakdown label="O que entrou, por tipo:" lines={diff.added} />
      <TypeBreakdown label="O que saiu, por tipo:" lines={diff.removed} />
      <p className="text-[13px] text-muted-foreground">
        Do que estava na foto, {plural(diff.deliveredFromStart.count, 'item concluído', 'itens concluídos')} ({hoursLabel(diff.deliveredFromStart.estimateSec)}).
        {diff.deliveredAdded.count > 0 && <> Dos que entraram depois, {plural(diff.deliveredAdded.count, 'concluído')}.</>}
      </p>
      <Group title="Entraram" count={diff.added.length} summary={signedHours(diff.addedSec)}>
        {diff.added.map((l) => <LineItem key={l.key} l={l} jiraDomain={jiraDomain} right={hoursLabel(l.estimateSec)} />)}
      </Group>
      <Group title="Saíram" count={diff.removed.length} summary={signedHours(-diff.removedSec)}>
        {diff.removed.map((l) => <LineItem key={l.key} l={l} jiraDomain={jiraDomain} right={hoursLabel(l.estimateSec)} />)}
      </Group>
      <Group title="Estimativas que mudaram" count={diff.changed.length} summary={signedHours(diff.changedNetSec)}>
        {diff.changed.map((c) => <LineItem key={c.key} l={c} jiraDomain={jiraDomain} right={changeLabel(c)} />)}
      </Group>
    </div>
  );
}

/**
 * Foto da sprint no Resumo: o que estava nela no primeiro dia contra o último (ou contra agora, na sprint em andamento).
 * Qualquer pessoa da squad vê. Sem foto do início, diz quando ela sai em vez de mostrar zeros.
 */
export function SprintPhotoSection({ squadId, sprintId, jiraDomain }: { squadId: string; sprintId: string | null | undefined; jiraDomain?: string | null }) {
  const state = useJiraReport<SprintPhotoComparison | null>(
    squadId && sprintId ? `${squadId}|foto|${sprintId}` : null,
    () => sprintPhotoApi.get(squadId, sprintId as string),
  );
  if (!sprintId || state.error) return null;
  return (
    <SidePanelSection
      title="Foto da sprint"
      icon={Camera}
      description="O que estava na sprint no primeiro dia, comparado com o último."
    >
      {state.loading && !state.data ? (
        <div aria-busy="true" aria-label="Carregando a foto da sprint" className="h-16 animate-pulse rounded-md bg-muted motion-reduce:animate-none" />
      ) : state.data ? (
        <SprintPhotoBody photo={state.data} jiraDomain={jiraDomain} />
      ) : (
        <p className="text-[13px] text-muted-foreground">
          A foto do início sai na próxima sincronização com o Jira. Depois dela, esta tela mostra o que entrou, o que saiu e quais estimativas mudaram.
        </p>
      )}
    </SidePanelSection>
  );
}
