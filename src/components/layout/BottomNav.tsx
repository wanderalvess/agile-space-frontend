'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { CalendarClock, Menu, type LucideIcon } from 'lucide-react';
import { FOCUS_RING } from '@/components/home/home-ui';
import { ThemeToggle } from '@/components/layout/ThemeToggle';
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { useIsDesignated } from '@/hooks/useDesignatedAccess';
import { useIsLeader } from '@/hooks/useIsLeader';
import {
  MODULE_GROUP_LABELS,
  RITUAL_MODULE_KEYS,
  getModule,
  moduleForPath,
  visibleModules,
  type ModuleGroupKey,
  type ModuleKey,
  type PortalModule,
  type PrimaryNavKey,
} from '@/lib/modules-registry';
import { cn } from '@/lib/utils';

const ITEM =
  'flex h-14 min-w-0 flex-auto flex-col items-center justify-center gap-1 rounded-lg text-xs font-medium text-muted-foreground transition-colors aria-[current=page]:font-semibold aria-[current=page]:text-primary data-[state=open]:text-foreground';

function Rotulo({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <>
      <Icon aria-hidden="true" className="h-5 w-5 shrink-0" strokeWidth={1.5} />
      <span className="max-w-full truncate">{children}</span>
    </>
  );
}

/** Gaveta que sobe da barra, com a altura limitada e a rolagem por dentro. */
function Gaveta({ rotulo, icon, atual, titulo, descricao, children }: { rotulo: string; icon: LucideIcon; atual: boolean; titulo: string; descricao: string; children: ReactNode }) {
  const [aberta, setAberta] = useState(false);
  return (
    <Sheet open={aberta} onOpenChange={setAberta}>
      <SheetTrigger asChild>
        <button type="button" aria-current={atual ? 'page' : undefined} className={cn(ITEM, FOCUS_RING)}>
          <Rotulo icon={icon}>{rotulo}</Rotulo>
        </button>
      </SheetTrigger>
      <SheetContent side="bottom" className="flex max-h-[85dvh] flex-col gap-3 overflow-y-auto rounded-t-2xl p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <SheetHeader className="text-left">
          <SheetTitle className="text-base">{titulo}</SheetTitle>
          <SheetDescription className="sr-only">{descricao}</SheetDescription>
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  );
}

function Modulos({ modulos, atual }: { modulos: readonly PortalModule[]; atual: ModuleKey | null }) {
  return (
    <ul className="m-0 grid list-none grid-cols-2 gap-1 p-0">
      {modulos.map((m) => {
        const Icon = m.icon;
        return (
          <li key={m.key} className="min-w-0">
            <SheetClose asChild>
              <Link
                href={m.href}
                aria-current={m.key === atual ? 'page' : undefined}
                className={cn('flex min-h-12 items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-sm font-medium leading-tight text-foreground transition-colors hover:bg-muted/60 aria-[current=page]:bg-muted', FOCUS_RING)}
              >
                <Icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-muted-foreground" strokeWidth={1.5} />
                <span className="min-w-0">{m.label}</span>
              </Link>
            </SheetClose>
          </li>
        );
      })}
    </ul>
  );
}

const GRUPOS: readonly ModuleGroupKey[] = ['squad', 'ferramentas', 'conhecimento', 'ajuda', 'conta'];
const NA_BARRA: readonly ModuleKey[] = ['squad', 'workspace'];

/** Tudo o que não está na barra, com o Planejamento junto da Squad (no computador ele fica no cabeçalho). Montado só com a gaveta aberta. */
function MenuCompleto({ atual, isAdmin }: { atual: ModuleKey | null; isAdmin: boolean }) {
  const designado = useIsDesignated();
  const lider = useIsLeader() || isAdmin || designado;
  const visiveis = visibleModules(isAdmin, lider).filter((m) => !NA_BARRA.includes(m.key));
  return (
    <nav aria-label="Todos os módulos" className="flex flex-col gap-3">
      {GRUPOS.map((g) => {
        const modulos = visiveis.filter((m) => (m.key === 'sprint-planner' ? 'squad' : m.group) === g);
        if (modulos.length === 0) return null;
        return (
          <section key={g} aria-label={MODULE_GROUP_LABELS[g]}>
            <p className="m-0 px-2.5 pb-1 text-xs font-semibold text-muted-foreground">{MODULE_GROUP_LABELS[g]}</p>
            <Modulos modulos={modulos} atual={atual} />
          </section>
        );
      })}
      <div className="flex items-center justify-between gap-3 border-t border-border px-2.5 pt-3">
        <span className="text-sm font-medium text-foreground">Tema e cores</span>
        <ThemeToggle className="h-11 w-11 rounded-[10px]" />
      </div>
    </nav>
  );
}

/**
 * Barra de navegação do celular (abaixo de 768 px), ao alcance do polegar. Vem junto do `AppHeader`, então não aparece
 * nas salas ao vivo, no login nem no convite. O espaço que ela ocupa é a variável `--barra-inferior` (globals.css):
 * o que fica preso embaixo na página usa essa variável para não ficar atrás dela.
 */
export function BottomNav({ active, pathname, isAdmin }: { active: PrimaryNavKey | null; pathname: string; isAdmin: boolean }) {
  const atual = moduleForPath(pathname)?.key ?? null;
  const link = (key: ModuleKey, ligado: boolean, rotulo?: string) => {
    const m = getModule(key);
    return (
      <Link href={m.href} aria-current={ligado ? 'page' : undefined} className={cn(ITEM, FOCUS_RING)}>
        <Rotulo icon={m.icon}>{rotulo ?? m.label}</Rotulo>
      </Link>
    );
  };
  const noMenu = active !== 'home' && active !== 'squad' && active !== 'rituais' && active !== 'workspace';
  return (
    <nav
      aria-label="Barra inferior"
      data-barra-inferior=""
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-card px-1 pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
    >
      {link('home', active === 'home', 'Início')}
      {link('squad', active === 'squad')}
      <Gaveta rotulo="Rituais" icon={CalendarClock} atual={active === 'rituais'} titulo="Rituais do time" descricao="Escolha o ritual para abrir">
        <Modulos modulos={RITUAL_MODULE_KEYS.map(getModule)} atual={atual} />
      </Gaveta>
      {link('workspace', active === 'workspace')}
      <Gaveta rotulo="Menu" icon={Menu} atual={noMenu} titulo="Menu" descricao="Todos os outros módulos do portal e o tema">
        <MenuCompleto atual={atual} isAdmin={isAdmin} />
      </Gaveta>
    </nav>
  );
}
