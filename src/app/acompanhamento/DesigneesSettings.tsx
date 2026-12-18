'use client';

import { useId, useState } from 'react';
import { ChevronDown, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { SquadDesignees } from './api';
import type { DesigneesState } from './useDesignees';

interface Props {
  squad: SquadDesignees;
  state: DesigneesState;
}

type Busy = 'add' | { remove: string } | null;
const OTHER = '__email__';

/**
 * "Quem mais vê esta tela": a liderança da squad libera o Acompanhamento a outras pessoas, só para ver. Quem é designado
 * vê as horas de todas as pessoas da squad, mas não vira liderança, não recebe os avisos e não mexe no Google Chat.
 */
export function DesigneesSettings({ squad, state }: Props) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);

  const count = squad.designees.length;
  const byEmail = pick === OTHER;
  const canAdd = busy === null && (byEmail ? email.trim().length > 0 : pick.length > 0);

  async function run(next: Exclude<Busy, null>, action: () => Promise<void>) {
    setBusy(next);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Não foi possível concluir agora.');
    } finally {
      setBusy(null);
    }
  }

  const onAdd = () =>
    run('add', async () => {
      await state.add(squad.squadId, byEmail ? { email: email.trim() } : { userId: pick });
      setPick('');
      setEmail('');
    });

  return (
    <div className="border-t border-border px-5 py-3 text-[13px]">
      <button
        type="button"
        className="flex min-h-11 w-full items-center gap-2 py-1 text-left"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <Users className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-foreground">Quem mais vê esta tela</span>
          <span className={cn('whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium', count > 0 ? 'border-primary/40 bg-primary/10 text-foreground' : 'border-border text-muted-foreground')}>
            {count === 0 ? 'Só a liderança' : `${count} ${count === 1 ? 'pessoa' : 'pessoas'}`}
          </span>
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', open && 'rotate-180')} strokeWidth={1.5} aria-hidden="true" />
      </button>

      {open && (
        <div id={panelId} className="flex flex-col gap-3 pb-2 pt-1">
          <p className="text-muted-foreground">
            Libere o Acompanhamento desta squad a outra pessoa que for fazer esse serviço. Ela só vê as horas: não vira liderança, não recebe os avisos e não mexe no Google Chat.
          </p>
          <p role="note" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-amber-900 dark:text-amber-200">
            Quem for liberado vê as horas lançadas por todas as pessoas da squad. Libere só quem precisa.
          </p>

          {count > 0 && (
            <ul className="flex flex-col divide-y divide-border" aria-label="Pessoas liberadas">
              {squad.designees.map((d) => (
                <li key={d.userId} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="flex min-w-0 flex-col">
                    <span className="font-semibold text-foreground">{d.name}</span>
                    {d.outsideSquad && (
                      <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">fora da squad</span>
                    )}
                    <span className="text-muted-foreground">
                      {d.email ? `${d.email} · ` : ''}
                      {d.grantedByName ? `liberado por ${d.grantedByName}` : 'liberado pela liderança'}
                    </span>
                  </span>
                  {confirmRemove === d.userId ? (
                    <span className="flex flex-wrap items-center gap-2" role="group" aria-label={`Confirmar a retirada do acesso de ${d.name}`}>
                      <span className="text-foreground">Tirar o acesso de {d.name}?</span>
                      <Button
                        variant="outline"
                        className="min-h-11"
                        disabled={busy !== null}
                        onClick={async () => {
                          setConfirmRemove(null);
                          await run({ remove: d.userId }, () => state.remove(squad.squadId, d.userId));
                        }}
                      >
                        Sim, tirar
                      </Button>
                      <Button variant="ghost" className="min-h-11" onClick={() => setConfirmRemove(null)}>
                        Cancelar
                      </Button>
                    </span>
                  ) : (
                    <Button variant="ghost" className="min-h-11" disabled={busy !== null} onClick={() => setConfirmRemove(d.userId)} aria-label={`Tirar o acesso de ${d.name}`}>
                      Tirar acesso
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${panelId}-pick`} className="font-semibold text-foreground">
              Liberar para
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <select
                id={`${panelId}-pick`}
                value={pick}
                onChange={(e) => setPick(e.target.value)}
                disabled={busy !== null}
                className="min-h-11 min-w-[14rem] flex-1 rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">Escolha uma pessoa…</option>
                {squad.candidates.map((c) => (
                  <option key={c.userId} value={c.userId}>
                    {c.name}
                    {c.email ? ` · ${c.email}` : ''}
                  </option>
                ))}
                <option value={OTHER}>Outra pessoa, pelo e-mail…</option>
              </select>
              {byEmail && (
                <Input
                  type="email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nome@empresa.com.br"
                  aria-label="E-mail da conta no portal"
                  className="min-h-11 min-w-[14rem] flex-1"
                  disabled={busy !== null}
                />
              )}
              <Button className="min-h-11" onClick={onAdd} disabled={!canAdd}>
                {busy === 'add' ? 'Liberando…' : 'Liberar'}
              </Button>
            </div>
            <p className="text-muted-foreground">
              A lista mostra quem da squad já entrou no portal. Para alguém de fora da squad, use o e-mail da conta: a pessoa precisa já ter entrado uma vez. Ela recebe um aviso no sino.
            </p>
          </div>

          {error && (
            <p role="alert" className="text-amber-900 dark:text-amber-200">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
