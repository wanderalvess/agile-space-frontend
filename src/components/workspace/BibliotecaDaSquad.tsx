'use client';

/** Biblioteca › Da squad: a liderança mantém, a squad inteira usa. */

import { useCallback, useEffect, useId, useState } from 'react';
import { Copy, ExternalLink, Library, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/page';
import { PAGE_CARD } from '@/components/page/styles';
import { ConfirmDialog, FOCUS_RING, IconButton, Modal, ModalButton, SelectField, StatusChip } from '@/components/room-kit';
import { copyToClipboard } from '@/lib/copy-to-clipboard';
import { normalizeHttpUrl, safeHref } from '@/lib/safe-url';
import { cn } from '@/lib/utils';
import { SNIPPET_LANGUAGES } from './SnippetLibrary';
import { squadLibraryApi, type SquadLibrary, type SquadLibraryInput, type SquadLibraryItem } from './squad-library-api';
import { Field, TEXT_AREA, TEXT_INPUT, WorkspaceSectionHeader } from './workspace-ui';

const EMPTY: SquadLibraryInput = { kind: 'ATALHO', title: '', description: '', url: '', content: '', language: 'sql' };

export function BibliotecaDaSquad({ squadId, squadName }: { squadId?: string; squadName?: string }) {
  const uid = useId();
  const [data, setData] = useState<SquadLibrary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<SquadLibraryInput>(EMPTY);
  const [editing, setEditing] = useState<SquadLibraryItem | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<SquadLibraryItem | null>(null);

  const load = useCallback(() => {
    if (!squadId) return undefined;
    let alive = true;
    squadLibraryApi.list(squadId).then(
      (d) => { if (alive) { setData(d); setError(null); } },
      (e: Error) => { if (alive) setError(e.message); },
    );
    return () => { alive = false; };
  }, [squadId]);
  useEffect(() => load(), [load]);

  function edit(item: SquadLibraryItem | null) {
    setEditing(item);
    setForm(item ? { ...item, description: item.description ?? '', url: item.url ?? '', content: item.content ?? '', language: item.language ?? 'other' } : EMPTY);
    setFormError(null);
    setOpen(true);
  }

  async function save() {
    if (!squadId || busy) return;
    const url = form.kind === 'ATALHO' ? normalizeHttpUrl(form.url ?? '') : null;
    if (!form.title.trim()) { setFormError('Dê um nome ao item.'); return; }
    if (form.kind === 'ATALHO' && !url) { setFormError('Informe um endereço válido, como wiki.suaempresa.com/ambientes.'); return; }
    if (form.kind === 'SNIPPET' && !form.content?.trim()) { setFormError('Cole o texto do snippet.'); return; }
    setBusy(true);
    setFormError(null);
    try {
      await squadLibraryApi.save(squadId, { ...form, url }, editing?.id);
      setOpen(false);
      load();
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!squadId || !toDelete) return;
    try {
      await squadLibraryApi.remove(squadId, toDelete.id);
      load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function copy(text: string) {
    if (await copyToClipboard(text)) toast.success('Copiado.');
    else toast.error('Não foi possível copiar.');
  }

  if (!squadId) return <EmptyState icon={Library} title="Você ainda não está em uma squad" description="Quando entrar, a biblioteca dela aparece aqui." />;

  return (
    <div className="flex w-full flex-col gap-4">
      <WorkspaceSectionHeader
        title={squadName ? `Da squad ${squadName.replace(/^squad\s+/i, '')}` : 'Da squad'}
        subtitle="Todo mundo da squad usa; quem lidera adiciona e muda"
        action={data?.podeEditar ? <ModalButton variant="primary" onClick={() => edit(null)}><Plus className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Adicionar</ModalButton> : undefined}
      />
      {error && !data ? (
        <ErrorState title="Não foi possível carregar a biblioteca da squad" description={error} onRetry={() => load()} />
      ) : !data ? (
        <LoadingSkeleton variant="table" rows={3} label="Carregando a biblioteca da squad" />
      ) : data.itens.length === 0 ? (
        <EmptyState icon={Library} title="Nada na biblioteca da squad" description={data.podeEditar ? 'Adicione os endereços dos ambientes, o SQL que todo mundo pede, o passo a passo do deploy.' : 'Peça à liderança para adicionar o que a squad usa sempre.'} />
      ) : (
        <ul className={cn(PAGE_CARD, 'm-0 list-none px-5 py-1')}>
          {data.itens.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border py-3 first:border-t-0">
              <span className="flex min-w-[10rem] flex-1 flex-col gap-0.5">
                <span className="break-words text-sm font-semibold text-foreground">{i.title}</span>
                {(i.description || i.url) && <span className="break-words text-[13px] text-muted-foreground">{i.description || i.url}</span>}
              </span>
              <StatusChip tone="neutral">{i.kind === 'ATALHO' ? 'Atalho' : SNIPPET_LANGUAGES.find((l) => l.value === i.language)?.label ?? 'Snippet'}</StatusChip>
              {i.kind === 'ATALHO' ? (
                <a href={safeHref(i.url ?? '')} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${i.title}`} className={cn('inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-border px-3 text-[13px] font-medium text-foreground hover:bg-accent max-sm:h-11', FOCUS_RING)}>
                  Abrir <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                </a>
              ) : (
                <ModalButton className="h-9 px-3 text-[13px]" aria-label={`Copiar ${i.title}`} onClick={() => void copy(i.content ?? '')}><Copy className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" /> Copiar</ModalButton>
              )}
              {data.podeEditar && (
                <span className="flex gap-1">
                  <IconButton size="sm" icon={Pencil} label={`Editar ${i.title}`} onClick={() => edit(i)} />
                  <IconButton size="sm" icon={Trash2} label={`Excluir ${i.title}`} onClick={() => setToDelete(i)} />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={open}
        onOpenChange={setOpen}
        size="md"
        icon={Library}
        title={editing ? 'Editar item da squad' : 'Adicionar à biblioteca da squad'}
        preventClose={busy}
        footer={<><ModalButton onClick={() => setOpen(false)} disabled={busy}>Cancelar</ModalButton><ModalButton variant="primary" onClick={() => void save()} disabled={busy}>Salvar</ModalButton></>}
      >
        <form className="flex flex-col gap-4 pt-2" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <Field label="O que é" htmlFor={`${uid}-kind`}>
            <SelectField id={`${uid}-kind`} value={form.kind} onChange={(v) => setForm({ ...form, kind: v as SquadLibraryInput['kind'] })} options={[{ value: 'ATALHO', label: 'Atalho (endereço)' }, { value: 'SNIPPET', label: 'Snippet (texto para copiar)' }]} className="h-[42px]" />
          </Field>
          <Field label="Nome" htmlFor={`${uid}-title`}>
            <input id={`${uid}-title`} value={form.title} maxLength={255} autoComplete="off" onChange={(e) => setForm({ ...form, title: e.target.value })} className={TEXT_INPUT} />
          </Field>
          {form.kind === 'ATALHO' ? (
            <Field label="Endereço" htmlFor={`${uid}-url`}>
              <input id={`${uid}-url`} value={form.url ?? ''} inputMode="url" autoComplete="off" onChange={(e) => setForm({ ...form, url: e.target.value })} className={TEXT_INPUT} />
            </Field>
          ) : (
            <>
              <Field label="Linguagem" htmlFor={`${uid}-lang`}>
                <SelectField id={`${uid}-lang`} value={form.language ?? 'other'} onChange={(language) => setForm({ ...form, language })} options={SNIPPET_LANGUAGES} className="h-[42px]" />
              </Field>
              <Field label="Texto" htmlFor={`${uid}-content`} hint="A squad inteira vê: não guarde senha nem chave aqui.">
                <textarea id={`${uid}-content`} value={form.content ?? ''} onChange={(e) => setForm({ ...form, content: e.target.value })} className={cn(TEXT_AREA, 'min-h-[160px] font-code text-[13px]')} />
              </Field>
            </>
          )}
          <Field label="Para que serve (opcional)" htmlFor={`${uid}-desc`}>
            <input id={`${uid}-desc`} value={form.description ?? ''} maxLength={500} autoComplete="off" onChange={(e) => setForm({ ...form, description: e.target.value })} className={TEXT_INPUT} />
          </Field>
          {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
        </form>
      </Modal>
      <ConfirmDialog open={!!toDelete} onOpenChange={(v) => { if (!v) setToDelete(null); }} tone="danger" icon={Trash2} title={`Excluir "${toDelete?.title ?? ''}"?`} description="Sai da biblioteca de toda a squad. Isso não pode ser desfeito." confirmLabel="Excluir" onConfirm={remove} />
    </div>
  );
}
