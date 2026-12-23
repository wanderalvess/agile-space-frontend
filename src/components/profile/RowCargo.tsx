'use client';

import { useState } from 'react';
import { BriefcaseBusiness } from 'lucide-react';
import { useMyMemberships } from '@/hooks/useMyMemberships';
import { switchableSquads } from '@/lib/own-role-api';
import { SEM_CARGO } from '@/lib/cargo';
import { CargoRequestForm } from './CargoRequestForm';
import { IdentityRow } from './IdentityRow';
import { OwnRoleSwitch } from './OwnRoleSwitch';
import { TEXT_ACTION } from './ui';

export interface RowCargoProps {
  open: boolean;
  onToggle: () => void;
  /** Cargo em exibição (lib/cargo.ts); DEV e QA a própria pessoa troca; o resto passa pelo Suporte. */
  cargo?: string;
  email?: string;
  name?: string;
  /** Squad ativa, para o corpo do pedido ao Suporte. */
  squad?: string;
  /** Liderança vem do Jira/convite: o cargo desejado do pedido é opcional. */
  leadership: boolean;
  /** Fecha o modal antes de seguir para outra página. */
  onNavigate: () => void;
}

/** Linha "Cargo": aberta, troca DEV <-> QA na hora (para quem é um dos dois) e traz o pedido de ajuste ao Suporte. */
export function RowCargo({ open, onToggle, cargo, email, name, squad, leadership, onNavigate }: RowCargoProps) {
  const { memberships } = useMyMemberships();
  const squads = switchableSquads(memberships?.memberships);
  const canSwitch = squads.length > 0;
  const [asking, setAsking] = useState(false);
  return (
    <IdentityRow id="cargo" icon={BriefcaseBusiness} label="Cargo" value={cargo || SEM_CARGO} actionLabel={canSwitch ? 'Trocar' : 'Pedir ajuste'} open={open} onToggle={onToggle}>
      <p className="text-[13px] text-muted-foreground">O cargo vem do seu papel na squad (o mais alto, se você estiver em mais de uma). {canSwitch ? '' : 'Se estiver errado, o pedido vai para o Suporte, que confere e ajusta o papel.'}</p>
      {canSwitch && <OwnRoleSwitch squads={squads} />}
      {canSwitch && !asking && (
        <button type="button" onClick={() => setAsking(true)} className={TEXT_ACTION}>
          Preciso de outro cargo
        </button>
      )}
      {(!canSwitch || asking) && <CargoRequestForm currentCargo={cargo} email={email} name={name} squad={squad} leadership={leadership} onClose={onToggle} onNavigate={onNavigate} />}
    </IdentityRow>
  );
}
