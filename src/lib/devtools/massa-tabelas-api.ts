import { authFetch } from '@/lib/auth-client';
import type { MassaAnalise, MassaOpcoes, MassaPedido, MassaResultado, PedidoTabela, Receita, ReceitaResumo } from './massa-tabelas';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

async function pedir<T>(url: string, init: RequestInit | undefined, falha: string): Promise<T> {
  const res = await authFetch(url, init);
  if (!res.ok) {
    let message = falha;
    try {
      const body = await res.json();
      if (typeof body?.message === 'string' && body.message) message = body.message;
    } catch {
      /* corpo sem JSON: fica a mensagem padrão */
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export interface ReceitaBody {
  nome: string;
  descricao: string;
  ddl: string;
  tabelas: PedidoTabela[];
  opcoes: MassaOpcoes;
}

/** O servidor só lê o texto do DDL e devolve os scripts: nada conecta em banco. */
export const massaTabelasApi = {
  analisar: (ddl: string, opcoes: MassaOpcoes) =>
    pedir<MassaAnalise>(`${API_BASE_URL}/devtools/massa/analisar`, json('POST', { ddl, opcoes }), 'Não foi possível ler o DDL.'),
  gerar: (pedido: MassaPedido) =>
    pedir<MassaResultado>(`${API_BASE_URL}/devtools/massa/gerar`, json('POST', pedido), 'Não foi possível gerar o script.'),

  receitas: (squadId: string) =>
    pedir<ReceitaResumo[]>(`${API_BASE_URL}/squads/${encodeURIComponent(squadId)}/massa/receitas`, undefined, 'Não foi possível carregar as receitas.'),
  receita: (squadId: string, id: string) =>
    pedir<Receita>(`${API_BASE_URL}/squads/${encodeURIComponent(squadId)}/massa/receitas/${encodeURIComponent(id)}`, undefined, 'Não foi possível abrir a receita.'),
  criar: (squadId: string, body: ReceitaBody) =>
    pedir<Receita>(`${API_BASE_URL}/squads/${encodeURIComponent(squadId)}/massa/receitas`, json('POST', body), 'Não foi possível salvar a receita.'),
  atualizar: (squadId: string, id: string, body: ReceitaBody) =>
    pedir<Receita>(`${API_BASE_URL}/squads/${encodeURIComponent(squadId)}/massa/receitas/${encodeURIComponent(id)}`, json('PUT', body), 'Não foi possível salvar a receita.'),
  apagar: (squadId: string, id: string) =>
    pedir<void>(`${API_BASE_URL}/squads/${encodeURIComponent(squadId)}/massa/receitas/${encodeURIComponent(id)}`, { method: 'DELETE' }, 'Não foi possível apagar a receita.'),
};
