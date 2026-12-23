/**
 * joltService.ts
 * Execução de transformações Jolt no servidor do portal (biblioteca oficial Bazaarvoice, em Java).
 * A rota é pública (visitante executa sem login, com limite por IP); `authFetch` manda o token quando há sessão.
 */

import { authFetch } from '@/lib/auth-client';
import { rawProperty } from '@/lib/json-raw';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8002/api';

export interface JoltBackendTransformResult {
  success: boolean;
  output: unknown;
  /** A saída como o servidor escreveu: 12345678901234567890 e 1.0 não passam pelo JavaScript. */
  outputText?: string;
  executionTimeMs: number;
  error?: string;
}

/**
 * Lê a mensagem de erro de uma resposta HTTP do backend. O Spring devolve JSON
 * ({message}, {error}); isso não deve aparecer cru na tela.
 */
export async function readApiError(res: Response, fallback: string): Promise<string> {
  const text = await res.text().catch(() => '');
  let msg = '';
  if (text) {
    try {
      const json = JSON.parse(text);
      msg = (typeof json?.message === 'string' && json.message) || (typeof json?.error === 'string' && json.error) || '';
    } catch {
      msg = text.length <= 300 && !text.trim().startsWith('<') ? text : '';
    }
  }
  return msg || `${fallback} (${res.status})`;
}

/**
 * Executa a transformação no servidor. Entrada e spec vão como texto (JSON já conferido por quem chama), para número
 * grande e casa decimal chegarem inteiros. `signal` permite abandonar a chamada (ex.: a pessoa trocou de layout
 * enquanto executava): a resposta atrasada não deve aparecer na tela.
 */
export async function transformJoltBackend(
  inputText: string,
  specText: string,
  signal?: AbortSignal,
): Promise<JoltBackendTransformResult> {
  const res = await authFetch(`${API_BASE_URL}/jolt/transform`, {
    method: 'POST',
    body: `{"input":${inputText},"spec":${specText}}`,
    signal,
  });

  if (!res.ok) {
    if (res.status === 401) throw new Error('Sua sessão terminou. Entre de novo para executar.');
    throw new Error(await readApiError(res, 'Não foi possível executar a transformação'));
  }

  const text = await res.text();
  const result = JSON.parse(text) as JoltBackendTransformResult;
  const outputText = rawProperty(text, 'output');
  return outputText === null ? result : { ...result, outputText };
}
