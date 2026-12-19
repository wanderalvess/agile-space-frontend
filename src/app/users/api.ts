import { UserProfile } from '@/lib/types';
import { authFetch } from '@/lib/auth-client';

export interface UserJiraConfig {
  userId?: string;
  token: string;
  domain: string;
}

export interface UserTdnConfig {
  userId?: string;
  token: string;
  baseUrl: string;
  space?: string;
  label?: string;
}

import { req as resilientReq } from '@/lib/http-client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

async function req<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await authFetch(`${API_BASE_URL}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) throw new Error(`User API error ${res.status}: ${await res.text()}`);
  if (res.status === 204) return undefined as T;
  return res.json();
}

/**
 * Constrói os headers base para chamadas em nome de um userId.
 * X-Caller-Id é validado pelo backend para garantir que apenas o dono
 * do recurso acessa/modifica seus dados.
 */
function callerHeaders(userId: string): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'X-Caller-Id': userId,
  };
}

/**
 * Várias telas montam os hooks de config ao mesmo tempo e cada uma pedia o mesmo recurso; pra quem ainda
 * não configurou nada isso virava uma rajada de 404 repetidos. Junta as chamadas em voo e reaproveita o
 * resultado por pouco tempo; salvar/apagar invalida na hora.
 */
const CONFIG_CACHE_TTL_MS = 15_000;
const configCache = new Map<string, { at: number; value: Promise<any> }>();

function cachedConfig<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = configCache.get(key);
  if (hit && Date.now() - hit.at < CONFIG_CACHE_TTL_MS) return hit.value;
  const value = load().catch((e) => {
    configCache.delete(key);
    throw e;
  });
  configCache.set(key, { at: Date.now(), value });
  return value;
}

function invalidateConfig(kind: 'jira' | 'tdn', userId: string) {
  configCache.delete(`${kind}:${userId}`);
}

export const userApi = {
  async getAllUsers(): Promise<UserProfile[]> {
    try {
      return await req<UserProfile[]>('/users');
    } catch (e: any) {
      console.warn("userApi.getAllUsers warning:", e.message || e);
      return [];
    }
  },

  /**
   * Lista da administração: ao contrário de getAllUsers, NÃO engole o erro. A tela precisa distinguir
   * "não há usuários" de "não consegui carregar" (e oferecer "Tentar de novo").
   */
  async listUsersOrThrow(): Promise<UserProfile[]> {
    return req<UserProfile[]>('/users');
  },

  async getUser(id: string): Promise<UserProfile | null> {
    try {
      return await req<UserProfile>(`/users/${id}`);
    } catch (e: any) {
      if (e.status === 404 || e.message?.includes('404') || e.name === 'TypeError' || e.message?.includes('Failed to fetch')) {
        return null;
      }
      throw e;
    }
  },

  async saveUser(user: Partial<UserProfile>): Promise<UserProfile> {
    try {
      return await req<UserProfile>('/users', {
        method: 'POST',
        body: JSON.stringify(user)
      });
    } catch (e: any) {
      console.warn("userApi.saveUser warning (backend offline?):", e.message || e);
      return user as UserProfile;
    }
  },

  /**
   * Grava qual é a conta da pessoa no Jira (o que o `/myself` devolveu ao conectar no perfil). É ela que liga a conta às
   * linhas do time: lembretes, Meu trabalho e o aviso dos seus itens dependem disso. Não engole erro: o servidor recusa
   * (403) uma conta que já é de outra pessoa, e a tela precisa dizer isso.
   */
  async linkJiraAccount(id: string, jiraAccountId: string): Promise<void> {
    const res = await authFetch(`${API_BASE_URL}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, jiraAccountId }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      let message = '';
      try {
        const body = JSON.parse(text) as { message?: string; error?: string };
        message = body.message || body.error || '';
      } catch {
        message = text;
      }
      throw new Error(message.trim() || `Erro HTTP ${res.status}`);
    }
  },

  /**
   * Alteração feita pelo admin no painel. Diferente de saveUser, NÃO engole erro: a tela precisa mostrar
   * "último admin", "não pode se rebaixar" etc. Manda só os campos alterados (o servidor só mexe em
   * papel/ativo quando o corpo traz esses campos).
   */
  async adminPatchUser(id: string, patch: { role?: string; active?: boolean }): Promise<UserProfile> {
    return req<UserProfile>('/users', { method: 'POST', body: JSON.stringify({ id, ...patch }) });
  },

  /** Vínculos de squad da conta (dono ou admin). */
  async getUserSquads(userId: string): Promise<Array<{ squadId: string; role?: string; displayName?: string; jiraAccountId?: string; dbId?: string | null }>> {
    return req(`/users/${encodeURIComponent(userId)}/squads`);
  },

  async getJiraConfig(userId: string): Promise<UserJiraConfig | null> {
    return cachedConfig(`jira:${userId}`, () => userApi.fetchJiraConfig(userId));
  },

  async fetchJiraConfig(userId: string): Promise<UserJiraConfig | null> {
    try {
      // 204 = ainda não configurou.
      return (await req<UserJiraConfig | undefined>(`/users/${userId}/jira-config`, {
        headers: callerHeaders(userId),
      })) ?? null;
    } catch (e: any) {
      if (e.status === 404 || e.status === 403 || e.message?.includes('404') || e.message?.includes('403') || e.name === 'TypeError' || e.message?.includes('Failed to fetch')) {
        return null;
      }
      throw e;
    }
  },

  async saveJiraConfig(userId: string, config: UserJiraConfig): Promise<UserJiraConfig> {
    // Falha sobe para quem chama: antes o erro era engolido e a tela dizia que o token estava guardado na conta.
    try {
      return await req<UserJiraConfig>(`/users/${userId}/jira-config`, {
        method: 'POST',
        headers: callerHeaders(userId),
        body: JSON.stringify(config)
      });
    } finally {
      invalidateConfig('jira', userId);
    }
  },

  async deleteJiraConfig(userId: string): Promise<void> {
    invalidateConfig('jira', userId);
    try {
      await req<void>(`/users/${userId}/jira-config`, {
        method: 'DELETE',
        headers: callerHeaders(userId),
      });
    } catch (e: any) {
      console.warn("userApi.deleteJiraConfig warning (backend offline?):", e.message || e);
    }
  },

  async getTdnConfig(userId: string): Promise<UserTdnConfig | null> {
    return cachedConfig(`tdn:${userId}`, () => userApi.fetchTdnConfig(userId));
  },

  async fetchTdnConfig(userId: string): Promise<UserTdnConfig | null> {
    try {
      return (await req<UserTdnConfig | undefined>(`/users/${userId}/tdn-config`, {
        headers: callerHeaders(userId),
      })) ?? null;
    } catch (e: any) {
      if (e.status === 404 || e.status === 403 || e.message?.includes('404') || e.message?.includes('403') || e.name === 'TypeError' || e.message?.includes('Failed to fetch')) {
        return null;
      }
      throw e;
    }
  },

  async saveTdnConfig(userId: string, config: UserTdnConfig): Promise<UserTdnConfig> {
    invalidateConfig('tdn', userId);
    try {
      return await req<UserTdnConfig>(`/users/${userId}/tdn-config`, {
        method: 'POST',
        headers: callerHeaders(userId),
        body: JSON.stringify(config)
      });
    } catch (e: any) {
      console.warn("userApi.saveTdnConfig warning (backend offline?):", e.message || e);
      return config;
    }
  },

  async deleteTdnConfig(userId: string): Promise<void> {
    invalidateConfig('tdn', userId);
    try {
      await req<void>(`/users/${userId}/tdn-config`, {
        method: 'DELETE',
        headers: callerHeaders(userId),
      });
    } catch (e: any) {
      console.warn("userApi.deleteTdnConfig warning (backend offline?):", e.message || e);
    }
  },

  async getMyself(domain: string, token: string): Promise<any> {
    const res = await authFetch(`${API_BASE_URL}/jira/myself`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ domain, token })
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || `Erro HTTP ${res.status}`);
    }
    return res.json();
  },

  async validateJiraToken(domain: string, token: string): Promise<{ valid: boolean; user?: any; error?: string }> {
    try {
      const data = await this.getMyself(domain, token);
      return { valid: true, user: data };
    } catch (e: any) {
      return { valid: false, error: e.message };
    }
  }
};


