import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ImportPreview, OWN_ROLES } from '../ImportPreview';
import type { ProjectDetail, ProjectMemberRoleItem } from '@/services/projectService';

const member = (over: Partial<ProjectMemberRoleItem>): ProjectMemberRoleItem =>
  ({ displayName: 'Pessoa', roleName: 'Developer', leadership: false, ...over }) as ProjectMemberRoleItem;

const project = {
  id: 'DDFISCAL', name: 'Distribuição Fiscal', segmentName: 'Distribuição', tribeName: '', locality: '', vicePresident: '', vpArea: '', status: '',
  members: [
    member({ displayName: 'Ana Lider', email: 'ana@x.com', jiraAccountId: 'ana', roleName: 'People Lead', leadership: true }),
    member({ displayName: 'Beto Dev', email: 'beto@x.com', jiraAccountId: 'beto' }),
  ],
} as unknown as ProjectDetail;

const setup = (isMe: (m: ProjectMemberRoleItem) => boolean) => {
  const onConfirm = vi.fn();
  render(<ImportPreview project={project} isMe={isMe} busy={false} onBack={() => {}} onConfirm={onConfirm} />);
  return onConfirm;
};

describe('prévia da importação: quem importa escolhe o próprio cargo', () => {
  it('todos os campos da squad, inclusive VP e Área VP, são digitáveis e seguem na confirmação', () => {
    const onConfirm = setup(() => false);
    fireEvent.change(screen.getByLabelText(/^VP/), { target: { value: 'Fulano' } });
    fireEvent.change(screen.getByLabelText(/^Área VP/), { target: { value: 'Varejo' } });
    fireEvent.click(screen.getByRole('button', { name: /Importar 2 pessoas/ }));
    const body = onConfirm.mock.calls[0][0];
    expect(body.vicePresident).toBe('Fulano');
    expect(body.vpArea).toBe('Varejo');
  });

  it('fora da lista: manda o cargo escolhido para quem importa (padrão: sem papel definido)', () => {
    const onConfirm = setup(() => false);
    expect(screen.getByLabelText('Seu cargo nesta squad')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Importar 2 pessoas/ }));
    expect(onConfirm.mock.calls[0][0].creatorRoleName).toBe('Sem papel definido');
  });

  it('com "Sou eu" numa linha, o cargo vai na própria linha e não há cargo avulso', () => {
    const onConfirm = setup(() => false);
    fireEvent.click(screen.getAllByRole('button', { name: /Sou eu/ })[1]);
    fireEvent.click(screen.getByRole('button', { name: /Importar 2 pessoas/ }));
    const body = onConfirm.mock.calls[0][0];
    expect(body.creatorRoleName).toBeUndefined();
    expect(body.members.find((m: { jiraAccountId: string }) => m.jiraAccountId === 'beto').linkToMe).toBe(true);
  });

  it('a linha de liderança de outra pessoa continua travada; a sua, não', () => {
    setup((m) => m.jiraAccountId === 'ana');
    expect(screen.getByLabelText('Cargo de Ana Lider')).toBeTruthy(); // você: seletor liberado
    expect(screen.queryByLabelText('Cargo travado')).toBeNull();
  });

  it('o seu cargo pode ser liderança', () => {
    expect(OWN_ROLES).toEqual(expect.arrayContaining(['Agile Master', 'People Lead', 'Product Owner']));
  });
});
