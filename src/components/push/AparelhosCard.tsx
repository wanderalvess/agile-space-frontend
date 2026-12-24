'use client';

/**
 * "Avisos no aparelho": liga os avisos neste celular ou computador, testa e lista os outros aparelhos da pessoa.
 * Some quando o servidor não tem o recurso ligado.
 */

import { useCallback, useEffect, useState } from 'react';
import { BellRing, Trash2 } from 'lucide-react';
import { PAGE_CARD } from '@/components/page/styles';
import { ConfirmDialog, ModalButton } from '@/components/room-kit';
import { useAuth } from '@/context/AuthContext';
import { useAbertoComoApp } from '@/lib/push/install';
import { esquecerRegistro, lerRegistro, ligarNesteAparelho, suporte, type Suporte } from '@/lib/push/push';
import { pushApi, type Aparelho, type SituacaoAparelhos } from '@/lib/push/push-api';
import { parseServerDate } from '@/lib/server-time';
import { cn } from '@/lib/utils';
import { InstalarDialog } from './InstalarDialog';

const data = (iso: string) => parseServerDate(iso)?.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) ?? '';

const POR_QUE_NAO: Record<Exclude<Suporte, 'ok'>, string> = {
  'instalar-primeiro': 'No iPhone e no iPad, instale o portal na tela de início primeiro. Depois abra por lá e ligue os avisos aqui.',
  'sem-suporte': 'Este navegador não recebe avisos com o portal fechado. Use o Chrome, o Edge, o Firefox ou o Safari atualizados, fora da janela anônima.',
  bloqueado: 'Os avisos do portal estão bloqueados neste navegador. Libere em Permissões do site (o ícone ao lado do endereço) e recarregue a página.',
};

export function AparelhosCard() {
  const { session } = useAuth();
  const userId = session?.id;
  const [situacao, setSituacao] = useState<SituacaoAparelhos | null>(null);
  const [apoio, setApoio] = useState<Suporte | null>(null);
  const [esteId, setEsteId] = useState<string | null>(null);
  const [erroAoLer, setErroAoLer] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [recado, setRecado] = useState<{ ok: boolean; texto: string } | null>(null);
  const [remover, setRemover] = useState<Aparelho | null>(null);
  const [guia, setGuia] = useState(false);
  const comoApp = useAbertoComoApp();

  const ler = useCallback(async () => {
    const s = await pushApi.situacao();
    const r = lerRegistro();
    setApoio(suporte());
    setEsteId(r && r.userId === userId && !r.religar && s.aparelhos.some((a) => a.id === r.id) ? r.id : null);
    setSituacao(s);
    setErroAoLer(null);
  }, [userId]);

  useEffect(() => {
    let vivo = true;
    ler().catch((e: unknown) => { if (vivo) setErroAoLer((e as Error)?.message || 'Não foi possível carregar os seus aparelhos.'); });
    return () => { vivo = false; };
  }, [ler]);

  async function fazer(qual: string, acao: () => Promise<{ ok: boolean; texto: string }>) {
    setOcupado(qual);
    setRecado(null);
    try {
      setRecado(await acao());
    } catch (e) {
      setRecado({ ok: false, texto: (e as Error)?.message || 'Não foi possível concluir agora.' });
    }
    await ler().catch(() => { /* fica o que já estava na tela */ });
    setOcupado(null);
  }

  // O pedido de permissão tem de sair direto do clique, por isso nada é esperado antes dele.
  const ligar = () => fazer('ligar', async () => {
    await ligarNesteAparelho(userId as string, situacao?.chavePublica as string);
    return { ok: true, texto: 'Pronto: os avisos chegam neste aparelho mesmo com o portal fechado.' };
  });

  const testar = (id: string) => fazer('testar', async () => {
    const t = await pushApi.testar(id);
    return { ok: t.ok, texto: t.mensagem };
  });

  const desligar = (a: Aparelho) => fazer(`desligar-${a.id}`, async () => {
    await pushApi.desligar(a.id);
    if (a.id === esteId) esquecerRegistro();
    return { ok: true, texto: a.id === esteId ? 'Avisos desligados neste aparelho.' : `${a.nome} não recebe mais avisos.` };
  });

  if (erroAoLer && !situacao) {
    return (
      <section className={cn(PAGE_CARD, 'flex flex-wrap items-center gap-3 p-5')} aria-label="Avisos no aparelho">
        <p role="alert" className="min-w-0 break-words text-sm text-muted-foreground">{erroAoLer}</p>
        <ModalButton onClick={() => { ler().catch((e: unknown) => setErroAoLer((e as Error)?.message || 'Não foi possível carregar.')); }}>Tentar de novo</ModalButton>
      </section>
    );
  }
  if (!situacao?.disponivel || !apoio || !userId) return null;

  const este = situacao.aparelhos.find((a) => a.id === esteId) ?? null;
  const outros = situacao.aparelhos.filter((a) => a.id !== esteId);

  return (
    <section className={cn(PAGE_CARD, 'flex min-w-0 flex-col gap-3 p-5')} aria-label="Avisos no aparelho">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <BellRing className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.5} aria-hidden="true" />
        <h3 className="text-base font-bold text-foreground">Avisos no aparelho</h3>
        <span className={cn('whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium', este ? 'border-primary/40 bg-primary/10 text-foreground' : 'border-border text-muted-foreground')}>
          {este ? 'Ligado neste aparelho' : 'Desligado neste aparelho'}
        </span>
      </div>
      <p className="text-[13px] text-muted-foreground">
        Receba os avisos no celular ou no computador mesmo com o portal fechado. Na tela bloqueada aparece só o tipo do aviso, sem nomes nem horas. O que vai para o aparelho você escolhe na lista logo abaixo.
      </p>

      {!este && apoio !== 'ok' && <p role="note" className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[13px] text-amber-900 dark:text-amber-200">{POR_QUE_NAO[apoio]}</p>}

      <div className="flex flex-wrap items-center gap-2">
        {este ? (
          <>
            <ModalButton disabled={!!ocupado} onClick={() => void testar(este.id)}>{ocupado === 'testar' ? 'Enviando…' : 'Enviar teste'}</ModalButton>
            <ModalButton disabled={!!ocupado} onClick={() => void desligar(este)}>Desligar neste aparelho</ModalButton>
          </>
        ) : apoio === 'ok' && (
          <ModalButton variant="primary" disabled={!!ocupado} onClick={() => void ligar()}>{ocupado === 'ligar' ? 'Ligando…' : 'Receber neste aparelho'}</ModalButton>
        )}
        {!comoApp && (
          <ModalButton variant={apoio === 'instalar-primeiro' ? 'primary' : 'ghost'} onClick={() => setGuia(true)}>Como instalar o portal</ModalButton>
        )}
      </div>

      <p role="status" className={cn('break-words text-sm empty:hidden', recado?.ok === false ? 'text-destructive' : 'text-foreground')}>
        {ocupado === 'ligar' ? 'Na primeira vez pode levar até um minuto. Deixe esta tela aberta.' : recado?.texto}
      </p>

      {outros.length > 0 && (
        <div>
          <h4 className="text-sm font-bold text-foreground">Outros aparelhos</h4>
          <ul className="m-0 flex list-none flex-col divide-y divide-border/60 p-0">
            {outros.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold text-foreground">{a.nome}</span>
                  <span className="text-[13px] text-muted-foreground">
                    Ligado em {data(a.criadoEm)}{a.ultimoErro ? ' · o último envio falhou' : a.ultimoEnvio ? ` · último aviso em ${data(a.ultimoEnvio)}` : ''}
                  </span>
                </span>
                <ModalButton variant="ghost" className="px-3" disabled={!!ocupado} aria-label={`Tirar ${a.nome}, ligado em ${data(a.criadoEm)}`} onClick={() => setRemover(a)}>
                  <Trash2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                </ModalButton>
              </li>
            ))}
          </ul>
        </div>
      )}

      <ConfirmDialog
        open={remover !== null}
        onOpenChange={(o) => { if (!o) setRemover(null); }}
        title="Tirar este aparelho?"
        description={remover ? `${remover.nome} deixa de receber avisos. Para voltar, é só ligar de novo nele.` : ''}
        confirmLabel="Tirar aparelho"
        onConfirm={() => { if (remover) void desligar(remover); setRemover(null); }}
      />
      {guia && <InstalarDialog open={guia} onOpenChange={setGuia} />}
    </section>
  );
}
