import { Info } from 'lucide-react';
import type { SprintProgress, Trend } from './api';
import { progressLines, trendLines } from './hours-model';

function Bar({ label, percent, tone }: { label: string; percent: number; tone: 'time' | 'work' }) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div className="flex items-center gap-3 text-[13px]">
      <span className="w-36 shrink-0 text-muted-foreground">{label}</span>
      <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <span className={tone === 'work' ? 'block h-full rounded-full bg-primary' : 'block h-full rounded-full bg-muted-foreground/50'} style={{ width: `${width}%` }} />
      </span>
      <span className="w-10 shrink-0 text-right font-semibold tabular-nums text-foreground">{percent}%</span>
    </div>
  );
}

/** Hábito da squad: os 5 dias úteis mais recentes contra os 5 anteriores. Só números da squad, nunca de pessoa. */
export function TrendBlock({ trend }: { trend: Trend }) {
  const t = trendLines(trend);
  return (
    <div className="flex flex-col gap-1 text-[13px]" data-testid="squad-trend">
      <p className="font-semibold text-foreground">Hábito de lançamento da squad</p>
      <p className="text-muted-foreground">{t.period}</p>
      <p className="text-foreground">{t.hours}</p>
      {t.days && <p className="text-muted-foreground">{t.days}</p>}
      <p className="text-muted-foreground">Lançar mais não quer dizer produzir mais: isto mostra a rotina de lançamento.</p>
    </div>
  );
}

/** Andamento da sprint ativa: tempo que passou, trabalho estimado entregue e capacidade que falta. */
export function ProgressBlock({ progress, sprintName }: { progress: SprintProgress; sprintName: string | null }) {
  const l = progressLines(progress);
  if (!l.time && !l.work && !l.capacity) return null;
  return (
    <div className="flex flex-col gap-1.5 text-[13px]" data-testid="sprint-progress">
      <p className="font-semibold text-foreground">Andamento da sprint{sprintName ? ` (${sprintName})` : ''}</p>
      {progress.timeElapsedPercent !== null && <Bar label="Tempo que passou" percent={progress.timeElapsedPercent} tone="time" />}
      {progress.workDonePercent !== null && <Bar label="Trabalho entregue" percent={progress.workDonePercent} tone="work" />}
      {l.time && <p className="text-foreground">{l.time}</p>}
      {l.work && <p className="text-muted-foreground">{l.work}</p>}
      {l.capacity && <p className="text-muted-foreground">{l.capacity}</p>}
      {!progress.startDate && (
        <p className="flex items-start gap-1.5 text-muted-foreground">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
          Sem plano desta sprint no Sprint Planner, então não há datas nem capacidade para comparar.
        </p>
      )}
      {l.notes.length > 0 && (
        <ul className="list-disc pl-5 text-amber-900 dark:text-amber-200">
          {l.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
