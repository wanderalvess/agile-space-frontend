'use client';

import { ChevronDown, CloudDownload, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { SquadSummary } from '@/hooks/home/types';
import { cn } from '@/lib/utils';
import { moduleIcon } from '@/lib/modules-registry';
import { FOCUS_RING, TINT_TEXT } from './home-ui';

const ALL = '__all__';
const SquadIcon = moduleIcon('squad');

interface Props {
  squads: SquadSummary[];
  /** null = todas as squads. */
  scope: string | null;
  isMulti: boolean;
  /** Squad em processo de troca (desabilita o menu). */
  switchingTo: string | null;
  onPick: (squadId: string | null) => void;
  /** Mostra a opção "Todas as squads" (Home). Fora da Home as telas pedem uma squad só: passe false. */
  allowAll?: boolean;
  /** "Importar outra squad do Jira": só chega para quem pode importar (Agile Master, People Lead, admin). */
  onImportSquad?: () => void;
  className?: string;
}

/** Squad atual no cabeçalho. Só vira menu quando a pessoa tem acesso a mais de uma. */
export function SquadSwitcher({ squads, scope, isMulti, switchingTo, onPick, allowAll = true, onImportSquad, className }: Props) {
  const active = squads.find((s) => s.isActive) ?? squads[0];
  if (!active) return null;

  const current = scope ? squads.find((s) => s.id === scope) : undefined;
  const label = isMulti ? (current ? current.name : allowAll ? 'Todas as squads' : active.name) : active.name;
  const radioValue = scope ?? (allowAll ? ALL : active.id);

  const body = (
    <>
      {switchingTo ? (
        <Loader2 aria-hidden="true" className={`h-4 w-4 animate-spin ${TINT_TEXT}`} strokeWidth={1.5} />
      ) : (
        <SquadIcon aria-hidden="true" className={`h-4 w-4 ${TINT_TEXT}`} strokeWidth={1.5} />
      )}
      <span className="min-w-0 max-w-[160px] truncate max-lg:max-w-[120px] lg:max-xl:max-w-[110px]">{label}</span>
      {(isMulti || !!onImportSquad) && <ChevronDown aria-hidden="true" className="h-3.5 w-3.5 text-muted-foreground" strokeWidth={1.5} />}
    </>
  );

  const triggerClass = cn(
    'h-9 gap-2 rounded-[10px] border border-border bg-muted/40 px-2.5 text-[13px] font-semibold text-foreground max-sm:h-11',
    className,
  );

  if (!isMulti && !onImportSquad) {
    return (
      <span className={cn('inline-flex items-center', triggerClass)}>
        <span className="sr-only">Squad atual: </span>
        {body}
      </span>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" aria-label={`Squad atual: ${label}. Trocar de squad`} disabled={!!switchingTo} className={cn(triggerClass, 'hover:bg-muted/70', FOCUS_RING)}>
          {body}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64 rounded-xl p-1.5">
        <DropdownMenuRadioGroup value={radioValue} onValueChange={(v) => onPick(v === ALL ? null : v)}>
          {allowAll && (
            <DropdownMenuRadioItem value={ALL} className="cursor-pointer rounded-lg py-2 text-[13px]">
              <span className="flex-1">Todas as squads</span>
              <span className="text-xs text-muted-foreground">{squads.length}</span>
            </DropdownMenuRadioItem>
          )}
          {squads.map((s) => (
            <DropdownMenuRadioItem key={s.id} value={s.id} className="cursor-pointer rounded-lg py-2 text-[13px]">
              <span className="min-w-0 flex-1 truncate">{s.name}</span>
              {s.roleName && <span className="ml-2 shrink-0 text-xs text-muted-foreground">{s.roleName}</span>}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {onImportSquad && (
          <>
            {isMulti && <DropdownMenuSeparator />}
            <DropdownMenuItem onSelect={onImportSquad} className="cursor-pointer gap-2 rounded-lg py-2 text-[13px]">
              <CloudDownload className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" /> Importar outra squad do Jira
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
