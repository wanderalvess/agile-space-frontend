'use client';

/**
 * Métricas por papel (Developer, QA...) na sprint ativa: horas lançadas contra as esperadas, itens por situação e a
 * carga do que resta. Vem do cockpit (regra fixa no servidor) e só a liderança vê. A pessoa escolhe o papel para
 * ver o time dele, pessoa a pessoa.
 */

import { useState } from 'react';
import Link from 'next/link';
import { questionHref } from '@/lib/squad-metrics-questions';
import { cockpitApi } from '@/app/squad/cockpit-api';
import { PAGE_CARD } from '@/components/page';
import { NextSprintRoles } from '@/components/squad/hub/NextSprintRoles';
import { useJiraReport } from '@/hooks/useJiraReport';
import type { CockpitData, CockpitPapel, CockpitPessoa } from '@/lib/squad-cockpit';
import { cn } from '@/lib/utils';
import { leadershipOnlyView } from '@/lib/leadership-copy';

const nf = (v: number | null | undefined, unit = '') => (v === null || v === undefined ? '—' : `${String(Math.round(v * 10) / 10).replace('.', ',')}${unit}`);

function loadTone(pct: number | null): string {
  if (pct === null) return 'text-muted-foreground';
  if (pct > 120) return 'text-red-600 dark:text-red-400';
  if (pct > 100) return 'text-amber-600 dark:text-amber-400';
  return 'text-foreground';
}

function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[13px] leading-tight text-muted-foreground">{label}</p>
      <p className="text-lg font-bold tabular-nums text-foreground">{value}</p>
      {note && <p className="text-[12px] text-muted-foreground">{note}</p>}
    </div>
  );
}

function RoleCard({ p, selected, onPick }: { p: CockpitPapel; selected: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={selected}
      className={cn(
        'flex min-w-0 flex-col gap-3 rounded-xl border p-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        selected ? 'border-primary bg-accent/50' : 'border-border hover:bg-accent/30',
      )}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-base font-bold text-foreground">{p.papel}</h3>
        <span className="text-[13px] text-muted-foreground">{p.pessoas} {p.pessoas === 1 ? 'pessoa' : 'pessoas'}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Metric label="Horas lançadas" value={nf(p.horasLancadas, ' h')} note={`de ${nf(p.horasEsperadas, ' h')} esperadas`} />
        <Metric label="Aderência" value={nf(p.aderenciaPct, '%')} />
        <Metric label="Horas restantes" value={nf(p.horasRestantes, ' h')} note={`de ${nf(p.horasEstimadas, ' h')} estimadas`} />
        <Metric label="Itens concluídos" value={String(p.itensConcluidos)} />
        <Metric label="Em andamento" value={String(p.itensEmAndamento)} note={`${p.itensAFazer} a fazer`} />
        <div className="min-w-0">
          <p className="text-[13px] leading-tight text-muted-foreground">Carga do que resta</p>
          <p className={cn('text-lg font-bold tabular-nums', loadTone(p.cargaPercentual))}>{nf(p.cargaPercentual, '%')}</p>
        </div>
      </div>
    </button>
  );
}

function PeopleTable({ people }: { people: CockpitPessoa[] }) {
  if (people.length === 0) return null;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-left text-sm">
        <thead>
          <tr className="border-b border-border text-[13px] text-muted-foreground">
            <th scope="col" className="py-2 pr-3 font-semibold">Pessoa</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">Lançadas</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">Esperadas</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">Em andamento</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">Carga</th>
            <th scope="col" className="py-2 font-semibold">Sinal</th>
          </tr>
        </thead>
        <tbody>
          {people.map((m) => (
            <tr key={m.nome} className="border-b border-border/60 last:border-0">
              <th scope="row" className="py-2 pr-3 font-medium text-foreground">{m.nome}</th>
              <td className="py-2 pr-3 text-right tabular-nums">{nf(m.horasLancadas, ' h')}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{nf(m.horasEsperadas, ' h')}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{m.emAndamento}</td>
              <td className={cn('py-2 pr-3 text-right tabular-nums', loadTone(m.cargaPercentual))}>{nf(m.cargaPercentual, '%')}</td>
              <td className="py-2 text-muted-foreground">{m.sinal ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function RoleMetrics({ squadId }: { squadId: string }) {
  const cockpit = useJiraReport<CockpitData>(squadId ? `${squadId}|cockpit` : null, () => cockpitApi.get(squadId));
  const [picked, setPicked] = useState<string | null>(null);
  const [view, setView] = useState<'ativa' | 'proxima'>('ativa');
  const data = cockpit.data;

  let body: React.ReactNode;
  if (view === 'proxima' && data?.lideranca) {
    body = <NextSprintRoles squadId={squadId} />;
  } else if (cockpit.loading && !data) {
    body = <p className="text-sm text-muted-foreground">Carregando as métricas por papel…</p>;
  } else if (cockpit.error && !data) {
    body = <p role="alert" className="text-sm text-muted-foreground">Não foi possível carregar as métricas por papel agora. Tente de novo em instantes.</p>;
  } else if (!data?.lideranca) {
    body = <p className="text-sm text-muted-foreground">{leadershipOnlyView("as métricas por papel")}</p>;
  } else if (!data.papeis || data.papeis.length === 0) {
    body = <p className="text-sm text-muted-foreground">Sem dado: a squad ainda não tem pessoas que lançam horas cadastradas com papel. Cadastre o time em Pessoas.</p>;
  } else {
    const current = data.papeis.find((p) => p.papel === picked) ?? null;
    const people = current ? (data.pessoas ?? []).filter((m) => m.papel === current.papel) : [];
    body = (
      <>
        <div className="grid gap-3 md:grid-cols-2">
          {data.papeis.map((p) => (
            <RoleCard key={p.papel} p={p} selected={p.papel === current?.papel} onPick={() => setPicked(p.papel === picked ? null : p.papel)} />
          ))}
        </div>
        {current ? (
          <div className="mt-4">
            <h4 className="mb-1 text-sm font-bold text-foreground">{current.papel}: pessoa a pessoa</h4>
            <PeopleTable people={people} />
          </div>
        ) : (
          <p className="mt-3 text-[13px] text-muted-foreground">
            Escolha um papel para ver as pessoas dele, ou veja todos em{' '}
            <Link href={questionHref('pessoas')} scroll={false} className="font-semibold text-primary hover:underline">Como está cada pessoa?</Link>
          </p>
        )}
      </>
    );
  }

  return (
    <section className={cn(PAGE_CARD, 'flex min-w-0 flex-col p-5')} aria-label="Métricas por papel">
      <div className="mb-3">
        <h3 className="text-base font-bold text-foreground">Por papel na sprint</h3>
        <p className="text-[13px] text-muted-foreground">
          {view === 'proxima'
            ? 'Horas já alocadas nas issues da próxima sprint do quadro no Jira, somadas por papel. Lido do Jira na hora, só leitura.'
            : 'Horas lançadas contra as esperadas, itens por situação e a carga do que resta, somados por papel. Quem não lança horas (PO, Agile Master, PL, SME) fica de fora.'}
        </p>
      </div>
      {data?.lideranca && (
        <div role="group" aria-label="Qual sprint" className="mb-3 inline-flex w-fit gap-1 rounded-lg border border-border p-1">
          {([['ativa', 'Sprint ativa'], ['proxima', 'Próxima sprint']] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              aria-pressed={view === id}
              className={cn('min-h-9 rounded-md px-3 text-[13px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                view === id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent/40')}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {body}
    </section>
  );
}
