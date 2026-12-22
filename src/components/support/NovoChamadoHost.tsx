'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { supportApi, type SupportTicketType } from '@/app/support/api';
import { protocolOf } from '@/components/admin/tickets/ticket-utils';
import { useAuth } from '@/context/AuthContext';
import { NewTicketModal } from './NewTicketModal';
import { CHAMADO_CRIADO_EVENT, comContexto, fecharChamado, marcarPronto, usePedidoDeChamado } from './novo-chamado';
import { MAX_MESSAGE, actionErrorCopy, type NewTicketPrefill } from './support-utils';

/** Formulário de chamado montado uma vez no layout raiz. Fechar sem enviar mantém o que foi escrito. */
export function NovoChamadoHost() {
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const pedido = usePedidoDeChamado();
  const [form, setForm] = useState<{ key: number; prefill: NewTicketPrefill | null }>({ key: 0, prefill: null });

  useEffect(() => {
    marcarPronto(isAuthenticated);
    return () => marcarPronto(false);
  }, [isAuthenticated]);

  // Um pedido com tipo/assunto próprios recomeça o formulário; o pedido simples continua o rascunho.
  if (pedido?.prefill && pedido.id !== form.key) setForm({ key: pedido.id, prefill: pedido.prefill });

  if (!isAuthenticated) return null;

  const enviar = async (input: { type: SupportTicketType; subject: string; message: string }) => {
    try {
      const ticket = await supportApi.createTicket({ ...input, message: comContexto(input.message, pedido?.tela ?? '', MAX_MESSAGE) });
      fecharChamado();
      window.dispatchEvent(new Event(CHAMADO_CRIADO_EVENT));
      toast.success(`Chamado ${protocolOf(ticket)} aberto`, {
        description: 'A resposta chega no sino.',
        action: { label: 'Ver chamado', onClick: () => router.push(`/support?ticket=${encodeURIComponent(ticket.id)}`) },
      });
      return true;
    } catch (error) {
      const copy = actionErrorCopy(error, 'create');
      toast.error(copy.title, { description: copy.description });
      return false;
    }
  };

  return (
    <NewTicketModal
      key={form.key}
      open={!!pedido}
      onOpenChange={(o) => {
        if (!o) fecharChamado();
      }}
      prefill={form.prefill}
      note={pedido ? `Vai junto: a tela em que você está, ${pedido.tela}, e a versão do portal.` : undefined}
      onSubmit={enviar}
    />
  );
}
