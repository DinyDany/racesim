import { DraggablePanel } from './DraggablePanel';
import type { HudPanelState } from './HudLayoutStorage';

export class HudPanel {
  private readonly draggable: DraggablePanel;
  private readonly collapseButton: HTMLButtonElement;
  private readonly element: HTMLElement;

  constructor(
    readonly id: string,
    element: HTMLElement,
    title: string,
    savedState: HudPanelState | undefined,
    onChange: () => void,
    defaultCollapsed = false,
  ) {
    this.element = element;
    const body = document.createElement('div');
    body.className = 'panel__body';
    while (element.firstChild) body.append(element.firstChild);

    const header = document.createElement('div');
    header.className = 'panel__drag-header';
    header.innerHTML = `<strong>${title}</strong>`;
    const collapseButton = document.createElement('button');
    collapseButton.type = 'button';
    collapseButton.className = 'panel__collapse';
    collapseButton.title = 'Collapse / expand panel';
    collapseButton.textContent = '–';
    header.append(collapseButton);
    this.collapseButton = collapseButton;
    element.prepend(header);
    element.append(body);
    element.dataset.panelId = id;

    this.draggable = new DraggablePanel(element, header, savedState, onChange);
    if (!savedState && defaultCollapsed) {
      this.draggable.defaultState.collapsed = true;
      this.draggable.reset();
    }
    collapseButton.addEventListener('click', () => {
      this.draggable.toggleCollapsed();
      collapseButton.textContent = element.classList.contains('panel--collapsed') ? '+' : '–';
    });
    collapseButton.textContent = element.classList.contains('panel--collapsed') ? '+' : '–';
  }

  getState(): HudPanelState {
    return this.draggable.getState();
  }

  reset(): void {
    this.draggable.reset();
    this.collapseButton.textContent = this.element.classList.contains('panel--collapsed') ? '+' : '–';
  }

  setState(state: HudPanelState): void {
    this.draggable.setState(state);
    this.collapseButton.textContent = this.element.classList.contains('panel--collapsed') ? '+' : '–';
  }

  setVisible(visible:boolean):void { this.element.style.display=visible?'':'none'; }
}
