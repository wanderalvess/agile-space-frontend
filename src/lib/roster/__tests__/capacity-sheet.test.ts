import { describe, expect, it } from 'vitest';
import type { SquadMember } from '@/lib/types';
import type { CapacityRule } from '../calc';
import {
  CAPACITY_SHEET_HEADERS,
  buildCapacitySheetCsv,
  buildCapacityTemplateCsv,
  buildSheetWrites,
  countByStatus,
  parseCapacitySheet,
} from '../capacity-sheet';

const rule: CapacityRule = { method: 'STANDARD', baseHours: 6, focusFactorText: '0,85' };
const m = (over: Partial<SquadMember>): SquadMember => ({ dbId: 'd', squadId: 'S', jiraAccountId: 'x', displayName: 'X', ...over });

const ana = m({ jiraAccountId: 'ana.souza', displayName: 'Ana Souza', email: 'ana@x.com', role: 'Developer', capacityHoursPerDay: 6, inTeam: true });
const bruno = m({ jiraAccountId: 'bruno', displayName: 'Bruno Lima', email: 'bruno@x.com', role: 'QA', capacityHoursPerDay: 5, inTeam: true });
const pl = m({ jiraAccountId: 'pl1', displayName: 'Paula PL', email: 'pl@x.com', role: 'People Lead', capacityHoursPerDay: 4, inTeam: true });
// mesma pessoa em duas linhas do time (conta diferente, mesmo e-mail)
const duoA = m({ jiraAccountId: 'duo.a', displayName: 'Duo A', email: 'duo@x.com', capacityHoursPerDay: 6 });
const duoB = m({ jiraAccountId: 'duo.b', displayName: 'Duo B', email: 'duo@x.com', capacityHoursPerDay: 6 });
const team = [ana, bruno, pl, duoA, duoB];

const sheet = (...lines: string[]) => [CAPACITY_SHEET_HEADERS.join(';'), ...lines].join('\n');
const byLine = (text: string) => parseCapacitySheet(text, team, rule)!.rows;

describe('Planilha de capacidade: modelo', () => {
  it('tem as seis colunas A–F na ordem combinada', () => {
    const first = buildCapacityTemplateCsv().replace('﻿', '').split('\r\n')[0];
    expect(first).toBe('ID da conta Jira;E-mail;Nome;Papel;Horas por dia;Observação');
  });
});

describe('Planilha de capacidade: prévia por linha', () => {
  it('classifica Alterada, Sem mudança, Valor inválido, Não encontrada e Duplicada no time', () => {
    const rows = byLine(sheet(
      'ana.souza;;Ana Souza;Developer;7;',          // alterada
      'bruno;;Bruno Lima;QA;5;',                     // sem mudança
      'pl1;;Paula PL;People Lead;abc;',              // inválido
      'ninguem;ninguem@x.com;Fulano;QA;6;',          // não encontrada
      ';duo@x.com;Duo;QA;6;',                        // duplicada (e-mail nas duas linhas)
    ));
    expect(rows.map((r) => r.status)).toEqual(['changed', 'unchanged', 'invalid', 'notFound', 'duplicate']);
  });

  it('nunca casa pelo nome: sem conta nem e-mail a linha não é encontrada', () => {
    const rows = byLine(sheet(';;Ana Souza;Developer;8;'));
    expect(rows[0].status).toBe('notFound');
    expect(rows[0].member).toBeUndefined();
  });

  it('nome certo com conta errada não casa pelo nome', () => {
    const rows = byLine(sheet('outra.conta;;Ana Souza;Developer;8;'));
    expect(rows[0].status).toBe('notFound');
  });

  it('conta e e-mail que apontam para duas pessoas diferentes = Duplicada no time', () => {
    const rows = byLine(sheet('ana.souza;bruno@x.com;;;8;'));
    expect(rows[0].status).toBe('duplicate');
  });

  it('casa por e-mail e por conta sem diferenciar caixa', () => {
    const rows = byLine(sheet('ANA.SOUZA;;;;7;', ';BRUNO@X.COM;;;6;'));
    expect(rows.map((r) => [r.status, r.member?.jiraAccountId])).toEqual([['changed', 'ana.souza'], ['changed', 'bruno']]);
  });

  it('horas fora de 0–24, vazias ou com texto são Valor inválido; vírgula decimal vale', () => {
    const rows = byLine(sheet('ana.souza;;;;-1;', 'bruno;;;;25;', 'pl1;;;;;', 'duo.a;;;;5,5;'));
    expect(rows.map((r) => r.status)).toEqual(['invalid', 'invalid', 'invalid', 'changed']);
    expect(rows[3].newHours).toBe(5.5);
  });

  it('a mesma pessoa duas vezes no arquivo: só a primeira vale', () => {
    const rows = byLine(sheet('ana.souza;;;;7;', 'ana.souza;;;;8;'));
    expect(rows.map((r) => r.status)).toEqual(['changed', 'invalid']);
    expect(rows[1].reason).toMatch(/linha 2/);
  });

  it('PL, PO, SME e Agile Master entram: a capacidade deles pode existir', () => {
    const rows = byLine(sheet('pl1;;;People Lead;3;'));
    expect(rows[0].status).toBe('changed');
  });

  it('só observação diferente também conta como alterada', () => {
    const rows = byLine(sheet('ana.souza;;;;6;Meio período'));
    expect(rows[0].status).toBe('changed');
    expect(rows[0].notesChanged).toBe(true);
  });

  it('aceita colunas fora de ordem pelo cabeçalho e ignora linhas em branco', () => {
    const text = 'Horas por dia;E-mail\n8;ana@x.com\n;\n';
    const r = parseCapacitySheet(text, team, rule)!;
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].status).toBe('changed');
  });

  it('arquivo sem linhas de dados devolve null', () => {
    expect(parseCapacitySheet(CAPACITY_SHEET_HEADERS.join(';'), team, rule)).toBeNull();
  });
});

describe('Planilha de capacidade: gravação', () => {
  it('grava só as linhas Alterada, sem mudar papel, e-mail nem vínculo', () => {
    const rows = byLine(sheet('ana.souza;;;QA;7;', 'bruno;;;;5;', 'ninguem;;;;6;', 'pl1;;;;x;'));
    expect(countByStatus(rows)).toMatchObject({ changed: 1, unchanged: 1, notFound: 1, invalid: 1 });
    const writes = buildSheetWrites(rows, rule, new Date('2026-01-01T00:00:00Z'));
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatchObject({
      jiraAccountId: 'ana.souza',
      role: 'Developer', // o papel da planilha (QA) não grava: troca de papel é do Time
      email: 'ana@x.com',
      capacityHoursPerDay: 7,
      overrideType: 'IMPORTED_EXCEL',
    });
  });
});

describe('Planilha de capacidade: exportação', () => {
  it('exporta todo o time, inclusive liderança, no mesmo formato do modelo', () => {
    const csv = buildCapacitySheetCsv([ana, pl, m({ jiraAccountId: 'sem', displayName: 'Sem Papel', inTeam: false })], rule).replace('﻿', '');
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('ID da conta Jira;E-mail;Nome;Papel;Horas por dia;Observação');
    expect(lines[1]).toBe('ana.souza;ana@x.com;Ana Souza;Developer;6;');
    expect(lines[2]).toContain('People Lead;4');
    expect(lines[3]).toContain('Sem papel definido');
  });

  it('o arquivo exportado volta pela importação sem mudança', () => {
    const csv = buildCapacitySheetCsv(team, rule);
    const rows = parseCapacitySheet(csv, team, rule)!.rows;
    // as duas linhas do duo apontam para duas pessoas pelo e-mail: continuam duplicadas; as demais ficam sem mudança
    expect(rows.filter((r) => r.status === 'changed')).toHaveLength(0);
    expect(rows.filter((r) => r.status === 'unchanged').map((r) => r.jiraAccountId)).toEqual(['ana.souza', 'bruno', 'pl1']);
  });
});
