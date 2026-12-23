'use client';

/** Criar ou alterar um trabalho feito fora do Jira (MEU-n): nome, data, horas, stack e observação, só da pessoa. */

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MAX_OBS, STACKS, isoDay, type WorkItem } from '@/lib/meu-trabalho';
import { meuTrabalhoApi } from './meu-trabalho-api';
import { FIELD_LABEL, TEXT_INPUT } from './workspace-ui';

// Mesmos campos e rótulos do resto do Meu espaço (kit em workspace-ui).
const FIELD = TEXT_INPUT;
const LABEL = 'flex min-w-0 flex-col gap-1.5';

interface Props {
  open: boolean;
  /** Ausente = criar um novo. */
  item?: WorkItem | null;
  /** Nome já preenchido num trabalho novo (vem de uma tarefa do Kanban). */
  initialTitle?: string;
  onOpenChange: (open: boolean) => void;
  onSaved: (item: WorkItem) => void;
  onDeleted: (chave: string) => void;
}

export function TrabalhoManualDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-w-lg">
        {/* O conteúdo nasce a cada abertura: o formulário começa com os valores do item, sem efeito para copiar. */}
        <ManualForm {...props} />
      </DialogContent>
    </Dialog>
  );
}

function ManualForm({ item, initialTitle, onOpenChange, onSaved, onDeleted }: Props) {
  const [titulo, setTitulo] = useState(item?.titulo ?? initialTitle?.slice(0, 200) ?? '');
  const [data, setData] = useState(item?.ultimoDia ?? isoDay(new Date()));
  const [horas, setHoras] = useState(item ? String(item.horas).replace('.', ',') : '');
  const [stack, setStack] = useState(item?.stack ?? '');
  const [obs, setObs] = useState(item?.observacao ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  async function save() {
    const h = horas.trim() === '' ? 0 : Number(horas.replace(',', '.'));
    if (!titulo.trim()) { setError('Escreva o que foi feito.'); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) { setError('Escolha a data.'); return; }
    if (!Number.isFinite(h) || h < 0 || h > 999) { setError('Horas inválidas.'); return; }
    setBusy(true);
    setError(null);
    try {
      const body = { titulo: titulo.trim(), data, horas: h, stack, observacao: obs.trim() };
      const saved = item ? await meuTrabalhoApi.updateManual(item.chave, body) : await meuTrabalhoApi.createManual(body);
      onSaved(saved);
      onOpenChange(false);
    } catch (e) {
      setError((e as Error)?.message || 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!item) return;
    setBusy(true);
    setError(null);
    try {
      await meuTrabalhoApi.deleteManual(item.chave);
      onDeleted(item.chave);
      onOpenChange(false);
    } catch (e) {
      setError((e as Error)?.message || 'Não foi possível excluir.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
        <DialogHeader>
          <DialogTitle>{item ? `Trabalho ${item.chave}` : 'Trabalho fora do Jira'}</DialogTitle>
          <DialogDescription>
            Para o que você fez e não está registrado no Jira (apoio, reunião, estudo…). Ganha um número próprio, MEU-…, e fica só para você.
          </DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <label className={LABEL}><span className={FIELD_LABEL}>O que foi feito</span>
            <input className={FIELD} maxLength={200} value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Apoio ao suporte no faturamento" autoFocus />
          </label>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className={LABEL}><span className={FIELD_LABEL}>Data</span>
              <input className={FIELD} type="date" value={data} onChange={(e) => setData(e.target.value)} />
            </label>
            <label className={LABEL}><span className={FIELD_LABEL}>Horas</span>
              <input className={FIELD} inputMode="decimal" value={horas} onChange={(e) => setHoras(e.target.value)} placeholder="0" />
            </label>
            <label className={LABEL}><span className={FIELD_LABEL}>Stack</span>
              <select className={FIELD} value={stack} onChange={(e) => setStack(e.target.value)}>
                <option value="">Escolher…</option>
                {STACKS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          </div>
          <label className={LABEL}><span className={FIELD_LABEL}>Observação</span>
            <input className={FIELD} maxLength={MAX_OBS} value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Opcional" />
          </label>
          {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2 sm:justify-between">
            {item ? (
              confirmDelete ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-foreground">Excluir {item.chave}?</span>
                  <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={() => void remove()}>Excluir</Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>Não</Button>
                </div>
              ) : (
                <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>Excluir</Button>
              )
            ) : <span />}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
              <Button type="submit" disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</Button>
            </div>
          </DialogFooter>
        </form>
    </>
  );
}
