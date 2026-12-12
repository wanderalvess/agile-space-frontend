'use client';

import { Lock } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MANAGER_ROLES, SQUAD_ROLES } from '@/lib/roster/constants';
import { cn } from '@/lib/utils';
import { ICON_STROKE } from './styles';

/**
 * Papéis oferecidos para uma pessoa: os que o servidor atribui à mão (lib/roles.ts). Papel que vem só do Jira
 * (Tribe Lead, Agile Coach...) aparece apenas como o valor atual de quem já o tem. Agile Master, Scrum Master e
 * People Lead só um administrador atribui: aparecem travados para os demais.
 */
export function roleOptionsFor(current: string, isAdmin: boolean) {
  const roles: string[] = [...SQUAD_ROLES];
  if (current && !roles.includes(current)) roles.push(current);
  return roles.map((r) => ({ value: r, locked: !isAdmin && MANAGER_ROLES.includes(r) && r !== current }));
}

interface RoleSelectProps {
  value: string;
  onChange: (role: string) => void;
  isAdmin: boolean;
  /** Sem permissão de gerir o time, o cargo é só leitura (sem seta). */
  editable: boolean;
  'aria-label': string;
  className?: string;
  triggerClassName?: string;
}

export function RoleSelect({ value, onChange, isAdmin, editable, className, triggerClassName, ...rest }: RoleSelectProps) {
  if (!editable) {
    return (
      <span className={cn('flex h-8 items-center rounded-lg border border-transparent px-2.5 text-[13px] font-semibold text-foreground/80', className, !value && 'font-normal text-muted-foreground')}>
        {value || 'Sem papel no time'}
      </span>
    );
  }
  const options = roleOptionsFor(value, isAdmin);
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger
        aria-label={rest['aria-label']}
        className={cn('h-8 gap-1.5 rounded-lg border-border bg-transparent px-2.5 text-[13px] font-semibold', className, triggerClassName)}
      >
        <SelectValue placeholder="Escolher papel" />
      </SelectTrigger>
      <SelectContent className="border-border bg-popover text-popover-foreground">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} disabled={o.locked} className="text-[13px]">
            <span className="flex items-center gap-2">
              {o.value}
              {o.locked && <Lock className="h-3 w-3" strokeWidth={ICON_STROKE} aria-label="Só administrador atribui" />}
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
