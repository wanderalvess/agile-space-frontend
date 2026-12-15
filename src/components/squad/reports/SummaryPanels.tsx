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
import { Modal, ModalButton } from '@/components/room-kit';
import { useToast } from '@/hooks/use-toast';
import {
  REPORT_PANELS, SUMMARY_PANELS_PREF_KEY, defaultEpicKey, defaultSprintId, defaultVersionId, panelDef, resolveSummaryPanels,
  type ReportPanelId,
} from '@/lib/jira-reports';
import { hubHref } from '@/lib/squad-hub';
import { cn } from '@/lib/utils';
import { ReportPanel, type ReportContext } from './ReportPanel';
import { useReportChoices } from './useReportChoices';


export function SummaryPanels({ squadId }: { squadId: string }) {
  const { toast } = useToast();
  const [panels, setPanels] = useState<ReportPanelId[] | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Set<ReportPanelId>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    uiPreferencesApi.get(SUMMARY_PANELS_PREF_KEY).then(
      (value) => alive && setPanels(resolveSummaryPanels(value)),
      () => alive && setPanels(resolveSummaryPanels(null))
    );
    return () => {
      alive = false;
    };
  }, []);

  const shown = panels ?? [];
  const scopes = new Set(shown.map((id) => panelDef(id).scope));
  const { sprints, epics, versions } = useReportChoices(panels && shown.length > 0 ? squadId : '', {
    epics: scopes.has('epic'),
    versions: scopes.has('version'),
  });
  const ctx: ReportContext = {
    squadId,
    sprintId: defaultSprintId(sprints.data ?? []),
    epicKey: defaultEpicKey(epics.data ?? []),
    versionId: defaultVersionId(versions.data ?? []),
    days: 90,
  };

  const openPicker = () => {
    setDraft(new Set(shown));
    setOpen(true);
  };

  const save = async () => {
    const next = resolveSummaryPanels([...draft]);
    setSaving(true);
    try {
      await uiPreferencesApi.put(SUMMARY_PANELS_PREF_KEY, next);
      setPanels(next);
      setOpen(false);
    } catch (err: unknown) {
      toast({ title: 'Não foi possível salvar a escolha', description: (err as Error)?.message || 'Tente novamente.', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const toggle = (id: ReportPanelId) =>
    setDraft((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Sprints carregando ainda não dizem qual é a ativa: os painéis de sprint esperam para não piscar "sem sprint".
  const waitingChoices = shown.length > 0 && !sprints.data && !sprints.error;

  return (
    <section aria-label="Painéis da squad" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-foreground">Painéis</h2>
        <div className="flex items-center gap-3">
          <Link
            href={hubHref('metricas')}
            className="inline-flex items-center gap-1 rounded-md text-[13px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [.theme-totvs:not(.dark)_&]:text-foreground max-sm:min-h-11"
          >
            Todos os relatórios <ArrowUpRight className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          </Link>
          <ModalButton onClick={openPicker} disabled={!panels} className="h-9 gap-2 px-3 text-[13px] max-sm:min-h-11" title="Escolher quais painéis aparecem aqui">
            <SlidersHorizontal className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Escolher painéis
          </ModalButton>
        </div>
      </div>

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
      ) : shown.length === 0 ? (
        <div className={cn(PAGE_CARD, 'p-5 text-sm text-muted-foreground')}>
          Nenhum painel escolhido. Use <span className="font-semibold text-foreground">Escolher painéis</span> para montar o seu Resumo.
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {shown.map((id) => (
            <ReportPanel key={id} id={id} ctx={ctx} />
          ))}
        </div>
      )}

      <Modal
        open={open}
        onOpenChange={setOpen}
        icon={SlidersHorizontal}
        title="Painéis do Resumo"
        description="Marque o que você quer ver ao abrir a squad. A escolha é só sua e vale em qualquer navegador."
        footer={
          <>
            <ModalButton onClick={() => setOpen(false)} disabled={saving}>Cancelar</ModalButton>
            <ModalButton variant="primary" onClick={save} disabled={saving}>{saving ? 'Salvando…' : 'Salvar'}</ModalButton>
          </>
        }
      >
        <ul className="flex flex-col gap-1">
          {REPORT_PANELS.map((p) => (
            <li key={p.id}>
              <label className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 hover:bg-accent">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 shrink-0 accent-[hsl(var(--primary))]"
                  aria-label={p.title}
                  checked={draft.has(p.id)}
                  onChange={() => toggle(p.id)}
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-foreground">{p.title}</span>
                  <span className="block text-[13px] text-muted-foreground">{p.description}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </Modal>
    </section>
  );
}
