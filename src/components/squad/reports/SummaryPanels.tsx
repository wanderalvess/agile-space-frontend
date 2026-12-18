'use client';

/**
 * Painéis do Resumo da squad: cada pessoa escolhe quais relatórios do Jira quer ver ao abrir a tela. A escolha fica
 * guardada no servidor (vale em qualquer navegador). Sprint ativa, primeiro épico aberto e primeira versão não
 * lançada; para trocar, a aba Métricas tem os seletores.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, SlidersHorizontal } from 'lucide-react';
import { uiPreferencesApi } from '@/app/squad/jira-reports-api';
import { PAGE_CARD } from '@/components/page';
import { ModalButton } from '@/components/room-kit';
import { ResumoCard } from '@/components/squad/resumo/ResumoCard';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useToast } from '@/hooks/use-toast';
import {
  REPORT_PANELS, SUMMARY_PANELS_PREF_KEY, defaultEpicKey, defaultSprintIdOrActive, defaultVersionId, panelDef, resolveSummaryPanels,
  type ReportPanelId,
} from '@/lib/jira-reports';
import {
  SUMMARY_CARDS_PREF_KEY, SUMMARY_GOALS_PREF_KEY, availableCards, goalsOf, resolveSummaryCards, withGoals,
  type CardGoal, type ResumoCardId,
} from '@/lib/resumo-cards';
import { hubHref } from '@/lib/squad-hub';
import { cn } from '@/lib/utils';
import { ReportPanel, type ReportContext } from './ReportPanel';
import { useReportChoices } from './useReportChoices';
import { useSquadStore } from '@/store/useSquadStore';


export function SummaryPanels({ squadId, leadership = false }: { squadId: string; leadership?: boolean }) {
  const { toast } = useToast();
  const [panels, setPanels] = useState<ReportPanelId[] | null>(null);
  const [cards, setCards] = useState<ResumoCardId[] | null>(null);
  const [goals, setGoals] = useState<Record<string, CardGoal>>({});
  const [goalsStore, setGoalsStore] = useState<unknown>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Set<ReportPanelId>>(new Set());
  const [draftCards, setDraftCards] = useState<Set<ResumoCardId>>(new Set());
  const [draftGoals, setDraftGoals] = useState<Record<string, CardGoal>>({});
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    uiPreferencesApi.get(SUMMARY_PANELS_PREF_KEY).then(
      (value) => alive && setPanels(resolveSummaryPanels(value)),
      () => alive && setPanels(resolveSummaryPanels(null))
    );
    uiPreferencesApi.get(SUMMARY_CARDS_PREF_KEY).then(
      (value) => alive && setCards(resolveSummaryCards(value, leadership)),
      () => alive && setCards(resolveSummaryCards(null, leadership))
    );
    if (leadership) {
      uiPreferencesApi.get(SUMMARY_GOALS_PREF_KEY).then(
        (value) => {
          if (!alive) return;
          setGoalsStore(value);
          setGoals(goalsOf(value, squadId));
        },
        () => {}
      );
    }
    return () => {
      alive = false;
    };
  }, [leadership, squadId]);

  // Sprint ativa já sincronizada: os relatórios começam sem esperar a lista de sprints do Jira.
  const activeSprintId = useSquadStore((s) => (s.configSquadId === squadId ? s.config?.activeSprintId ?? null : null));
  const shown = panels ?? [];
  const scopes = new Set(shown.map((id) => panelDef(id).scope));
  const { sprints, epics, versions } = useReportChoices(panels && shown.length > 0 ? squadId : '', {
    epics: scopes.has('epic'),
    versions: scopes.has('version'),
  });
  const ctx: ReportContext = {
    squadId,
    sprintId: defaultSprintIdOrActive(sprints.data, activeSprintId),
    epicKey: defaultEpicKey(epics.data ?? []),
    versionId: defaultVersionId(versions.data ?? []),
    days: 90,
  };

  const openPicker = () => {
    setDraft(new Set(shown));
    setDraftCards(new Set(cards ?? []));
    setDraftGoals({ ...goals });
    setOpen(true);
  };

  const save = async () => {
    const next = resolveSummaryPanels([...draft]);
    const nextCards = resolveSummaryCards([...draftCards], leadership);
    // Meta só vale para cartão escolhido e com número; sem número a meta sai.
    const nextGoals: Record<string, CardGoal> = {};
    for (const id of nextCards) {
      const g = draftGoals[id];
      if (g && Number.isFinite(g.valor)) nextGoals[id] = { valor: g.valor, dono: g.dono.trim() };
    }
    setSaving(true);
    try {
      await uiPreferencesApi.put(SUMMARY_PANELS_PREF_KEY, next);
      await uiPreferencesApi.put(SUMMARY_CARDS_PREF_KEY, nextCards);
      if (leadership) {
        const store = withGoals(goalsStore, squadId, nextGoals);
        await uiPreferencesApi.put(SUMMARY_GOALS_PREF_KEY, store);
        setGoalsStore(store);
        setGoals(nextGoals);
      }
      setPanels(next);
      setCards(nextCards);
      setVersion((v) => v + 1);
      setOpen(false);
    } catch (err: unknown) {
      toast({ title: 'Não foi possível salvar a escolha', description: (err as Error)?.message || 'Tente novamente.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const toggleCard = (id: ResumoCardId) =>
    setDraftCards((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const setGoal = (id: ResumoCardId, patch: Partial<{ valor: string; dono: string }>) =>
    setDraftGoals((prev) => {
      const cur = prev[id] ?? { valor: NaN, dono: '' };
      const next = { ...prev };
      const valor = patch.valor === undefined ? cur.valor : patch.valor.trim() === '' ? NaN : Number(patch.valor);
      const dono = patch.dono ?? cur.dono;
      if (Number.isNaN(valor) && !dono) delete next[id];
      else next[id] = { valor, dono };
      return next;
    });

  const toggle = (id: ReportPanelId) =>
    setDraft((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Sprints carregando ainda não dizem qual é a ativa: os painéis de sprint esperam para não piscar "sem sprint".
  const waitingChoices = shown.length > 0 && !sprints.data && !sprints.error && ctx.sprintId == null;

  const cardList = cards ?? [];
  const inputCls = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <section aria-label="Meu painel" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-foreground">Meu painel</h2>
        <div className="flex items-center gap-3">
          <Link
            href={hubHref('metricas')}
            className="inline-flex items-center gap-1 rounded-md text-[13px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [.theme-totvs:not(.dark)_&]:text-foreground max-sm:min-h-11"
          >
            Todos os relatórios <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </Link>
          <ModalButton onClick={openPicker} disabled={!panels || !cards} className="h-9 gap-2 px-3 text-[13px] max-sm:min-h-11" title="Escolher o que aparece no seu painel">
            <SlidersHorizontal className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Editar painel
          </ModalButton>
        </div>
      </div>

      {cards && cardList.length > 0 && (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:[&>*:last-child:nth-child(odd)]:col-span-2">
          {cardList.map((id) => (
            <ResumoCard key={`${id}-${version}`} squadId={squadId} cardId={id} />
          ))}
        </div>
      )}

      {!panels || waitingChoices ? (
        <div aria-busy="true" aria-label="Carregando os painéis" className={cn(PAGE_CARD, 'h-[340px] animate-pulse motion-reduce:animate-none')} />
      ) : sprints.error ? (
        <div className={cn(PAGE_CARD, 'p-5 text-sm')} role="alert">
          <p className="font-semibold text-foreground">Os painéis do Jira não abriram.</p>
          <p className="mt-1 text-muted-foreground">{sprints.error}</p>
          <button type="button" onClick={sprints.reload} className="mt-2 rounded-md text-[13px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Tentar de novo
          </button>
        </div>
      ) : shown.length === 0 && cardList.length === 0 ? (
        <div className={cn(PAGE_CARD, 'p-5 text-sm text-muted-foreground')}>
          Nada escolhido ainda. Use <span className="font-semibold text-foreground">Editar painel</span> para montar o seu Resumo.
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {shown.map((id) => (
            <ReportPanel key={id} id={id} ctx={ctx} compact />
          ))}
        </div>
      )}

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          <SheetHeader className="border-b border-border p-5 text-left">
            <SheetTitle>Editar painel</SheetTitle>
            <SheetDescription>Escolha o que você quer ver ao abrir a squad. A escolha é só sua e vale em qualquer navegador.</SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto p-5">
            <h3 className="text-sm font-bold text-foreground">Indicadores do dia</h3>
            <p className="text-[13px] text-muted-foreground">Sempre fechados em hoje. Sem base de dados o cartão diz “Sem dado”.</p>
            <ul className="mt-2 flex flex-col gap-1">
              {availableCards(leadership).map((c) => {
                const checked = draftCards.has(c.id);
                const g = draftGoals[c.id];
                return (
                  <li key={c.id} className="rounded-lg px-2 py-2 hover:bg-accent">
                    <label className="flex cursor-pointer items-start gap-3">
                      <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]" aria-label={c.title} checked={checked} onChange={() => toggleCard(c.id)} />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-foreground">{c.title}</span>
                        <span className="block text-[13px] text-muted-foreground">{c.whenToUse}</span>
                      </span>
                    </label>
                    {leadership && c.goal && checked && (
                      <div className="mt-2 grid grid-cols-2 gap-2 pl-7">
                        <label className="text-xs text-muted-foreground">
                          Meta
                          <input type="number" min={0} inputMode="decimal" className={inputCls} aria-label={`Meta de ${c.title}`}
                            value={g && Number.isFinite(g.valor) ? g.valor : ''} onChange={(e) => setGoal(c.id, { valor: e.target.value })} />
                        </label>
                        <label className="text-xs text-muted-foreground">
                          Dono da meta
                          <input type="text" maxLength={80} className={inputCls} aria-label={`Dono da meta de ${c.title}`}
                            value={g?.dono ?? ''} onChange={(e) => setGoal(c.id, { dono: e.target.value })} />
                        </label>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            <h3 className="mt-5 text-sm font-bold text-foreground">Relatórios do Jira</h3>
            <ul className="mt-2 flex flex-col gap-1">
              {REPORT_PANELS.map((p) => (
                <li key={p.id}>
                  <label className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-accent">
                    <input type="checkbox" className="mt-1 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]" aria-label={p.title} checked={draft.has(p.id)} onChange={() => toggle(p.id)} />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-foreground">{p.title}</span>
                      <span className="block text-[13px] text-muted-foreground">{p.description}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
          <SheetFooter className="flex-row justify-end gap-2 border-t border-border p-4">
            <ModalButton onClick={() => setOpen(false)} disabled={saving}>Cancelar</ModalButton>
            <ModalButton variant="primary" onClick={save} disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</ModalButton>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </section>
  );
}
