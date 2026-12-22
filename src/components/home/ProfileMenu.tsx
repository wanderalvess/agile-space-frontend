'use client';

import Link from 'next/link';
import { BellRing, LifeBuoy, LogOut, User } from 'lucide-react';
import { ModuleIcon } from '@/components/brand/ModuleIcon';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ProfileAvatar } from '@/components/common/ProfileAvatar';
import { abrirChamado } from '@/components/support/novo-chamado';
import { useUserContext } from '@/context/UserContext';
import { SEM_CARGO } from '@/lib/cargo';
import { cn } from '@/lib/utils';
import { FOCUS_RING } from './home-ui';

/** Menu da conta (com `compact`, de 1024 a 1359 px só o avatar, para caber no AppHeader; com `compact="wide"`, só o avatar até 1799 px, para caber nas barras de sala com ações extras): Meu perfil, Meu espaço, Notificações, Manual de uso, Abrir chamado, Minha conta, Administração (só admin) e Sair. */
export function ProfileMenu({ compact = false }: { compact?: boolean | 'wide' }) {
  const { userProfile, logout, setIsEditProfileOpen, requestIdentity } = useUserContext();

  if (!userProfile) {
    return (
      <button
        type="button"
        onClick={() => requestIdentity()}
        className={cn('h-10 rounded-[10px] bg-primary px-4 text-sm font-semibold text-primary-foreground', FOCUS_RING)}
      >
        Entrar
      </button>
    );
  }

  const isAdmin = userProfile.role?.toLowerCase() === 'admin';
  // O cargo da administração (lib/cargo.ts), igual em todas as telas.
  const roleLabel = userProfile.cargo || SEM_CARGO;
  const first = userProfile.name?.trim().split(/\s+/)[0] || 'Conta';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Menu do perfil"
          className={cn(
            'flex h-10 items-center gap-2.5 rounded-full border border-border max-sm:h-11 py-0 pl-1 pr-2.5 text-foreground transition-colors hover:bg-muted/60 data-[state=open]:border-primary',
            FOCUS_RING,
          )}
        >
          <ProfileAvatar className="h-8 w-8 shrink-0 rounded-full" />
          <span className={cn('hidden flex-col items-start leading-tight sm:flex', compact === true && 'lg:max-[1359px]:hidden', compact === 'wide' && 'max-[1799px]:!hidden')}>
            <span className="text-[13px] font-semibold">{first}</span>
            {roleLabel && <span className="max-w-[120px] truncate text-xs text-muted-foreground">{roleLabel}</span>}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52 rounded-xl p-1.5">
        <DropdownMenuItem onClick={() => setIsEditProfileOpen(true)} className="cursor-pointer gap-2 rounded-lg py-2 text-[13px]">
          <User className="h-4 w-4" strokeWidth={1.5} />
          Meu perfil
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="cursor-pointer gap-2 rounded-lg py-2 text-[13px]">
          <Link href="/workspace">
            <ModuleIcon module="workspace" />
            Meu espaço
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="cursor-pointer gap-2 rounded-lg py-2 text-[13px]">
          <Link href="/workspace?aba=conta&sub=notificacoes">
            <BellRing className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            Notificações
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="cursor-pointer gap-2 rounded-lg py-2 text-[13px]">
          <Link href="/manual">
            <ModuleIcon module="manual" />
            Manual de uso
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => abrirChamado()} className="cursor-pointer gap-2 rounded-lg py-2 text-[13px]">
          <LifeBuoy className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          Abrir chamado
        </DropdownMenuItem>
        <DropdownMenuItem asChild className="cursor-pointer gap-2 rounded-lg py-2 text-[13px]">
          <Link href="/workspace?aba=conta">
            <ModuleIcon module="settings" />
            Minha conta
          </Link>
        </DropdownMenuItem>
        {isAdmin && (
          <DropdownMenuItem asChild className="cursor-pointer gap-2 rounded-lg py-2 text-[13px]">
            <Link href="/admin">
              <ModuleIcon module="admin" />
              Administração
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={logout}
          className="cursor-pointer gap-2 rounded-lg py-2 text-[13px] text-destructive focus:bg-destructive/10 focus:text-destructive"
        >
          <LogOut className="h-4 w-4" strokeWidth={1.5} />
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
