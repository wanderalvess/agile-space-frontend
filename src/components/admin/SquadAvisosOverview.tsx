'use client';

/**
 * Admin › Anúncios & Avisos › Avisos das squads: um retrato, só para ver, de como cada squad recebe os avisos. Serve para
 * achar squad sem Google Chat ou sem liderança. Quem muda é a liderança de cada squad, em Squad › Configurações › Avisos;
 * o admin não edita daqui (nem o servidor deixa).
 */

import { useEffect, useState } from 'react';
import { PAGE_CARD } from '@/components/page';
import { authFetch } from '@/lib/auth-client';
import { cn } from '@/lib/utils';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

export interface AdminSquadAvisos {
  squadId: string;
  name: string;
  key: string | null;
  chatConfigurado: boolean;
  horasDigestAtivo: boolean;
  discrepancias: { ativo: boolean; canalChat: boolean; canalSino: boolean; hora: string | null; frequencia: string | null } | null;
  liderancas: number;
}

export interface AdminAvisosOverview {
  squads: AdminSquadAvisos[];
  horasEnvioAtivo: boolean;
  discrepanciasEnvioAtivo: boolean;
}

export async function fetchAdminAvisos(): Promise<AdminAvisosOverview> {
  const res = await authFetch(`${API_BASE_URL}/admin/avisos/squads`);
  if (!res.ok) {
    let message = 'Não foi possível carregar os avisos das squads.';
    try {
      const body = await res.json();
      if (typeof body?.message === 'string' && body.message) message = body.message;
    } catch {
      /* sem JSON */
    }
    throw new Error(message);
  }
  const body = (await res.json()) as Partial<AdminAvisosOverview>;
  return { squads: body.squads ?? [], horasEnvioAtivo: !!body.horasEnvioAtivo, discrepanciasEnvioAtivo: !!body.discrepanciasEnvioAtivo };
}

function YesNo({ on, yes = 'Ligado', no = 'Desligado' }: { on: boolean; yes?: string; no?: string }) {
  return <span className={cn('font-medium', on ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground')}>{on ? yes : no}</span>;
}

function discrepanciasLabel(d: AdminSquadAvisos['discrepancias']): string {
  if (!d || !d.ativo) return 'Desligado';
  const where = [d.canalChat ? 'Chat' : '', d.canalSino ? 'sino' : ''].filter(Boolean).join(' e ') || 'sem canal';
  return `Ligado (${where}${d.hora ? `, ${d.hora}` : ''})`;
}

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; data: AdminAvisosOverview };

export function SquadAvisosOverview() {
  const [load, setLoad] = useState<Load>({ kind: 'loading' });

  useEffect(() => {
    let alive = true;
    fetchAdminAvisos().then(
      (data) => { if (alive) setLoad({ kind: 'ready', data }); },
      (e: unknown) => { if (alive) setLoad({ kind: 'error', message: (e as Error)?.message || 'Não foi possível carregar os avisos das squads.' }); },
    );
    return () => { alive = false; };
  }, []);

  return (
    <section className={cn(PAGE_CARD, 'flex min-w-0 flex-col gap-3 p-5')} aria-labelledby="admin-avisos-squads">
      <div>
        <h3 id="admin-avisos-squads" className="text-base font-bold text-foreground">Avisos das squads</h3>
        <p className="text-[13px] text-muted-foreground">
          Só para ver. Quem muda é a liderança de cada squad, em Squad › Configurações › Avisos.
        </p>
      </div>
      {load.kind === 'loading' && <p aria-busy="true" className="text-sm text-muted-foreground">Carregando…</p>}
      {load.kind === 'error' && <p role="alert" className="text-sm text-muted-foreground">{load.message}</p>}
      {load.kind === 'ready' && (
        <>
          <p className="text-[13px] text-muted-foreground">
            No portal: resumo diário de horas <YesNo on={load.data.horasEnvioAtivo} />; aviso automático de discrepâncias{' '}
            <YesNo on={load.data.discrepanciasEnvioAtivo} yes="ligado" no="pausado" />.
          </p>
          {load.data.squads.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma squad cadastrada.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th scope="col" className="py-2 pr-3 font-semibold">Squad</th>
                    <th scope="col" className="py-2 pr-3 font-semibold">Google Chat</th>
                    <th scope="col" className="py-2 pr-3 font-semibold">Resumo de horas</th>
                    <th scope="col" className="py-2 pr-3 font-semibold">Discrepâncias</th>
                    <th scope="col" className="py-2 font-semibold">Liderança</th>
                  </tr>
                </thead>
                <tbody>
                  {load.data.squads.map((s) => (
                    <tr key={s.squadId} className="border-b border-border/60">
                      <th scope="row" className="py-2 pr-3 font-semibold text-foreground">{s.name || s.key || s.squadId}</th>
                      <td className="py-2 pr-3"><YesNo on={s.chatConfigurado} /></td>
                      <td className="py-2 pr-3"><YesNo on={s.horasDigestAtivo} yes="Sim" no={s.key ? 'Não' : 'Sem projeto do Jira'} /></td>
                      <td className="py-2 pr-3 text-muted-foreground">{discrepanciasLabel(s.discrepancias)}</td>
                      <td className={cn('py-2', s.liderancas === 0 ? 'font-semibold text-amber-800 dark:text-amber-300' : 'text-muted-foreground')}>
                        {s.liderancas === 0 ? 'Ninguém' : s.liderancas === 1 ? '1 pessoa' : `${s.liderancas} pessoas`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
