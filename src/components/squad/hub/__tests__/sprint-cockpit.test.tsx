import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SprintCriteria, SprintVerdict } from '../SprintCockpit';
import { criterionValue, variationText, type CockpitData } from '@/lib/squad-cockpit';

afterEach(cleanup);

function cockpit(over: Partial<CockpitData> = {}): CockpitData {
  return {
    squadId: 'SQ',
    sprintId: '42',
    sprintNome: 'Sprint 42',
    diaUtilAtual: 7,
    diasUteisTotal: 10,
    lideranca: true,
    saude: {
      estado: 'critico',
      titulo: 'A sprint precisa de decisão hoje',
      diagnostico: ['Previsão de entrega: 49 h ficam para a próxima sprint.', '1 critério ainda não tem dado e não entra no veredito.'],
      acoes: [
        { texto: 'Escalar o T-1 e destravar o item', porque: 'Sinalizado no Jira; parado há 4 dias úteis.', quem: 'Agile Master' },
        { texto: 'Negociar a saída de cerca de 49 h', porque: 'Previsão de sobra.', quem: 'Product Owner' },
      ],
    },
    criterios: [
      { id: 'previsao', titulo: 'Previsão de entrega', estado: 'critico', valor: 49, unidade: 'h', detalhe: '49 h ficam para a próxima sprint.', variacaoOntem: 8.3, limites: 'até 15% no rumo' },
      { id: 'parados', titulo: 'Parados além do normal', estado: 'sem-dado', valor: null, unidade: 'itens', detalhe: 'Precisa de 5 itens concluídos.', variacaoOntem: null, limites: 'limite da squad' },
    ],
    ...over,
  };
}

describe('SprintVerdict: issues clicáveis e coluna da esquerda', () => {
  const comIssue = () => cockpit({ saude: { estado: 'critico', titulo: 'A sprint precisa de decisão hoje', diagnostico: [], acoes: [
    { texto: 'Escalar o DDW-5966 e destravar o item', porque: 'Parado; depende do DDW-6088 também (UTF-8, ISO-8601).', quem: 'Agile Master' },
  ] } });

  it('com o endereço do Jira, cada número de issue vira link que abre o Jira em nova aba', () => {
    render(<SprintVerdict cockpit={comIssue()} jiraDomain="empresa.atlassian.net" projectKey="DDW" />);
    const a = screen.getByRole('link', { name: /DDW-5966/ }) as HTMLAnchorElement;
    expect(a.href).toBe('https://empresa.atlassian.net/browse/DDW-5966');
    expect(a.target).toBe('_blank');
    expect(a.rel).toContain('noopener');
    expect(screen.getByRole('link', { name: /DDW-6088/ })).toBeTruthy();
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });

  it('sem endereço do Jira o texto fica puro, sem link', () => {
    render(<SprintVerdict cockpit={comIssue()} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('Escalar o DDW-5966 e destravar o item')).toBeTruthy();
  });

  it('o que vem de fora (barras) ocupa a coluna do veredito, onde antes sobrava espaço', () => {
    render(<SprintVerdict cockpit={comIssue()}><p>Barras de progresso</p></SprintVerdict>);
    expect(screen.getByText('Barras de progresso')).toBeTruthy();
  });
});

describe('SprintVerdict', () => {
  it('mostra o veredito em palavras, as ações com quem age e o porquê', () => {
    render(<SprintVerdict cockpit={cockpit()} />);
    expect(screen.getByText('Crítica')).toBeTruthy();
    expect(screen.getByText('A sprint precisa de decisão hoje')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'O que fazer agora' })).toBeTruthy();
    expect(screen.getByText('Escalar o T-1 e destravar o item')).toBeTruthy();
    expect(screen.getByText('Agile Master')).toBeTruthy();
    expect(screen.getByText('Sinalizado no Jira; parado há 4 dias úteis.')).toBeTruthy();
  });

  it('não repete o detalhe dos critérios, que já está nos cartões; mantém o aviso de falta de dado', () => {
    render(<SprintVerdict cockpit={cockpit()} />);
    expect(screen.queryByText(/Previsão de entrega: 49 h/)).toBeNull();
    expect(screen.getByText(/1 critério ainda não tem dado/)).toBeTruthy();
  });

  it('sem dado: explica e não inventa ações', () => {
    render(
      <SprintVerdict
        cockpit={cockpit({ saude: { estado: 'sem-dado', titulo: 'Ainda não há dado para um veredito', diagnostico: [], acoes: [] } })}
      />,
    );
    expect(screen.getByText('Sem dado')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'O que fazer agora' })).toBeNull();
  });

  it('ação com tela própria ganha "Ver os itens"; o que passou das 5 aparece como "E mais N"', () => {
    render(<SprintVerdict cockpit={cockpit({ saude: { estado: 'atencao', titulo: 'A sprint pede atenção', diagnostico: [], acoesOcultas: 2, acoes: [
      { id: 'sem-responsavel', texto: 'Definir quem cuida do T-9', porque: 'Em andamento e sem responsável no Jira: T-9.', quem: 'Agile Master',
        link: '/squad/metricas?pergunta=discrepancias&tipo=SEM_RESPONSAVEL' },
      { id: 'externo', texto: 'Outra', porque: 'x', quem: 'Time', link: '//fora.com' },
    ] } })} />);
    const links = screen.getAllByRole('link', { name: 'Ver os itens' });
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('/squad/metricas?pergunta=discrepancias&tipo=SEM_RESPONSAVEL');
    expect(screen.getByText('E mais 2 ações, que aparecem quando estas forem resolvidas.')).toBeTruthy();
  });

  it('veredito sem ação pede para manter o ritmo', () => {
    render(<SprintVerdict cockpit={cockpit({ saude: { estado: 'ok', titulo: 'A sprint está no rumo', diagnostico: [], acoes: [] } })} />);
    expect(screen.getByText('No rumo')).toBeTruthy();
    expect(screen.getByText(/Nenhuma ação necessária/)).toBeTruthy();
  });
});

describe('SprintCriteria', () => {
  it('cada critério mostra estado em palavra, valor, variação e o limite à vista', () => {
    render(<SprintCriteria cockpit={cockpit()} />);
    const list = screen.getByRole('list', { name: 'Critérios da saúde da sprint' });
    const first = within(list).getAllByRole('listitem')[0];
    expect(within(first).getByText('crítico')).toBeTruthy();
    expect(within(first).getByText('49 h')).toBeTruthy();
    expect(within(first).getByText('+8,3 h desde ontem')).toBeTruthy();
    expect(within(first).getByText('até 15% no rumo')).toBeTruthy();
  });

  it('critério sem dado mostra o motivo, não um número', () => {
    render(<SprintCriteria cockpit={cockpit()} />);
    const second = within(screen.getByRole('list', { name: 'Critérios da saúde da sprint' })).getAllByRole('listitem')[1];
    expect(within(second).getByText('sem dado')).toBeTruthy();
    expect(within(second).getByText('Precisa de 5 itens concluídos.')).toBeTruthy();
  });
});

describe('formatos', () => {
  it('variação: igual, sobe, desce e sem comparação', () => {
    expect(variationText(0, 'h')).toBe('igual a ontem');
    expect(variationText(3, 'itens')).toBe('+3 desde ontem');
    expect(variationText(-2.5, 'h')).toBe('−2,5 h desde ontem');
    expect(variationText(4, '%')).toBe('+4 pontos desde ontem');
    expect(variationText(null, 'h')).toBeNull();
  });

  it('valor do critério usa a unidade do servidor', () => {
    expect(criterionValue({ id: 'x', titulo: '', estado: 'ok', valor: 88.2, unidade: '%', detalhe: '', variacaoOntem: null, limites: '' })).toBe('88,2%');
    expect(criterionValue({ id: 'x', titulo: '', estado: 'sem-dado', valor: null, unidade: 'h', detalhe: '', variacaoOntem: null, limites: '' })).toBe('—');
  });
});
