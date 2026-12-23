'use client';

import { useState } from 'react';
import { FOCUS_RING } from '@/components/room-kit/tokens';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { useMyMemberships } from '@/hooks/useMyMemberships';
import { OWN_ROLE_LABEL, changeOwnRole, type OwnRole, type SwitchableSquad } from '@/lib/own-role-api';
import { cn } from '@/lib/utils';

const ROLES: readonly OwnRole[] = ['Developer', 'QA'];

/** Troca do próprio cargo entre DEV e QA, por squad, sem pedido. Só rótulo: não muda acesso nem liderança. */
export function OwnRoleSwitch({ squads }: { squads: SwitchableSquad[] }) {
  const { refreshSession } = useAuth();
  const { refresh } = useMyMemberships();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  const change = async (squad: SwitchableSquad, role: OwnRole) => {
    if (busy || role === squad.role) return;
    setBusy(squad.projectId);
    try {
      await changeOwnRole(squad.projectId, role);
      toast({ title: `Agora você é ${OWN_ROLE_LABEL[role]}`, description: squad.projectName });
      refresh();
      // A troca já foi gravada: falha ao reler a sessão não vira erro da troca.
      await Promise.resolve(refreshSession()).catch(() => {});
    } catch (err) {
      toast({ variant: 'destructive', title: 'O cargo não foi trocado', description: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-4">
      <p className="text-[13px] text-muted-foreground">Entre estes dois você troca quando quiser, sem pedir a ninguém. O seu acesso continua o mesmo.</p>
      {squads.map((s) => (
        <div key={s.projectId} className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 truncate text-sm font-semibold text-foreground">{s.projectName}</span>
          <div role="group" aria-label={`Seu cargo na squad ${s.projectName}`} className="inline-flex gap-0.5 rounded-[10px] border border-border bg-card p-[3px]">
            {ROLES.map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={r === s.role}
                disabled={busy !== null}
                onClick={() => void change(s, r)}
                className={cn(
                  'inline-flex h-8 items-center whitespace-nowrap rounded-[7px] px-2.5 text-[13px] font-semibold transition-colors duration-fast disabled:opacity-60 max-sm:h-11',
                  FOCUS_RING,
                  r === s.role ? 'bg-muted text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {OWN_ROLE_LABEL[r]}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
