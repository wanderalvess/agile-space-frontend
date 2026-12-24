'use client';

/** Passo a passo para pôr o portal na tela de início (celular) ou como aplicativo (computador). */

import { useState } from 'react';
import { MonitorDown } from 'lucide-react';
import { Modal, ModalButton, TabBar } from '@/components/room-kit';
import { instalar, usePodeInstalar } from '@/lib/push/install';
import { plataformaAtual, type Sistema } from '@/lib/push/platform';

const PASSOS: Record<Sistema, { passos: string[]; nota: string }> = {
  iphone: {
    passos: [
      'Abra o portal no Safari.',
      'Toque em Compartilhar (o quadrado com a seta para cima).',
      'Escolha "Adicionar à Tela de Início" e confirme em "Adicionar".',
      'Abra o portal pelo ícone novo, entre na sua conta e volte em Meu espaço › Conta › Notificações para ligar os avisos.',
    ],
    nota: 'No iPhone e no iPad os avisos só chegam com o portal instalado assim. Precisa do iOS 16.4 ou mais novo.',
  },
  android: {
    passos: [
      'Abra o portal no Chrome.',
      'Toque no menu (os três pontinhos, no alto).',
      'Escolha "Adicionar à tela inicial" ou "Instalar app" e confirme.',
    ],
    nota: 'No Android os avisos funcionam mesmo sem instalar, mas o ícone deixa o portal a um toque.',
  },
  computador: {
    passos: [
      'Abra o portal no Chrome ou no Edge.',
      'Clique no ícone de instalar, no fim da barra de endereço. Se ele não aparecer, procure "Instalar" no menu do navegador.',
      'Confirme em "Instalar". O portal passa a abrir em janela própria.',
    ],
    nota: 'Os avisos funcionam mesmo sem instalar, enquanto o navegador estiver aberto, inclusive em segundo plano.',
  },
};

const ABAS: { id: Sistema; label: string }[] = [
  { id: 'iphone', label: 'iPhone e iPad' },
  { id: 'android', label: 'Android' },
  { id: 'computador', label: 'Computador' },
];

export function InstalarDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [sistema, setSistema] = useState<Sistema>(() => (typeof navigator === 'undefined' ? 'computador' : plataformaAtual().sistema));
  const podeInstalar = usePodeInstalar();
  const { passos, nota } = PASSOS[sistema];

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      icon={MonitorDown}
      title="Instalar o portal"
      description="Fica com ícone próprio e abre em tela cheia. Não ocupa espaço de um aplicativo de loja."
      footer={
        <>
          <ModalButton onClick={() => onOpenChange(false)}>Fechar</ModalButton>
          {podeInstalar && (
            <ModalButton variant="primary" onClick={async () => { if (await instalar()) onOpenChange(false); }}>Instalar agora</ModalButton>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <TabBar label="Seu aparelho" idPrefix="instalar" tabs={ABAS} value={sistema} onChange={setSistema} className="px-0" />
        <ol id={`instalar-panel-${sistema}`} role="tabpanel" aria-labelledby={`instalar-tab-${sistema}`} className="m-0 flex list-none flex-col gap-3 p-0">
          {passos.map((p, i) => (
            <li key={p} className="flex items-start gap-3 text-sm text-foreground">
              <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-border text-xs font-bold">{i + 1}</span>
              <span className="min-w-0 pt-0.5">{p}</span>
            </li>
          ))}
        </ol>
        <p className="text-[13px] text-muted-foreground">{nota}</p>
      </div>
    </Modal>
  );
}
