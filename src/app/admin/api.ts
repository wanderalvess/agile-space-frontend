export interface AdminStats {
  totalUsers: number;
  totalShowcaseSessions: number;
  totalFeedbacks: number;
  totalKanbanCards: number;
  totalReleases: number;
  totalPokerRooms: number;
  totalRetroBoards: number;
  totalSprintPlannings: number;
  totalHealthCheckBoards: number;
  totalBrainstormingBoards: number;
  totalSessions: number;
  totalParticipations: number;
  avgSessionDurationMinutes: number | null;
  sessionDurationSampleSize: number;
}

/** Aviso v2 (contrato home-api, seção 1): tipo, público, vigência e link. */
export type Announcement = AnnouncementDto;

export interface AuditLogData {
  id?: string;
  action: string;
  performedBy: string;
  details?: string;
  createdAt?: string;
}

export interface PasswordResetRequest {
  id: string;
  userEmail: string;
  userName?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';
  /** Token do link de redefinição: só vem na resposta que gera o link (o servidor guarda apenas o hash). */
  resetToken?: string;
  tokenExpiresAt?: string;
  usedAt?: string;
  requestedAt: string;
  approvedAt?: string;
  approvedBy?: string;
}

export interface ApiKeyData {
  id: string;
  name: string;
  ownerUserId?: string;
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
  expiresAt?: string | null;
}

export interface CreatedApiKey {
  id: string;
  name: string;
  rawKey: string;
  createdAt: string;
}

import { authFetch } from '@/lib/auth-client';
import { adminAnnouncementsApi, type AnnouncementDto, type AnnouncementInput } from '@/lib/home-api';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

/** Permissão por conta, dada por um administrador (ex.: CRIAR_EQUIPES). */
export interface PermissionDef {
  key: string;
  label: string;
  description: string;
}

export interface PermissionsView {
  catalog: PermissionDef[];
  /** userId -> chaves das permissões que a conta tem (só quem tem alguma). */
  byUser: Record<string, string[]>;
}

async function req<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await authFetch(`${API_BASE_URL}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) throw new Error(`Admin API error ${res.status}`);
  if (res.status === 204) return undefined as T;
  // Vários endpoints de admin (ex.: revoke) respondem 200 SEM corpo (ResponseEntity.ok().build() no
  // backend); .json() em corpo vazio lança "Unexpected end of JSON input" e a tela mostrava erro
  // mesmo com a operação já feita no servidor.
  const text = await res.text();
  if (!text) return undefined as T;
  return JSON.parse(text) as T;
}

export const adminApi = {
  async getStats(): Promise<AdminStats> {
    return req<AdminStats>('/admin/stats');
  },

  async getConfig(key: string): Promise<string> {
    const res = await authFetch(`${API_BASE_URL}/admin/configs/${key}`);
    if (res.status === 404) return '';
    if (!res.ok) throw new Error(`Admin Config error ${res.status}`);
    return res.text();
  },

  async setConfig(key: string, value: string): Promise<void> {
    const res = await authFetch(`${API_BASE_URL}/admin/configs/${key}`, {
      method: 'POST',
      body: value
    });
    // Antes a resposta não era conferida: 403 ou 500 virava "salvo".
    if (!res.ok) throw new Error(`Admin Config error ${res.status}`);
  },

  /**
   * Limpa uma configuração (a tela volta à cor do tema). O servidor não tem endpoint de remoção: tenta o
   * valor vazio e, se ele recusar o corpo vazio, grava um espaço, que as telas leem como vazio.
   */
  async clearConfig(key: string): Promise<void> {
    try {
      await adminApi.setConfig(key, '');
    } catch {
      await adminApi.setConfig(key, ' ');
    }
  },

  getAnnouncements(): Promise<Announcement[]> {
    return adminAnnouncementsApi.list();
  },

  createAnnouncement(input: AnnouncementInput): Promise<Announcement> {
    return adminAnnouncementsApi.create(input);
  },

  updateAnnouncement(id: string, input: AnnouncementInput): Promise<Announcement> {
    return adminAnnouncementsApi.update(id, input);
  },

  deleteAnnouncement(id: string): Promise<void> {
    return adminAnnouncementsApi.remove(id);
  },

  async getAuditLogs(): Promise<AuditLogData[]> {
    return req<AuditLogData[]>('/admin/audit-logs');
  },

  async logAction(action: string, performedBy: string, details?: string): Promise<AuditLogData> {
    return req<AuditLogData>(`/admin/audit-logs?action=${encodeURIComponent(action)}&performedBy=${encodeURIComponent(performedBy)}`, {
      method: 'POST',
      body: details
    });
  },

  async getSessions(): Promise<any[]> {
    return req<any[]>('/admin/sessions?limite=5000');
  },

  /** Apaga de vez uma conta INATIVA. Erros trazem o motivo do servidor ("Desative a conta antes de apagar."). */
  async deleteUser(id: string): Promise<{ id: string; email: string; removidos: Record<string, number> }> {
    const res = await authFetch(`${API_BASE_URL}/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (!res.ok) {
      let message = 'Não foi possível apagar a conta.';
      try {
        const body = await res.json();
        if (typeof body?.message === 'string' && body.message) message = body.message;
      } catch {
        /* sem corpo JSON */
      }
      throw new Error(message);
    }
    return res.json();
  },

  async deleteSession(id: string, type: string): Promise<void> {
    return req<void>(`/admin/sessions/${encodeURIComponent(id)}?type=${encodeURIComponent(type)}`, { method: 'DELETE' });
  },

  async getPasswordResets(): Promise<PasswordResetRequest[]> {
    return req<PasswordResetRequest[]>('/admin/password-resets');
  },

  async rejectPasswordReset(id: string): Promise<PasswordResetRequest> {
    return req<PasswordResetRequest>(`/admin/password-resets/${encodeURIComponent(id)}/reject`, { method: 'POST' });
  },

  async approvePasswordReset(id: string): Promise<PasswordResetRequest> {
    return req<PasswordResetRequest>(`/admin/password-resets/${encodeURIComponent(id)}/approve`, {
      method: 'POST'
    });
  },

  /** Redefinição iniciada pelo admin: gera e aprova de uma vez e devolve o link (resetToken) de uso único. */
  /** Permissões por conta (Usuários & Acesso): catálogo e quem tem cada uma. */
  async getPermissions(): Promise<PermissionsView> {
    return req<PermissionsView>('/admin/permissions');
  },

  async setPermission(userId: string, permission: string, granted: boolean): Promise<string[]> {
    return req<string[]>(`/admin/permissions/${encodeURIComponent(userId)}/${encodeURIComponent(permission)}`, {
      method: 'PUT',
      body: JSON.stringify({ granted }),
    });
  },

  async resetUserPassword(userId: string): Promise<PasswordResetRequest> {
    return req<PasswordResetRequest>(`/admin/users/${encodeURIComponent(userId)}/reset-password`, {
      method: 'POST'
    });
  },

  async getApiKeys(): Promise<ApiKeyData[]> {
    return req<ApiKeyData[]>('/admin/api-keys');
  },

  /** expiresIn: '30' | '90' | '180' | 'never'. Omitido = 90 dias. */
  async createApiKey(name: string, expiresIn?: string): Promise<CreatedApiKey> {
    const expiry = !expiresIn ? {} : expiresIn === 'never' ? { neverExpires: 'true' } : { expiresInDays: expiresIn };
    return req<CreatedApiKey>('/admin/api-keys', {
      method: 'POST',
      body: JSON.stringify({ name, ...expiry }),
    });
  },

  async renewApiKey(id: string, expiresIn?: string): Promise<ApiKeyData> {
    const expiry = !expiresIn ? {} : expiresIn === 'never' ? { neverExpires: true } : { expiresInDays: Number(expiresIn) };
    return req<ApiKeyData>(`/admin/api-keys/${encodeURIComponent(id)}/renew`, {
      method: 'POST',
      body: JSON.stringify(expiry),
    });
  },

  async revokeApiKey(id: string): Promise<void> {
    return req<void>(`/admin/api-keys/${encodeURIComponent(id)}/revoke`, { method: 'POST' });
  }
};

// Lidos antes do login (branding, banner de anúncio) — sem JWT, isento do
// gate de role=ADMIN que protege /admin/*. Usa fetch puro (não authFetch)
// porque essas telas rodam acima do AuthProvider na árvore de providers.
export const publicApi = {
  async getSystemConfig(): Promise<Record<string, string>> {
    try {
      const res = await fetch(`${API_BASE_URL}/public/system-config`);
      if (!res.ok) return {};
      return await res.json();
    } catch {
      return {};
    }
  },

  async getAnnouncements(): Promise<Announcement[]> {
    try {
      const res = await fetch(`${API_BASE_URL}/public/announcements`);
      if (!res.ok) return [];
      return await res.json();
    } catch {
      return [];
    }
  }
};
