'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { PageHeader } from '@/components/page';
import { ConfirmDialog } from '@/components/room-kit';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useActiveSquad } from '@/hooks/useActiveSquad';
import {
  JiraDateFieldsError, getJiraDateFields, saveJiraDateFields, type JiraDateFields, type JiraFieldOption,
} from '@/lib/cronograma/date-fields-client';
import {
  SquadHolidayError, addSquadHoliday, formatHolidayDay, removeSquadHoliday, type SquadHoliday,
} from '@/lib/squad-holidays/api';
import { useSquadHolidays } from '@/lib/squad-holidays/useSquadHolidays';

const SELECT = 'h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground disabled:opacity-60';

function withCurrent(options: JiraFieldOption[], id: string | null, name: string | null): JiraFieldOption[] {
  if (!id || options.some((o) => o.id === id)) return options;
  return [{ id, name: name || id }, ...options];
}

function SectionCard({ title, actions, children }: { title: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <h3 className="text-base font-semibold text-foreground">{title}</h3>
        {actions}
      </div>
      {children}
    </Card>
  );
}

/** Campos de data do Jira: de qual campo o portal lê o início e o fim planejados. Só a liderança grava. */
export function JiraDateFieldsCard({ squadId, canEdit }: { squadId: string; canEdit: boolean }) {
  const [data, setData] = useState<JiraDateFields | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [startId, setStartId] = useState('');
  const [endId, setEndId] = useState('');
  const [auto, setAuto] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const load = useCallback(() => {
    let cancelled = false;
    setState('loading');
    getJiraDateFields(squadId)
      .then((r) => {
        if (cancelled) return;
        if (!r.available) { setState('unavailable'); return; }
        setData(r.data);
        setStartId(r.data.startFieldId ?? '');
        setEndId(r.data.endFieldId ?? '');
        setAuto(!r.data.startFieldId && !r.data.endFieldId);
        setState('ready');
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e instanceof JiraDateFieldsError ? e.message : 'Não foi possível carregar os campos agora.');
        setState('error');
      });
    return () => { cancelled = true; };
  }, [squadId]);

  useEffect(() => load(), [load]);

  const save = async () => {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      await saveJiraDateFields(squadId, { startFieldId: auto ? null : startId || null, endFieldId: auto ? null : endId || null });
      setSaved(true);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar agora.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SectionCard
      title="Campos de data do Jira"
      actions={canEdit && state === 'ready' ? (
        <Button type="button" size="sm" onClick={() => void save()} disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</Button>
      ) : undefined}
    >
      <div className="flex flex-col gap-3 p-4 text-sm">
        {state === 'loading' && <p role="status" className="text-muted-foreground">Carregando os campos…</p>}
        {state === 'unavailable' && (
          <p role="status" className="text-muted-foreground">Este recurso ainda não está disponível neste servidor. O cronograma segue com as datas que o Jira já traz.</p>
        )}
        {state === 'error' && (
          <div role="alert" className="flex flex-col items-start gap-2 text-destructive">
            <span>{error}</span>
            <Button type="button" size="sm" variant="outline" onClick={() => load()}>Tentar de novo</Button>
          </div>
        )}
        {state === 'ready' && data && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">
                Campo de início da fase
                <select className={SELECT} value={startId} disabled={!canEdit || auto} onChange={(e) => setStartId(e.target.value)}>
                  <option value="">{auto ? (data.startFieldName ? `${data.startFieldName} (automático)` : 'Escolhido pelo nome') : 'Escolha um campo'}</option>
                  {withCurrent(data.candidates.start, data.startFieldId, data.startFieldName).map((o) => (
                    <option key={o.id} value={o.id}>{o.name} ({o.id})</option>
                  ))}
                </select>
              </label>
              <label className="flex min-w-0 flex-col gap-1 text-xs text-muted-foreground">
                Campo de fim da fase
                <select className={SELECT} value={endId} disabled={!canEdit || auto} onChange={(e) => setEndId(e.target.value)}>
                  <option value="">{auto ? (data.endFieldName ? `${data.endFieldName} (automático)` : 'Escolhido pelo nome') : 'Escolha um campo'}</option>
                  {withCurrent(data.candidates.end, data.endFieldId, data.endFieldName).map((o) => (
                    <option key={o.id} value={o.id}>{o.name} ({o.id})</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={auto} disabled={!canEdit} onCheckedChange={(v) => setAuto(v === true)} aria-label="Deixar o portal escolher pelo nome" />
              Deixar o portal escolher pelo nome
            </label>
            {data.warning && <p role="note" className="text-amber-700 dark:text-amber-300">{data.warning}</p>}
            {data.sample.total > 0 && (
              <p className="text-xs text-muted-foreground">
                Última sincronização: início preenchido em {data.sample.startFilled} de {data.sample.total} subtarefas; fim em {data.sample.endFilled} de {data.sample.total}.
              </p>
            )}
            {saved && <p role="status" className="text-xs text-muted-foreground">Salvo. Sincronize a squad para o cronograma usar os campos novos.</p>}
            {error && <p role="alert" className="text-destructive">{error}</p>}
          </>
        )}
      </div>
    </SectionCard>
  );
}

/** Feriados da squad: cadastrados uma vez; Capacidade, Cronograma e Planejamento descontam sozinhos. */
export function HolidaysCard({ squadId, canEdit }: { squadId: string; canEdit: boolean }) {
  const { holidays, loaded, failed, reload } = useSquadHolidays(squadId);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<SquadHoliday | null>(null);
  const [day, setDay] = useState('');
  const [label, setLabel] = useState('');
  const [recurring, setRecurring] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!day) { setError('Informe a data do feriado.'); return; }
    setBusy(true);
    setError(null);
    try {
      await addSquadHoliday(squadId, { day, label: label.trim() || null, recurring });
      setDay('');
      setLabel('');
      setAdding(false);
      await reload();
    } catch (err) {
      setError(err instanceof SquadHolidayError ? err.message : 'Não foi possível cadastrar o feriado agora.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (h: SquadHoliday) => {
    setBusy(true);
    setError(null);
    try {
      await removeSquadHoliday(squadId, h.id);
      await reload();
    } catch (err) {
      setError(err instanceof SquadHolidayError ? err.message : 'Não foi possível remover o feriado agora.');
    } finally {
      setBusy(false);
      setRemoving(null);
    }
  };

  // A lista mostra dia e mês: ordena por eles.
  const sorted = [...holidays].sort((a, b) => a.day.slice(5).localeCompare(b.day.slice(5)) || a.day.localeCompare(b.day));

  return (
    <SectionCard
      title="Feriados da squad"
      actions={canEdit ? (
        <Button type="button" size="sm" variant="outline" onClick={() => { setAdding((v) => !v); setError(null); }}>
          Adicionar feriado
        </Button>
      ) : undefined}
    >
      {adding && canEdit && (
        <form aria-label="Adicionar feriado" onSubmit={(e) => void submit(e)} className="flex flex-wrap items-end gap-3 border-b p-4">
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Dia
            <Input type="date" value={day} onChange={(e) => setDay(e.target.value)} className="h-9 w-[160px]" />
          </label>
          <label className="flex min-w-[160px] flex-1 flex-col gap-1 text-xs text-muted-foreground">
            Nome (opcional)
            <Input value={label} maxLength={120} onChange={(e) => setLabel(e.target.value)} placeholder="Ex.: Natal" className="h-9" />
          </label>
          <label className="flex items-center gap-2 pb-2 text-sm">
            <Checkbox checked={recurring} onCheckedChange={(v) => setRecurring(v === true)} aria-label="Repete todo ano" />
            Repete todo ano
          </label>
          <Button type="submit" size="sm" disabled={busy}>Cadastrar</Button>
        </form>
      )}
      {error && <p role="alert" className="px-4 pt-3 text-sm text-destructive">{error}</p>}
      {!loaded ? (
        <p role="status" className="p-4 text-sm text-muted-foreground">Carregando os feriados…</p>
      ) : failed ? (
        <div role="alert" className="flex flex-col items-start gap-2 p-4 text-sm text-destructive">
          <span>Não foi possível carregar os feriados da squad.</span>
          <Button type="button" size="sm" variant="outline" onClick={() => void reload()}>Tentar de novo</Button>
        </div>
      ) : sorted.length === 0 ? (
        <p className="p-4 text-sm text-muted-foreground">Nenhum feriado cadastrado. Sem feriados, Capacidade e Cronograma contam todos os dias úteis.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Dia</TableHead>
              <TableHead>Nome</TableHead>
              <TableHead className="text-right"><span className="sr-only">Ações</span></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.map((h) => (
              <TableRow key={h.id}>
                <TableCell className="tabular-nums">{formatHolidayDay(h)}</TableCell>
                <TableCell>{h.label || <span className="text-muted-foreground">Sem nome</span>}</TableCell>
                <TableCell className="text-right">
                  {canEdit && (
                    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setRemoving(h)}
                      aria-label={`Remover o feriado ${formatHolidayDay(h)}${h.label ? ` ${h.label}` : ''}`}>
                      Remover
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => { if (!o) setRemoving(null); }}
        tone="danger"
        title={removing ? `Remover o feriado ${formatHolidayDay(removing)}${removing.label ? ` ${removing.label}` : ''}?` : 'Remover o feriado?'}
        description={`${removing?.recurring ? 'Ele sai de todos os anos. ' : ''}O dia volta a contar como útil na Capacidade, no Cronograma e no Planejamento da squad.`}
        confirmLabel="Remover feriado"
        loading={busy}
        loadingLabel="Removendo…"
        keepOpenOnConfirm
        onConfirm={() => { if (removing) void remove(removing); }}
      />
    </SectionCard>
  );
}

/** Configurações › Datas: sprints, campos de data do Jira e feriados da squad. */
export function DatesSettings() {
  const { squadId } = useActiveSquad();
  return (
    <>
      <PageHeader title="Datas" subtitle="Sprints, campos de data do Jira e feriados da squad." />
      {!squadId ? (
        <Card className="p-6 text-sm text-muted-foreground" role="status">Escolha uma squad para configurar as datas.</Card>
      ) : (
        <div className="flex flex-col gap-4">
          <SectionCard title="Sprints">
            <div className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
              <span className="text-muted-foreground">As datas de cada sprint são lidas do Jira na sincronização da squad.</span>
              <Link href="/sprint-planner" className="font-semibold text-primary hover:underline">Planejar a próxima sprint</Link>
            </div>
          </SectionCard>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            {/* A área de Configurações é só da liderança; quem escreve é decidido pelo servidor (403 vira aviso). */}
            <JiraDateFieldsCard squadId={squadId} canEdit />
            <HolidaysCard squadId={squadId} canEdit />
          </div>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Os feriados ficam aqui uma vez para a squad. Capacidade, Cronograma e Planejamento descontam sozinhos; no Planejamento ainda dá para lançar um feriado extra só daquela sprint.
          </p>
        </div>
      )}
    </>
  );
}
