'use client';

import { useState } from 'react';
import { ModalButton, FIELD } from '@/components/room-kit';
import { cn } from '@/lib/utils';

/** Preenche os dias de todo mundo de uma vez; quem for diferente se ajusta depois, na linha da pessoa. */
export function FillDays({ weekdays, people, onFill }: { weekdays: number; people: number; onFill: (cod: number, reg: number) => Promise<void> }) {
  const [reg, setReg] = useState('0');
  const [cod, setCod] = useState(String(Math.min(31, weekdays)));
  const [saving, setSaving] = useState(false);
  const c = Number(cod);
  const r = Number(reg);
  const valid = cod !== '' && reg !== '' && [c, r].every((n) => Number.isInteger(n) && n >= 0 && n <= 31);
  const over = valid && c + r > weekdays;
  const input = cn(FIELD, 'h-9 w-[76px] px-2 text-right tabular-nums');
  return (
    <div className="flex flex-wrap items-end gap-3 border-t border-border px-4 py-3 sm:px-5" data-testid="preencher-dias">
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        Dias cod./teste
        <input type="number" min={0} max={31} step={1} className={input} value={cod} onChange={(e) => setCod(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-xs font-medium text-muted-foreground">
        Dias regressivo
        <input type="number" min={0} max={31} step={1} className={input} value={reg} onChange={(e) => setReg(e.target.value)} />
      </label>
      <ModalButton
        disabled={!valid || saving || people === 0}
        onClick={() => { setSaving(true); void onFill(c, r).finally(() => setSaving(false)); }}
      >
        {saving ? 'Aplicando…' : `Aplicar a ${people === 1 ? '1 pessoa' : `${people} pessoas`}`}
      </ModalButton>
      <p className={cn('min-w-[12rem] flex-1 text-xs', over ? 'font-semibold text-amber-800 dark:text-amber-300' : 'text-muted-foreground')}>
        {over
          ? `Soma ${c + r} dias, mas a sprint tem ${weekdays} de segunda a sexta.`
          : `A sprint tem ${weekdays} dias de segunda a sexta. Não tire os feriados: eles já são descontados à parte.`}
      </p>
    </div>
  );
}
