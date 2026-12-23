'use client';

import { useId, useState } from 'react';
import { PAGE_CARD } from '@/components/page/styles';
import { ModalButton } from '@/components/room-kit';
import { cn } from '@/lib/utils';
import { TEXT_INPUT } from './workspace-ui';

/** Anotar sem sair do Início: vira tarefa do Kanban ou nota. O texto só some depois de gravado. */
export function CapturaRapida({ onTask, onNote }: { onTask: (text: string) => Promise<boolean>; onNote: (text: string) => Promise<boolean> }) {
  const id = useId();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const ready = text.trim().length > 0 && !busy;

  async function send(run: (t: string) => Promise<boolean>, message: string) {
    if (!ready) return;
    setBusy(true);
    setDone(null);
    const ok = await run(text.trim());
    setBusy(false);
    if (ok) {
      setText('');
      setDone(message);
    }
  }

  return (
    <section aria-label="Captura rápida" className={cn(PAGE_CARD, 'flex flex-col gap-2.5 p-5')}>
      <h2 className="text-base font-bold text-foreground">Captura rápida</h2>
      <form className="flex flex-col gap-2.5" onSubmit={(e) => { e.preventDefault(); void send(onTask, 'Tarefa criada no Kanban.'); }}>
        <label htmlFor={id} className="text-[13px] text-muted-foreground">Anote sem sair daqui</label>
        <input id={id} value={text} onChange={(e) => { setText(e.target.value); setDone(null); }} maxLength={255} autoComplete="off" placeholder="Ex.: ligar para o PO" className={TEXT_INPUT} />
        <div className="flex flex-wrap gap-2">
          <ModalButton type="submit" variant="primary" disabled={!ready}>Virar tarefa</ModalButton>
          <ModalButton disabled={!ready} onClick={() => void send(onNote, 'Nota guardada.')}>Guardar como nota</ModalButton>
        </div>
      </form>
      <p role="status" className={done ? 'text-[13px] text-muted-foreground' : 'sr-only'}>{done}</p>
    </section>
  );
}
