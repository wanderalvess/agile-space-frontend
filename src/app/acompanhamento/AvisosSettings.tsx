'use client';

import { useId, useState } from 'react';
import { BellRing, ChevronDown } from 'lucide-react';
import { PAGE_CARD } from '@/components/page';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import type { AvisosState } from './useAvisos';

/**
 * "Meus avisos": o que a pessoa da liderança quer receber no sino, squad por squad, e se prefere um aviso só por dia
 * com todas as squads. Vale só para o sino de quem escolhe; o Google Chat é da squad e se liga na própria squad.
 * Cada escolha é gravada na hora.
 */
export function AvisosSettings({ state }: { state: AvisosState }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { avisos, save } = state;
  if (!avisos || avisos.squads.length === 0) return null;

  const total = avisos.squads.length * 2;
  const on = avisos.squads.reduce((n, s) => n + (s.hoursDigest ? 1 : 0) + (s.riskAlert ? 1 : 0), 0);
  const summary = on === total ? 'Tudo ligado' : on === 0 ? 'Tudo desligado' : `${on} de ${total} ligados`;

  async function change(patch: Parameters<AvisosState['save']>[0]) {
    setError(null);
    setSaving(true);
    try {
      await save(patch);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Não foi possível salvar a escolha agora.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={cn(PAGE_CARD, 'px-5 py-3 text-[13px]')} aria-label="Meus avisos">
      <button
        type="button"
        className="flex min-h-11 w-full items-center gap-2 py-1 text-left"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        <BellRing className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-foreground">Meus avisos no sino</span>
          <span className={cn('whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium', on === total ? 'border-primary/40 bg-primary/10 text-foreground' : 'border-border text-muted-foreground')}>
            {summary}
          </span>
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', open && 'rotate-180')} strokeWidth={1.5} aria-hidden="true" />
      </button>

      {open && (
        <div id={panelId} className="flex flex-col gap-3 pb-2 pt-1">
          <p className="text-muted-foreground">
            Escolha o que chega no seu sino, squad por squad. Isso vale só para você: os outros da liderança e o Google Chat da squad seguem como estão.
          </p>

          <ul className="flex flex-col divide-y divide-border">
            {avisos.squads.map((s) => (
              <li key={s.squadId} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                <span className="min-w-0 font-semibold text-foreground">
                  <span className="truncate">{s.name || s.key}</span>
                  {s.name && s.name !== s.key && <span className="ml-2 font-normal text-muted-foreground">{s.key}</span>}
                </span>
                <div className="flex flex-col sm:flex-row sm:items-center sm:gap-6">
                  <Toggle
                    label="Horas do dia anterior"
                    squad={s.name || s.key}
                    checked={s.hoursDigest}
                    disabled={saving}
                    onChange={(v) => change({ squads: [{ squadId: s.squadId, hoursDigest: v }] })}
                  />
                  <Toggle
                    label="Entregas com dono único"
                    squad={s.name || s.key}
                    checked={s.riskAlert}
                    disabled={saving}
                    onChange={(v) => change({ squads: [{ squadId: s.squadId, riskAlert: v }] })}
                  />
                </div>
              </li>
            ))}
          </ul>

          {avisos.squads.length > 1 && (
            <div className="border-t border-border pt-2">
              <Toggle
                label="Juntar as squads num aviso só por dia"
                squad="todas as squads"
                checked={avisos.consolidate}
                disabled={saving}
                onChange={(v) => change({ consolidate: v })}
              />
              <p className="pb-1 text-muted-foreground">
                Em vez de um aviso por squad, você recebe um com todas, dizendo quem ficou com 0h em cada uma.
              </p>
            </div>
          )}

          {error && (
            <p role="alert" className="text-amber-900 dark:text-amber-200">
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function Toggle({ label, squad, checked, disabled, onChange }: { label: string; squad: string; checked: boolean; disabled: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center gap-3">
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} aria-label={`${label}, ${squad}`} />
      <label htmlFor={id} className="cursor-pointer text-foreground">
        {label}
      </label>
    </div>
  );
}
