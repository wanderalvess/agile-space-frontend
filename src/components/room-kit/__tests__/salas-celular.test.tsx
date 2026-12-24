import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isRoomPath } from '@/components/common/AppToaster';
import { RevoteControl } from '@/components/poker/RevoteMenu';
import { TaskActionsBar } from '@/components/poker/TaskActionsBar';
import { TaskCardHeader } from '@/components/showcase/TaskCardHeader';
import { ShowcaseTour } from '@/components/showcase/ShowcaseTour';
import type { ShowcaseTask } from '@/components/showcase/types';

afterEach(cleanup);

describe('salas no celular', () => {
  it('os avisos só descem do topo dentro de uma sala, não na lista', () => {
    expect(isRoomPath('/room/abc')).toBe(true);
    expect(isRoomPath('/retro/abc')).toBe(true);
    expect(isRoomPath('/showcase/abc')).toBe(true);
    expect(isRoomPath('/room')).toBe(false);
    expect(isRoomPath('/squad/metricas')).toBe(false);
    expect(isRoomPath(null)).toBe(false);
  });

  it('botões encurtados no celular mantêm o nome para leitor de tela', () => {
    render(
      <>
        <TaskActionsBar canTakeOffTable canPark onTakeOffTable={vi.fn()} canCancel onCancel={vi.fn()} canFinish onFinish={vi.fn()} />
        <RevoteControl mode="enabled" presentCategories={[]} onRevoteAll={vi.fn()} onSelectiveRevote={vi.fn()} />
      </>
    );
    expect(screen.getByRole('button', { name: 'Pular' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Revotar' })).toBeTruthy();
  });

  it('o título do card da Review quebra linha em vez de ser cortado', () => {
    const title = '[PEDIDO] Lote não inclui o código da filial na integração com o ERP';
    const task = { id: 't1', key: 'VD-1', title, type: 'Defeito', decision: 'open', preparationStatus: 'todo', url: '' } as ShowcaseTask;
    render(<TaskCardHeader task={task} index={0} isManual={false} isMetricsCard={false} canCollapse={false} collapsed={false} onToggleCollapse={vi.fn()} onUpdate={vi.fn()} onRemove={vi.fn()} />);
    const field = screen.getByRole('textbox', { name: 'Título da entrega' });
    expect(field.tagName).toBe('TEXTAREA');
    expect((field as HTMLTextAreaElement).value).toBe(title);
  });

  it('o balão do tour cabe na largura do celular', () => {
    const before = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', { value: 320, configurable: true });
    render(<ShowcaseTour open onClose={vi.fn()} />);
    const style = screen.getByRole('dialog', { name: 'Tour da Review' }).style;
    expect(parseFloat(style.left)).toBeGreaterThanOrEqual(0);
    expect(parseFloat(style.left) + parseFloat(style.width)).toBeLessThanOrEqual(320);
    Object.defineProperty(window, 'innerWidth', { value: before, configurable: true });
  });
});
