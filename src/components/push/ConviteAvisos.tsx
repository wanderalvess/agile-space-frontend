'use client';

/** Convite discreto na Home para ligar os avisos neste aparelho. Uma linha; dispensado, não volta neste navegador. */

import { useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { Notice } from '@/components/home/Notice';
import { lerRegistro, suporte } from '@/lib/push/push';
import { pushApi } from '@/lib/push/push-api';

const DISPENSADO = 'agileSpace_push_convite_dispensado';

function dispensado(): boolean {
  try { return localStorage.getItem(DISPENSADO) === '1'; } catch { return true; }
}

export function ConviteAvisos() {
  const [mostrar, setMostrar] = useState(false);

  useEffect(() => {
    const s = suporte();
    if (dispensado() || lerRegistro() || s === 'sem-suporte' || s === 'bloqueado') return;
    let vivo = true;
    pushApi.situacao().then((r) => { if (vivo && r.disponivel) setMostrar(true); }, () => { /* sem resposta: não convida */ });
    return () => { vivo = false; };
  }, []);

  if (!mostrar) return null;
  return (
    <Notice
      compact
      icon={BellRing}
      title="Receba convites, votações e tarefas neste aparelho, mesmo com o portal fechado."
      action={{ label: 'Ligar avisos', href: '/workspace?aba=conta&sub=notificacoes' }}
      dismissLabel="Dispensar convite"
      onDismiss={() => {
        try { localStorage.setItem(DISPENSADO, '1'); } catch { /* some só até recarregar */ }
        setMostrar(false);
      }}
    />
  );
}
