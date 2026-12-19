'use client';

import Link from 'next/link';
import { CircleCheck, CircleDashed, OctagonAlert, TriangleAlert, type LucideIcon } from 'lucide-react';
import {
  COCKPIT_CRITERION_LABEL,
  COCKPIT_STATE_LABEL,
  criterionValue,
  variationText,
  type CockpitCriterio,
  type CockpitData,
  type CockpitState,
} from '@/lib/squad-cockpit';
import { jiraIssueUrl } from '@/lib/discrepancias';
import { cn } from '@/lib/utils';

/** Só chaves do projeto da squad ("DDWMISSI-5966"); "UTF-8" ou "ISO-8601" no texto não viram link. */
function issueKeyPattern(projectKey: string): RegExp {
  return new RegExp(`\\b${projectKey.replace(/[^A-Za-z0-9_]/g, '')}-\\d+\\b`, 'g');
}

/**
 * Texto do servidor com cada número de issue do projeto da squad virando link para o Jira (em nova aba). Sem endereço
 * do Jira ou sem a chave do projeto, fica texto puro.
 */
export function LinkedText({ text, jiraDomain, projectKey }: { text: string; jiraDomain?: string | null; projectKey?: string | null }) {
  if (!jiraDomain || !projectKey || !jiraIssueUrl(jiraDomain, 'X-1')) return <>{text}</>;
  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(issueKeyPattern(projectKey))) {
    const at = m.index ?? 0;
    if (at > last) parts.push(text.slice(last, at));
    parts.push(
      <a
        key={`${m[0]}-${at}`}
        href={jiraIssueUrl(jiraDomain, m[0]) as string}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [.theme-totvs:not(.dark)_&]:text-foreground"
      >
        {m[0]}
        <span className="sr-only"> (abre no Jira)</span>
      </a>,
    );
    last = at + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

const STATE_ICON: Record<CockpitState, LucideIcon> = {
  ok: CircleCheck,
  atencao: TriangleAlert,
  critico: OctagonAlert,
  'sem-dado': CircleDashed,
};

// Azul é "no rumo", âmbar é atenção, laranja é crítico. A cor nunca vai sozinha: sempre há ícone e palavra.
const STATE_TEXT: Record<CockpitState, string> = {
  ok: 'text-primary',
  atencao: 'text-amber-700 dark:text-amber-400',
  critico: 'text-orange-700 dark:text-orange-400',
  'sem-dado': 'text-muted-foreground',
};

const STATE_BADGE: Record<CockpitState, string> = {
  ok: 'border-primary/40 bg-primary/10 text-primary',
  atencao: 'border-amber-500/50 bg-amber-500/10 text-amber-800 dark:text-amber-300',
  critico: 'border-orange-500/50 bg-orange-500/10 text-orange-800 dark:text-orange-300',
  'sem-dado': 'border-border bg-muted text-muted-foreground',
};

/** Veredito da sprint e o que fazer agora. Tudo vem do servidor, calculado por regra e em horas. */
export function SprintVerdict({ cockpit, jiraDomain, projectKey, children }: { cockpit: CockpitData; jiraDomain?: string | null; projectKey?: string | null; children?: React.ReactNode }) {
  const { saude } = cockpit;
  const Icon = STATE_ICON[saude.estado];
  const noData = saude.estado === 'sem-dado';
  // O diagnóstico repete o detalhe de cada critério, que já está nos cartões logo abaixo: aqui fica só o que eles não dizem.
  const lines = saude.diagnostico.filter((line) => !cockpit.criterios.some((c) => line.startsWith(`${c.titulo}: `)));

  return (
    <div className="mt-5 grid gap-5 border-t border-border pt-5 lg:grid-cols-2" data-testid="sprint-verdict">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-semibold text-muted-foreground">Saúde da sprint</span>
          <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold', STATE_BADGE[saude.estado])}>
            <Icon className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
            {COCKPIT_STATE_LABEL[saude.estado]}
          </span>
        </div>
        <p className="mt-2 text-lg font-semibold leading-snug text-foreground">{saude.titulo}</p>
        {lines.length > 0 && (
          <ul className="mt-2 flex flex-col gap-1.5 text-[13px] text-muted-foreground">
            {lines.map((line) => (
              <li key={line}><LinkedText text={line} jiraDomain={jiraDomain} projectKey={projectKey} /></li>
            ))}
          </ul>
        )}
        {children && <div className="mt-5">{children}</div>}
      </div>

      {!noData && (
        <div className="min-w-0">
          <h3 className="text-[15px] font-semibold text-foreground">O que fazer agora</h3>
          {saude.acoes.length === 0 ? (
            <p className="mt-2 text-[13px] text-muted-foreground">Nenhuma ação necessária. Manter o ritmo e acompanhar na daily.</p>
          ) : (
            <ol className="mt-2 flex flex-col divide-y divide-border">
              {saude.acoes.map((a, i) => (
                <li key={a.id ?? a.texto} className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 py-2.5 first:pt-0">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-foreground text-[12px] font-bold text-background"
                  >
                    {i + 1}
                  </span>
                  <span className="min-w-0 text-[14px] text-foreground">
                    <span className="font-semibold"><LinkedText text={a.texto} jiraDomain={jiraDomain} projectKey={projectKey} /></span>
                    <span className="mt-0.5 block text-[12px] text-muted-foreground"><LinkedText text={a.porque} jiraDomain={jiraDomain} projectKey={projectKey} /></span>
                    {a.link && a.link.startsWith('/') && !a.link.startsWith('//') && (
                      <Link
                        href={a.link}
                        className="mt-1 inline-block rounded text-[12px] font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [.theme-totvs:not(.dark)_&]:text-foreground"
                      >
                        Ver os itens
                      </Link>
                    )}
                  </span>
                  <span className="rounded-full border border-border px-2 py-0.5 text-[12px] font-semibold text-muted-foreground">{a.quem}</span>
                </li>
              ))}
            </ol>
          )}
          {(saude.acoesOcultas ?? 0) > 0 && (
            <p className="mt-1 text-[12px] text-muted-foreground">
              {saude.acoesOcultas === 1 ? 'E mais 1 ação, que aparece quando estas forem resolvidas.' : `E mais ${saude.acoesOcultas} ações, que aparecem quando estas forem resolvidas.`}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function CriterionCard({ c }: { c: CockpitCriterio }) {
  const Icon = STATE_ICON[c.estado];
  const variation = variationText(c.variacaoOntem, c.unidade);
  return (
    <li className="flex min-w-0 flex-col gap-1 rounded-lg border border-border p-3" title={c.detalhe}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12px] text-muted-foreground">{c.titulo}</span>
        <span className={cn('inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold', STATE_TEXT[c.estado])}>
          <Icon className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          {COCKPIT_CRITERION_LABEL[c.estado]}
        </span>
      </div>
      {c.estado === 'sem-dado' ? (
        <p className="text-[12px] leading-snug text-muted-foreground">{c.detalhe}</p>
      ) : (
        <>
          <div className="text-xl font-bold tabular-nums text-foreground">{criterionValue(c)}</div>
          <p className="text-[12px] leading-snug text-muted-foreground">{c.detalhe}</p>
          {variation && <p className={cn('text-[12px] font-semibold', c.variacaoOntem === 0 ? 'text-muted-foreground' : STATE_TEXT[c.estado])}>{variation}</p>}
        </>
      )}
      <p className="mt-auto border-t border-dashed border-border pt-1.5 text-[12px] text-muted-foreground">{c.limites}</p>
    </li>
  );
}

/** Os critérios que sustentam o veredito, cada um com o limite à vista. */
export function SprintCriteria({ cockpit }: { cockpit: CockpitData }) {
  if (cockpit.criterios.length === 0) return null;
  return (
    <ul aria-label="Critérios da saúde da sprint" className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {cockpit.criterios.map((c) => (
        <CriterionCard key={c.id} c={c} />
      ))}
    </ul>
  );
}
