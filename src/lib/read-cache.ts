/**
 * Cache curto das leituras da squad, no navegador. Trocar de aba na /squad montava a tela de novo e repetia as mesmas
 * leituras (rollup, issues e time, às vezes duas vezes no mesmo instante). Aqui:
 * - a mesma leitura em andamento é dividida entre quem pede (nada sai em dobro);
 * - por `FRESH_MS` depois de chegar, quem pede de novo recebe a mesma resposta, sem ir ao servidor;
 * - `peekRead` devolve a última resposta boa, de qualquer idade, para a tela aparecer já preenchida enquanto atualiza;
 * - erro não fica guardado: a próxima leitura tenta de novo;
 * - qualquer escrita da squad apaga o que está guardado dela (`invalidateReads`).
 */

export const FRESH_MS = 30_000;
const MAX_ENTRIES = 300;

interface Entry {
  at: number;
  promise: Promise<unknown>;
  data?: unknown;
  hasData: boolean;
}

const entries = new Map<string, Entry>();
const lastGood = new Map<string, unknown>();

export function cachedRead<T>(key: string, loader: () => Promise<T>, freshMs: number = FRESH_MS): Promise<T> {
  const hit = entries.get(key);
  if (hit && Date.now() - hit.at < freshMs) return hit.promise as Promise<T>;
  const entry: Entry = { at: Date.now(), promise: Promise.resolve(), hasData: false };
  entry.promise = loader().then(
    (data) => {
      entry.data = data;
      entry.hasData = true;
      entry.at = Date.now();
      lastGood.set(key, data);
      return data;
    },
    (err: unknown) => {
      if (entries.get(key) === entry) entries.delete(key);
      throw err;
    },
  );
  entries.set(key, entry);
  if (entries.size > MAX_ENTRIES) {
    const oldest = entries.keys().next().value;
    if (oldest !== undefined) entries.delete(oldest);
  }
  if (lastGood.size > MAX_ENTRIES) {
    const oldest = lastGood.keys().next().value;
    if (oldest !== undefined) lastGood.delete(oldest);
  }
  return entry.promise as Promise<T>;
}

/** A última resposta boa desta leitura (qualquer idade), ou `undefined`. */
export function peekRead<T>(key: string): T | undefined {
  return lastGood.get(key) as T | undefined;
}

/** Apaga o que começa com `prefix` (as respostas frescas e as últimas boas). Sem prefixo, apaga tudo. */
export function invalidateReads(prefix = ''): void {
  for (const k of [...entries.keys()]) if (k.startsWith(prefix)) entries.delete(k);
  for (const k of [...lastGood.keys()]) if (k.startsWith(prefix)) lastGood.delete(k);
}
