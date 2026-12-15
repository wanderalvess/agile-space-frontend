'use client';

import { useState } from 'react';
import { GitMerge } from 'lucide-react';
import { Modal, ModalButton } from '@/components/room-kit';
import { Badge } from '@/components/ui/badge';
import type { UnifyChoice, UnifyMembersBody } from '@/app/squad/api';
import type { SquadMember } from '@/lib/types';
import { cn } from '@/lib/utils';
import { formatHours } from '@/lib/roster/numbers';
import { ICON_STROKE } from './styles';

type Side = 'a' | 'b';
type Field = 'role' | 'hours' | 'access' | 'email';

const FIELDS: { id: Field; label: string; show: (m: SquadMember) => string }[] = [
  { id: 'role', label: 'Papel', show: (m) => m.role || 'Sem papel definido' },
  { id: 'hours', label: 'Horas por dia', show: (m) => (m.capacityHoursPerDay != null ? `${formatHours(m.capacityHoursPerDay)} h` : 'Padrão do sistema') },
  { id: 'access', label: 'Acesso (conta vinculada)', show: (m) => (m.claimedByUid ? 'Conta vinculada' : 'Sem conta vinculada') },
  { id: 'email', label: 'E-mail', show: (m) => m.email || '—' },
];

interface UnifyDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  a: SquadMember | null;
  b: SquadMember | null;
  saving: boolean;
  onConfirm: (body: UnifyMembersBody) => void;
}

/**
 * Unificar duas linhas do Time que são a mesma pessoa: lado a lado, escolhe-se a conta que fica e, campo a campo, de qual
 * linha vem o valor. Nada é apagado: histórico e vínculos da linha que sai passam para a que fica (só a liderança chega aqui).
 */
export function UnifyDialog({ open, onOpenChange, a, b, saving, onConfirm }: UnifyDialogProps) {
  const [keep, setKeep] = useState<Side>('a');
  const [picks, setPicks] = useState<Record<Field, Side>>({ role: 'a', hours: 'a', access: 'a', email: 'a' });
  if (!a || !b) return null;
  const rows = { a, b };
  const toChoice = (side: Side): UnifyChoice => (side === keep ? 'keep' : 'drop');

  const confirm = () =>
    onConfirm({
      keepId: rows[keep].jiraAccountId,
      dropId: rows[keep === 'a' ? 'b' : 'a'].jiraAccountId,
      choices: { role: toChoice(picks.role), hours: toChoice(picks.hours), access: toChoice(picks.access), email: toChoice(picks.email) },
    });

  const radio = (name: string, value: Side, current: Side, onPick: () => void, label: string) => (
    <label className={cn('flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-[13px]', current === value ? 'border-primary bg-primary/5 font-semibold' : 'border-border')}>
      <input type="radio" name={name} checked={current === value} onChange={onPick} className="accent-[hsl(var(--primary))]" aria-label={`${name}: ${label}`} />
      <span className="min-w-0 truncate">{label}</span>
    </label>
  );

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      icon={GitMerge}
      title={`Unificar ${a.displayName}`}
      description="As duas linhas são a mesma pessoa (mesma conta do Jira ou mesmo e-mail). Escolha o que fica: nada é apagado e o histórico é somado."
      preventClose={saving}
      footer={
        <>
          <ModalButton disabled={saving} onClick={() => onOpenChange(false)}>Cancelar</ModalButton>
          <ModalButton variant="primary" disabled={saving} onClick={confirm}>
            <GitMerge className="h-4 w-4" strokeWidth={ICON_STROKE} aria-hidden="true" />
            {saving ? 'Unificando…' : 'Unificar'}
          </ModalButton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-foreground">Linha que fica (conta do Jira)</span>
          <div className="grid gap-2 sm:grid-cols-2">
            {(['a', 'b'] as const).map((side) => (
              <div key={side}>
                {radio('Linha que fica', side, keep, () => setKeep(side), `${rows[side].displayName} · ${rows[side].jiraAccountId}`)}
              </div>
            ))}
          </div>
        </div>

        {FIELDS.map((f) => (
          <fieldset key={f.id} className="flex flex-col gap-2">
            <legend className="mb-1 flex items-center gap-2 text-[13px] font-semibold text-foreground">
              {f.label}
              {f.show(a) !== f.show(b) && <Badge variant="outline" className="text-[11px]">diferem</Badge>}
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {(['a', 'b'] as const).map((side) => (
                <div key={side}>{radio(f.label, side, picks[f.id], () => setPicks((p) => ({ ...p, [f.id]: side })), f.show(rows[side]))}</div>
              ))}
            </div>
          </fieldset>
        ))}
      </div>
    </Modal>
  );
}
