import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const api = vi.hoisted(() => ({ get: vi.fn() }));
const chatApiMock = vi.hoisted(() => ({ list: vi.fn(), save: vi.fn(), remove: vi.fn(), test: vi.fn() }));
const avisosApiMock = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn(), sendNow: vi.fn() }));
const designadosApiMock = vi.hoisted(() => ({ list: vi.fn(), add: vi.fn(), remove: vi.fn(), acesso: vi.fn() }));
const nav = vi.hoisted(() => ({ push: vi.fn(), switchProject: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
const copy = vi.hoisted(() => vi.fn());
const profile = vi.hoisted(() => ({ role: 'MEMBER' }));

vi.mock('../api', async (orig) => ({ ...(await orig<typeof import('../api')>()), acompanhamentoApi: api, chatApi: chatApiMock, avisosApi: avisosApiMock, designadosApi: designadosApiMock }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: nav.push }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ switchProject: nav.switchProject }) }));
vi.mock('@/context/UserContext', () => ({ useUserContext: () => ({ userProfile: { role: profile.role } }) }));
vi.mock('@/hooks/useActiveSquad', () => ({ useActiveSquad: () => ({ squadId: 'DDWMISSI', squadName: 'DDWMISSI' }) }));
vi.mock('@/lib/copy-to-clipboard', () => ({ copyToClipboard: copy }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }));
vi.mock('@/components/page/PageShell', () => ({ PageShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));
vi.mock('@/components/page/PageHeader', () => ({
  PageHeader: ({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) => <header><h1>{title}</h1><p>{subtitle}</p>{actions}</header>,
}));

import { AvisosScreen } from '../AvisosScreen';
import { AvisosSection } from '@/components/squad/shell/ConfigSections';
import { resetDesignatedAccess } from '@/hooks/useDesignatedAccess';

beforeEach(() => {
  profile.role = 'MEMBER';
  chatApiMock.list.mockReset().mockResolvedValue([]);
  chatApiMock.save.mockReset();
  chatApiMock.remove.mockReset();
  chatApiMock.test.mockReset();
  // Por padrão a pessoa lidera a DDWMISSI; os testes que precisam de outro cenário sobrescrevem.
  avisosApiMock.get.mockReset().mockResolvedValue({ consolidate: false, squads: [{ squadId: 'DDWMISSI', key: 'DDWMISSI', name: 'DDWMISSI', hoursDigest: true, riskAlert: true }] });
  avisosApiMock.save.mockReset();
  avisosApiMock.sendNow.mockReset();
  designadosApiMock.list.mockReset().mockResolvedValue([]);
  designadosApiMock.add.mockReset();
  designadosApiMock.remove.mockReset();
  designadosApiMock.acesso.mockReset().mockResolvedValue([]);
  resetDesignatedAccess();
  localStorage.setItem('agileSpace_auth_token', 'test-token');
  nav.push.mockReset();
  nav.switchProject.mockReset();
  toast.mockReset();
  copy.mockReset();
});


describe('Configurações › Avisos (Google Chat da squad)', () => {
  it('o painel do Google Chat aparece só para a squad que a pessoa lidera, desligado, e liga o webhook sem mostrar a URL', async () => {
    chatApiMock.list.mockResolvedValue([{ squadId: 'DDWMISSI', configured: false, spaceHint: null, lastDigestDay: null, lastError: null, lastErrorAt: null }]);
    chatApiMock.save.mockResolvedValue({ squadId: 'DDWMISSI', configured: true, spaceHint: '1234', lastDigestDay: null, lastError: null, lastErrorAt: null });
    render(<AvisosSection />);

    const toggle = await screen.findByRole('button', { name: /Avisos no Google Chat/ });
    expect(within(toggle).getByText('Desligado')).toBeTruthy();
    fireEvent.click(toggle);
    expect(screen.getByText(/Use um espaço só da liderança/)).toBeTruthy();

    const field = screen.getByLabelText('URL do webhook do Google Chat') as HTMLInputElement;
    expect(field.type).toBe('password'); // a URL é segredo: não fica legível na tela
    fireEvent.change(field, { target: { value: '  https://chat.googleapis.com/v1/spaces/AAAAxyz1234/messages?key=k&token=t  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ligar' }));

    await waitFor(() => expect(chatApiMock.save).toHaveBeenCalledWith('DDWMISSI', 'https://chat.googleapis.com/v1/spaces/AAAAxyz1234/messages?key=k&token=t'));
    expect(await screen.findByText(/Webhook ligado/)).toBeTruthy();
    expect(within(screen.getByRole('button', { name: /Avisos no Google Chat/ })).getByText('Ligado · espaço …1234')).toBeTruthy();
    expect((screen.getByLabelText('Trocar o webhook') as HTMLInputElement).value).toBe(''); // o campo limpa depois de salvar
    expect(document.body.textContent).not.toContain('token=t');
  });

  it('quem não lidera a squad não vê o painel do Chat, só o motivo', async () => {
    chatApiMock.list.mockResolvedValue([]);
    render(<AvisosSection />);
    expect(await screen.findByText(/Google Chat é da liderança da squad/)).toBeTruthy();
    expect(screen.queryByLabelText('URL do webhook do Google Chat')).toBeNull();
  });

  it('URL recusada pelo servidor mostra o motivo e não liga nada', async () => {
    chatApiMock.list.mockResolvedValue([{ squadId: 'DDWMISSI', configured: false, spaceHint: null, lastDigestDay: null, lastError: null, lastErrorAt: null }]);
    chatApiMock.save.mockRejectedValue(new Error('Use a URL copiada do webhook do Google Chat (começa com https://chat.googleapis.com/).'));
    render(<AvisosSection />);

    fireEvent.click(await screen.findByRole('button', { name: /Avisos no Google Chat/ }));
    fireEvent.change(screen.getByLabelText('URL do webhook do Google Chat'), { target: { value: 'https://outro.com/x' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ligar' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Use a URL copiada do webhook');
    expect(within(screen.getByRole('button', { name: /Avisos no Google Chat/ })).getByText('Desligado')).toBeTruthy();
  });

  it('campo vazio não chama o servidor', async () => {
    chatApiMock.list.mockResolvedValue([{ squadId: 'DDWMISSI', configured: false, spaceHint: null, lastDigestDay: null, lastError: null, lastErrorAt: null }]);
    render(<AvisosSection />);

    fireEvent.click(await screen.findByRole('button', { name: /Avisos no Google Chat/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Ligar' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Cole a URL');
    expect(chatApiMock.save).not.toHaveBeenCalled();
  });

  it('com webhook ligado: mostra o último aviso, o erro do último envio e deixa testar e remover (com confirmação)', async () => {
    chatApiMock.list.mockResolvedValue([{ squadId: 'DDWMISSI', configured: true, spaceHint: '1234', lastDigestDay: '2026-12-09', lastError: 'O Google Chat não encontrou o espaço (código 404).', lastErrorAt: '2026-12-10T07:31:00' }]);
    chatApiMock.test.mockResolvedValue({ squadId: 'DDWMISSI', configured: true, spaceHint: '1234', lastDigestDay: '2026-12-09', lastError: null, lastErrorAt: null });
    chatApiMock.remove.mockResolvedValue(undefined);
    render(<AvisosSection />);

    const toggle = await screen.findByRole('button', { name: /Avisos no Google Chat/ });
    expect(within(toggle).getByText('último envio falhou')).toBeTruthy();
    fireEvent.click(toggle);
    expect(screen.getByText(/Último aviso de horas enviado: qua 09\/12/)).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('código 404');

    fireEvent.click(screen.getByRole('button', { name: 'Enviar teste' }));
    await waitFor(() => expect(chatApiMock.test).toHaveBeenCalledWith('DDWMISSI'));
    expect(await screen.findByText('Mensagem de teste enviada ao espaço.')).toBeTruthy();
    expect(screen.queryByText(/código 404/)).toBeNull(); // o erro antigo some quando o teste dá certo

    fireEvent.click(screen.getByRole('button', { name: 'Remover' }));
    expect(chatApiMock.remove).not.toHaveBeenCalled(); // pede confirmação antes
    fireEvent.click(screen.getByRole('button', { name: 'Sim, remover' }));
    await waitFor(() => expect(chatApiMock.remove).toHaveBeenCalledWith('DDWMISSI'));
    expect(await screen.findByText(/Webhook removido/)).toBeTruthy();
    expect(within(screen.getByRole('button', { name: /Avisos no Google Chat/ })).getByText('Desligado')).toBeTruthy();
  });

  it('teste recusado pelo Chat mostra o motivo', async () => {
    chatApiMock.list.mockResolvedValue([{ squadId: 'DDWMISSI', configured: true, spaceHint: '1234', lastDigestDay: null, lastError: null, lastErrorAt: null }]);
    chatApiMock.test.mockRejectedValue(new Error('O Google Chat não aceitou o webhook (código 403). Ele pode ter sido removido ou desativado.'));
    render(<AvisosSection />);

    fireEvent.click(await screen.findByRole('button', { name: /Avisos no Google Chat/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar teste' }));

    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((a) => a.textContent?.includes('código 403'))).toBe(true);
  });

});

describe('Pessoas › Avisos', () => {
  it('o Google Chat não é mais configurado aqui: mostra o estado e o caminho para Configurações › Avisos', async () => {
    chatApiMock.list.mockResolvedValue([{ squadId: 'DDWMISSI', configured: true, spaceHint: '1234', lastDigestDay: null, lastError: null, lastErrorAt: null }]);
    render(<AvisosScreen />);
    const link = await screen.findByRole('link', { name: 'Configurar o Google Chat da squad' });
    expect(link.getAttribute('href')).toBe('/squad/configuracoes/avisos');
    expect(await screen.findByText(/Google Chat: ligado/)).toBeTruthy();
    expect(screen.queryByLabelText('Trocar o webhook')).toBeNull();
    expect(screen.queryByRole('button', { name: /Avisos no Google Chat/ })).toBeNull();
  });

  it('se o painel do Chat não carrega, o resto dos avisos continua e só o painel do Chat some', async () => {
    chatApiMock.list.mockRejectedValue(new Error('fora do ar'));
    render(<AvisosScreen />);

    expect(await screen.findByRole('button', { name: 'Enviar status agora' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Avisos no Google Chat/ })).toBeNull();
  });
  // ---------- avisos do gestor e "Enviar status agora" ----------

  const avisosOf = (squads: Array<{ squadId: string; key: string; hoursDigest?: boolean; riskAlert?: boolean }>, consolidate = false) => ({
    consolidate,
    squads: squads.map((q) => ({ squadId: q.squadId, key: q.key, name: q.squadId, hoursDigest: q.hoursDigest ?? true, riskAlert: q.riskAlert ?? true })),
  });

  it('o painel "Meus avisos" mostra o que está ligado por squad e grava a escolha na hora', async () => {
    avisosApiMock.get.mockResolvedValue(avisosOf([{ squadId: 'DDWMISSI', key: 'DDWMISSI' }]));
    avisosApiMock.save.mockResolvedValue(avisosOf([{ squadId: 'DDWMISSI', key: 'DDWMISSI', hoursDigest: false }]));
    render(<AvisosScreen />);

    const toggle = await screen.findByRole('button', { name: /Meus avisos no sino/ });
    expect(within(toggle).getByText('Tudo ligado')).toBeTruthy();
    fireEvent.click(toggle);
    const sw = screen.getByRole('switch', { name: 'Horas do dia anterior, DDWMISSI' });
    expect(sw.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(sw);

    await waitFor(() => expect(avisosApiMock.save).toHaveBeenCalledWith({ squads: [{ squadId: 'DDWMISSI', hoursDigest: false }] }));
    await waitFor(() => expect(screen.getByRole('switch', { name: 'Horas do dia anterior, DDWMISSI' }).getAttribute('aria-checked')).toBe('false'));
    expect(within(screen.getByRole('button', { name: /Meus avisos no sino/ })).getByText('1 de 2 ligados')).toBeTruthy();
    // quem lidera uma squad só não vê a opção de juntar squads
    expect(screen.queryByRole('switch', { name: /Juntar as squads/ })).toBeNull();
  });

  it('com duas squads aparece "Juntar as squads num aviso só por dia"; se o servidor recusar, volta ao que estava e diz por quê', async () => {
    avisosApiMock.get.mockResolvedValue(avisosOf([{ squadId: 'DDWMISSI', key: 'DDWMISSI' }, { squadId: 'DDWPRIME', key: 'DDWPRIME' }]));
    avisosApiMock.save.mockRejectedValue(new Error('Não foi possível salvar agora.'));
    render(<AvisosScreen />);

    fireEvent.click(await screen.findByRole('button', { name: /Meus avisos no sino/ }));
    const join = screen.getByRole('switch', { name: /Juntar as squads num aviso só por dia/ });
    fireEvent.click(join);

    expect((await screen.findByRole('alert')).textContent).toContain('Não foi possível salvar agora.');
    expect(screen.getByRole('switch', { name: /Juntar as squads/ }).getAttribute('aria-checked')).toBe('false');
  });

  it('sem avisos carregados (ou sem squad liderada) o painel e o botão não aparecem', async () => {
    avisosApiMock.get.mockRejectedValue(new Error('falhou'));
    render(<AvisosScreen />);

    expect(await screen.findByRole('status')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Meus avisos no sino/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Enviar status agora/ })).toBeNull();
  });

  it('"Enviar status agora" pede confirmação, avisa para onde vai, envia e mostra o resultado', async () => {
    avisosApiMock.get.mockResolvedValue(avisosOf([{ squadId: 'DDWMISSI', key: 'DDWMISSI' }]));
    chatApiMock.list.mockResolvedValue([{ squadId: 'DDWMISSI', configured: true, spaceHint: '1234', lastDigestDay: null, lastError: null, lastErrorAt: null }]);
    avisosApiMock.sendNow.mockResolvedValue({ day: '2026-12-09', people: 7, chat: 'SENT', at: '10:42' });
    render(<AvisosScreen />);

    fireEvent.click(await screen.findByRole('button', { name: 'Enviar status agora' }));
    expect(avisosApiMock.sendNow).not.toHaveBeenCalled(); // só depois do "Enviar agora"
    const confirm = screen.getByRole('group', { name: /Confirmar o envio do status de DDWMISSI/ });
    expect(confirm.textContent).toContain('Vai para o seu sino e para o Google Chat da squad');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Enviar agora' }));

    await waitFor(() => expect(avisosApiMock.sendNow).toHaveBeenCalledWith('DDWMISSI'));
    const status = await screen.findByRole('status');
    expect(status.textContent).toContain('enviado às 10:42, com 7 pessoas');
    expect(status.textContent).toContain('Enviado também ao Google Chat da squad.');
  });

  it('"Enviar status agora": sem Chat ligado a confirmação só fala do sino, e o motivo de um erro aparece', async () => {
    avisosApiMock.get.mockResolvedValue(avisosOf([{ squadId: 'DDWMISSI', key: 'DDWMISSI' }]));
    avisosApiMock.sendNow.mockRejectedValue(new Error('O status desta squad acabou de ser enviado. Espere 40 s para enviar de novo.'));
    render(<AvisosScreen />);

    fireEvent.click(await screen.findByRole('button', { name: 'Enviar status agora' }));
    const confirm = screen.getByRole('group', { name: /Confirmar o envio/ });
    expect(confirm.textContent).not.toContain('Google Chat');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Enviar agora' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Espere 40 s');
    expect(screen.getByRole('button', { name: 'Enviar status agora' })).toBeTruthy(); // volta a poder tentar
  });

  it('"Enviar status agora": cancelar não envia nada', async () => {
    avisosApiMock.get.mockResolvedValue(avisosOf([{ squadId: 'DDWMISSI', key: 'DDWMISSI' }]));
    render(<AvisosScreen />);

    fireEvent.click(await screen.findByRole('button', { name: 'Enviar status agora' }));
    fireEvent.click(within(screen.getByRole('group', { name: /Confirmar o envio/ })).getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('group', { name: /Confirmar o envio/ })).toBeNull();
    expect(avisosApiMock.sendNow).not.toHaveBeenCalled();
  });

  it('cada squad liderada ganha o seu botão "Enviar status agora"', async () => {
    avisosApiMock.get.mockResolvedValue(avisosOf([{ squadId: 'DDWMISSI', key: 'DDWMISSI' }, { squadId: 'DDWPRIME', key: 'DDWPRIME' }]));
    render(<AvisosScreen />);

    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Enviar status agora' }).length).toBe(2));
  });

  // ---------- designados: a liderança libera a tela a outras pessoas, só para ver ----------

  const designeesOf = (designees: Array<{ userId: string; name: string }> = [], candidates: Array<{ userId: string; name: string }> = []) => [{
    squadId: 'DDWMISSI',
    key: 'DDWMISSI',
    name: 'DDWMISSI',
    designees: designees.map((d) => ({ ...d, email: `${d.userId}@x.com`, grantedByName: 'Lia Líder', grantedAt: '2026-12-14T09:00:00' })),
    candidates: candidates.map((c) => ({ ...c, email: `${c.userId}@x.com` })),
  }];

  async function openDesignees() {
    fireEvent.click(await screen.findByRole('button', { name: /Quem mais vê esta tela/ }));
  }

  it('a liderança vê "Quem mais vê esta tela" e libera uma pessoa da squad', async () => {
    avisosApiMock.get.mockResolvedValue({ consolidate: false, squads: [{ squadId: 'DDWMISSI', key: 'DDWMISSI', name: 'DDWMISSI', hoursDigest: true, riskAlert: true }] });
    designadosApiMock.list.mockResolvedValue(designeesOf([], [{ userId: 'caio', name: 'Caio Rocha' }]));
    designadosApiMock.add.mockResolvedValue(designeesOf([{ userId: 'caio', name: 'Caio Rocha' }]) [0]);
    render(<AvisosScreen />);

    expect(within(await screen.findByRole('button', { name: /Quem mais vê esta tela/ })).getByText('Só a liderança')).toBeTruthy();
    await openDesignees();
    fireEvent.change(screen.getByLabelText('Liberar para'), { target: { value: 'caio' } });
    fireEvent.click(screen.getByRole('button', { name: 'Liberar' }));

    await waitFor(() => expect(designadosApiMock.add).toHaveBeenCalledWith('DDWMISSI', { userId: 'caio' }));
    expect(await screen.findByText(/caio@x.com · liberado por Lia Líder/)).toBeTruthy();
    expect(within(screen.getByRole('button', { name: /Quem mais vê esta tela/ })).getByText('1 pessoa')).toBeTruthy();
  });

  it('libera alguém de fora da squad pelo e-mail e mostra o motivo se o servidor recusar', async () => {
    designadosApiMock.list.mockResolvedValue(designeesOf());
    designadosApiMock.add.mockRejectedValue(new Error('Não encontrei essa pessoa no portal. Ela precisa já ter entrado uma vez.'));
    render(<AvisosScreen />);

    await openDesignees();
    const liberar = screen.getByRole('button', { name: 'Liberar' }) as HTMLButtonElement;
    expect(liberar.disabled).toBe(true); // nada escolhido
    fireEvent.change(screen.getByLabelText('Liberar para'), { target: { value: '__email__' } });
    fireEvent.change(screen.getByLabelText('E-mail da conta no portal'), { target: { value: ' dir@x.com ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Liberar' }));

    await waitFor(() => expect(designadosApiMock.add).toHaveBeenCalledWith('DDWMISSI', { email: 'dir@x.com' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Ela precisa já ter entrado uma vez');
  });

  it('tirar o acesso pede confirmação antes de chamar o servidor', async () => {
    designadosApiMock.list.mockResolvedValue(designeesOf([{ userId: 'caio', name: 'Caio Rocha' }]));
    designadosApiMock.remove.mockResolvedValue(designeesOf()[0]);
    render(<AvisosScreen />);

    await openDesignees();
    fireEvent.click(screen.getByRole('button', { name: 'Tirar o acesso de Caio Rocha' }));
    expect(designadosApiMock.remove).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('group', { name: /Confirmar a retirada do acesso de Caio Rocha/ })).getByRole('button', { name: 'Sim, tirar' }));

    await waitFor(() => expect(designadosApiMock.remove).toHaveBeenCalledWith('DDWMISSI', 'caio'));
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Pessoas liberadas' })).toBeNull());
  });

});
