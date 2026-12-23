'use client';

import { useEffect, useState } from 'react';
import { Link2, Loader2, Pencil } from 'lucide-react';
import { FIELD, Modal, ModalButton } from '@/components/room-kit';
import { errorMessage } from '@/lib/ceremony-api';
import { sprintPlanApi, type PatchPlanRequest, type PlanView } from '@/lib/sprint-planner/api';
import { validatePlanForm } from '@/lib/sprint-planner/format';

const LABEL = 'text-[13px] font-semibold text-foreground';

/** Corrige nome e datas do planejamento e liga à sprint do Jira o que foi criado à mão. */
export function EditPlanDialog({
  open,
  onOpenChange,
  plan,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  plan: PlanView;
  /** Devolve true se gravou. */
  onSave: (body: Omit<PatchPlanRequest, 'version'>) => Promise<boolean>;
}) {
  const { name, startDate, endDate, jiraSprintId } = plan.sprint;
  const [form, setForm] = useState({ sprintName: name, startDate, endDate });
  const [link, setLink] = useState<{ id: string; name: string | null; goal: string | null } | null>(null);
  const [fetching, setFetching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setForm({ sprintName: name, startDate, endDate });
    setLink(null);
    setNotice(null);
    setError(null);
    // Só ao abrir: uma atualização do plano com o diálogo aberto não pode apagar o que a pessoa digitou.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const fetchNext = async () => {
    setFetching(true);
    setError(null);
    try {
      const next = await sprintPlanApi.nextSprint(plan.squadId);
      if (!next.found || !next.jiraSprintId) {
        setNotice('Nenhuma sprint futura encontrada no Jira.');
        return;
      }
      setLink({ id: next.jiraSprintId, name: next.name, goal: next.goal });
      setForm((f) => ({
        sprintName: next.name || f.sprintName,
        startDate: next.startDate?.slice(0, 10) || f.startDate,
        endDate: next.endDate?.slice(0, 10) || f.endDate,
      }));
      setNotice(`Ao salvar, este planejamento fica ligado a “${next.name ?? next.jiraSprintId}”. Depois não dá para trocar de sprint.`);
    } catch (e) {
      setError(errorMessage(e, 'Não foi possível buscar a próxima sprint no Jira.'));
    } finally {
      setFetching(false);
    }
  };

  const submit = async () => {
    const invalid = validatePlanForm(form);
    if (invalid) { setError(invalid); return; }
    setSaving(true);
    setError(null);
    const ok = await onSave({
      sprintName: form.sprintName.trim(),
      startDate: form.startDate,
      endDate: form.endDate,
      ...(link ? { jiraSprintId: link.id, jiraGoal: link.goal ?? undefined } : {}),
    });
    setSaving(false);
    if (ok) onOpenChange(false);
  };

  const datesChanged = form.startDate !== startDate || form.endDate !== endDate;

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      icon={Pencil}
      title="Editar planejamento"
      description="Nome e datas da sprint. A capacidade é recalculada na hora."
      preventClose={saving}
      footer={
        <>
          <ModalButton onClick={() => onOpenChange(false)} disabled={saving}>Cancelar</ModalButton>
          <ModalButton variant="primary" onClick={() => void submit()} disabled={saving || fetching}>{saving ? 'Salvando…' : 'Salvar'}</ModalButton>
        </>
      }
    >
      <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <label className="flex flex-col gap-1.5">
          <span className={LABEL}>Sprint</span>
          <input className={`${FIELD} h-10`} value={form.sprintName} maxLength={255} required onChange={(e) => setForm({ ...form, sprintName: e.target.value })} />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className={LABEL}>Início</span>
            <input type="date" className={`${FIELD} h-10`} value={form.startDate} required onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className={LABEL}>Fim</span>
            <input type="date" className={`${FIELD} h-10`} value={form.endDate} min={form.startDate || undefined} required onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </label>
        </div>
        {datesChanged && (
          <p className="text-xs text-muted-foreground">
            Ausências e feriados fora do novo período deixam de contar. Subtarefa com data fora dele aparece como aviso na Distribuição.
          </p>
        )}
        {!jiraSprintId && (
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <p className="text-[13px] text-muted-foreground">Este planejamento foi criado à mão e não está ligado a uma sprint do Jira.</p>
            <ModalButton className="w-fit" onClick={() => void fetchNext()} disabled={fetching || saving || !!link}>
              {fetching ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" strokeWidth={1.5} /> : <Link2 aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />}
              {fetching ? 'Buscando no Jira…' : 'Ligar à próxima sprint do Jira'}
            </ModalButton>
          </div>
        )}
        {notice && <p role="status" className="text-[13px] text-foreground">{notice}</p>}
        {error && <p role="alert" className="rounded-[10px] bg-red-500/10 px-3 py-2 text-[13px] text-red-700 dark:text-red-300">{error}</p>}
        <button type="submit" className="sr-only" tabIndex={-1}>Salvar</button>
      </form>
    </Modal>
  );
}
