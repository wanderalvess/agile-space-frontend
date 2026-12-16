/**
 * Aviso automático das discrepâncias: tipos do contrato do servidor, validação espelhada no cliente e o texto
 * do resumo da programação. Funções puras, para o teste cobrir o que a tela promete sem montá-la.
 */

export type AvisoFrequencia = 'DIARIA' | 'SEMANAL';

export interface AvisoConfig {
  ativo: boolean;
  frequencia: AvisoFrequencia;
  /** 1 = segunda ... 5 = sexta. */
  diasSemana: number[];
  /** "HH:mm". */
  hora: string;
  tipos: string[];
  canalChat: boolean;
  canalSino: boolean;
}

export interface AvisoState extends AvisoConfig {
  chatConfigurado: boolean;
  ultimoEnvioEm: string | null;
  proximoEnvioEm: string | null;
}

export type AvisoTestOutcome = 'ENVIADO' | 'SEM_CHAT' | 'FALHOU';

export interface AvisoTestResult {
  resultado: AvisoTestOutcome | string;
  mensagem: string;
}

export const AVISO_WEEKDAYS: readonly { value: number; label: string; plural: string }[] = [
  { value: 1, label: 'Seg', plural: 'Segundas' },
  { value: 2, label: 'Ter', plural: 'Terças' },
  { value: 3, label: 'Qua', plural: 'Quartas' },
  { value: 4, label: 'Qui', plural: 'Quintas' },
  { value: 5, label: 'Sex', plural: 'Sextas' },
];

/** Horas de 06:00 a 20:00, de 30 em 30 minutos. */
export const AVISO_HOURS: readonly string[] = Array.from({ length: 29 }, (_, i) => {
  const minutes = 6 * 60 + i * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
});

export function isHourInRange(hora: string): boolean {
  const m = /^(\d{2}):(\d{2})$/.exec(hora);
  if (!m) return false;
  const total = Number(m[1]) * 60 + Number(m[2]);
  return Number(m[2]) < 60 && total >= 6 * 60 && total <= 20 * 60;
}

/** Primeiro erro que o servidor também recusaria; `null` quando pode salvar. */
export function validateAviso(c: AvisoConfig): string | null {
  if (c.frequencia === 'SEMANAL' && c.diasSemana.length === 0) return 'Escolha ao menos um dia da semana.';
  if (c.tipos.length === 0) return 'Escolha ao menos um tipo de discrepância.';
  if (c.ativo && !c.canalChat && !c.canalSino) return 'Escolha ao menos um lugar para receber o aviso.';
  if (!isHourInRange(c.hora)) return 'Escolha uma hora entre 06:00 e 20:00.';
  return null;
}

function joinPt(parts: string[]): string {
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} e ${parts[parts.length - 1]}`;
}

/** "Todo dia útil às 08:00", "Segundas e quartas às 09:00". */
export function scheduleSummary(c: Pick<AvisoConfig, 'frequencia' | 'diasSemana' | 'hora'>): string {
  if (c.frequencia === 'DIARIA') return `Todo dia útil às ${c.hora}`;
  const days = [...new Set(c.diasSemana)].sort((a, b) => a - b)
    .map((d) => AVISO_WEEKDAYS.find((w) => w.value === d)?.plural)
    .filter((x): x is string => !!x)
    .map((p, i) => (i === 0 ? p : p.toLowerCase()));
  if (days.length === 0) return `Nenhum dia escolhido, às ${c.hora}`;
  return `${joinPt(days)} às ${c.hora}`;
}

export function toAvisoConfig(s: AvisoState): AvisoConfig {
  return {
    ativo: s.ativo, frequencia: s.frequencia, diasSemana: [...s.diasSemana].sort((a, b) => a - b),
    hora: s.hora, tipos: [...s.tipos], canalChat: s.canalChat, canalSino: s.canalSino,
  };
}

export function formatAvisoDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

// ---------------------------------------------------------------- aviso pessoal ("Meus avisos")

export type PessoalEscopo = 'MEUS' | 'SQUAD';

/** Preferência de aviso de uma pessoa (só sino). `MEUS` = itens atribuídos a ela; `SQUAD` = panorama (só liderança). */
export interface PessoalConfig {
  ativo: boolean;
  escopo: PessoalEscopo;
  frequencia: AvisoFrequencia;
  diasSemana: number[];
  hora: string;
  tipos: string[];
}

export interface PessoalState extends PessoalConfig {
  podeEscopoSquad: boolean;
  contaJiraCadastrada: boolean;
  ultimoEnvioEm: string | null;
  proximoEnvioEm: string | null;
}

/** Itens sem responsável não são de ninguém: o tipo não se aplica aos "meus itens". */
export const TIPO_SEM_DONO = 'SEM_RESPONSAVEL';

export function typesForScope(all: readonly string[], escopo: PessoalEscopo): string[] {
  return escopo === 'MEUS' ? all.filter((t) => t !== TIPO_SEM_DONO) : [...all];
}

export function validatePessoal(c: PessoalConfig, contaJiraCadastrada: boolean): string | null {
  if (c.frequencia === 'SEMANAL' && c.diasSemana.length === 0) return 'Escolha ao menos um dia da semana.';
  if (typesForScope(c.tipos, c.escopo).length === 0) return 'Escolha ao menos um tipo de discrepância.';
  if (!isHourInRange(c.hora)) return 'Escolha uma hora entre 06:00 e 20:00.';
  if (c.ativo && c.escopo === 'MEUS' && !contaJiraCadastrada) return 'Cadastre a sua conta do Jira em Configurações para receber o aviso dos seus itens.';
  return null;
}

export function toPessoalConfig(s: PessoalState): PessoalConfig {
  return {
    ativo: s.ativo, escopo: s.escopo, frequencia: s.frequencia, diasSemana: [...s.diasSemana].sort((a, b) => a - b),
    hora: s.hora, tipos: [...s.tipos],
  };
}
