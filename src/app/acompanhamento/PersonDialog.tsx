'use client';

import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { copyToClipboard } from '@/lib/copy-to-clipboard';
import type { PersonHours, SquadHours } from './api';
import { deliveredText, formatHours, habitText, oneOnOneSummary, openText, riskText } from './hours-model';

interface Props {
  squad: SquadHours;
  person: PersonHours | null;
  days: string[];
  onClose: () => void;
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

/** Detalhe de uma pessoa: onde as horas foram, tarefas da sprint e o resumo para a conversa 1:1 (com botão de copiar). */
export function PersonDialog({ squad, person, days, onClose }: Props) {
  const { toast } = useToast();
  const [copying, setCopying] = useState(false);
  if (!person) return null;

  const summary = oneOnOneSummary({ person, days, squadName: squad.name || squad.squadId, sprintName: squad.sprint?.name ?? null, risks: squad.risks });
  const delivered = person.sprint ? deliveredText(person.sprint) : null;
  const open = person.sprint ? openText(person.sprint) : null;
  const mine = squad.risks.filter((r) => person.soleOwnerOf.includes(r.parentKey));
  const maxType = person.byType.reduce((m, t) => Math.max(m, t.hours), 0);

  const copy = async () => {
    setCopying(true);
    const ok = await copyToClipboard(summary);
    setCopying(false);
    toast(ok ? { title: 'Resumo copiado', description: 'Cole onde você registra o 1:1.' } : { variant: 'destructive', title: 'Não foi possível copiar', description: 'Selecione o texto e copie manualmente.' });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{person.name}</DialogTitle>
          <DialogDescription>
            {squad.name || squad.squadId} · {habitText(person)} · {person.hours.every((h) => h === null) ? 'horas não lidas' : `${formatHours(person.total)} no período`}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-5">
          <Block title="Onde as horas foram">
            {person.byType.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sem lançamento no período.</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {person.byType.map((t) => (
                  <li key={t.type} className="flex items-center gap-3 text-sm">
                    <span className="w-32 shrink-0 truncate text-foreground">{t.type}</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${maxType > 0 ? Math.max(4, (t.hours / maxType) * 100) : 0}%` }} />
                    </span>
                    <span className="w-12 shrink-0 text-right tabular-nums text-muted-foreground">{formatHours(t.hours)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Block>

          <Block title={`Tarefas da sprint${squad.sprint?.name ? ` (${squad.sprint.name})` : ''}`}>
            {delivered || open ? (
              <ul className="flex flex-col gap-1 text-sm text-foreground">
                {delivered && <li>{delivered}</li>}
                {open && <li>{open}</li>}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">{squad.sprint ? 'Sem tarefas desta pessoa na sprint lida.' : 'A sprint desta squad ainda não foi lida.'}</p>
            )}
          </Block>

          {mine.length > 0 && (
            <Block title="Entregas que dependem só desta pessoa">
              <ul className="flex flex-col gap-1 text-sm text-foreground">
                {mine.map((r) => (
                  <li key={r.parentKey}>{riskText(r)}</li>
                ))}
              </ul>
            </Block>
          )}

          <Block title="Resumo para o 1:1">
            <pre className="whitespace-pre-wrap rounded-lg border border-border bg-muted/40 p-3 font-sans text-[13px] leading-relaxed text-foreground">{summary}</pre>
            <div>
              <Button className="min-h-11" onClick={copy} disabled={copying}>
                <Copy className="mr-2 h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                Copiar resumo
              </Button>
            </div>
          </Block>
        </div>
      </DialogContent>
    </Dialog>
  );
}
