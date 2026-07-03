import type { HudPanelState } from './HudLayoutStorage';

export class DraggablePanel {
  readonly defaultState: HudPanelState;
  private state: HudPanelState;
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private dragging = false;

  constructor(
    private readonly element: HTMLElement,
    private readonly header: HTMLElement,
    initialState: HudPanelState | undefined,
    private readonly onChange: () => void,
  ) {
    const rectangle = element.getBoundingClientRect();
    this.defaultState = { x: rectangle.left, y: rectangle.top, collapsed: false };
    this.state = { ...sanitizeState(initialState, this.defaultState) };

    this.header.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('resize', this.handleResize);
    this.applyState();
  }

  getState(): HudPanelState {
    return { ...this.state };
  }

  toggleCollapsed(): void {
    this.state.collapsed = !this.state.collapsed;
    this.applyState();
    this.onChange();
  }

  reset(): void {
    this.state = { ...this.defaultState };
    this.applyState();
  }

  setState(state: HudPanelState): void {
    this.state = { ...sanitizeState(state, this.defaultState) };
    this.applyState();
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if ((event.target as HTMLElement).closest('button, select, input')) return;
    event.preventDefault();
    const rectangle = this.element.getBoundingClientRect();
    this.dragOffsetX = event.clientX - rectangle.left;
    this.dragOffsetY = event.clientY - rectangle.top;
    this.dragging = true;
    this.element.classList.add('panel--dragging');
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (!this.dragging) return;
    this.state.x = event.clientX - this.dragOffsetX;
    this.state.y = event.clientY - this.dragOffsetY;
    this.clampToViewport();
    this.applyPosition();
  };

  private readonly handlePointerUp = (): void => {
    if (!this.dragging) return;
    this.dragging = false;
    this.element.classList.remove('panel--dragging');
    this.onChange();
  };

  private readonly handleResize = (): void => {
    this.clampToViewport();
    this.applyPosition();
  };

  private applyState(): void {
    this.element.classList.toggle('panel--collapsed', this.state.collapsed);
    this.clampToViewport();
    this.applyPosition();
  }

  private applyPosition(): void {
    this.element.style.position = 'absolute';
    this.element.style.left = `${this.state.x}px`;
    this.element.style.top = `${this.state.y}px`;
    this.element.style.right = 'auto';
    this.element.style.bottom = 'auto';
    this.element.style.transform = 'none';
  }

  private clampToViewport(): void {
    const width = Math.min(this.element.offsetWidth, window.innerWidth);
    const headerHeight = Math.max(34, this.header.offsetHeight);
    this.state.x = Math.max(0, Math.min(window.innerWidth - width, this.state.x));
    this.state.y = Math.max(0, Math.min(window.innerHeight - headerHeight, this.state.y));
  }
}

function sanitizeState(
  state: HudPanelState | undefined,
  fallback: HudPanelState,
): HudPanelState {
  if (
    !state ||
    !Number.isFinite(state.x) ||
    !Number.isFinite(state.y) ||
    typeof state.collapsed !== 'boolean'
  ) {
    return fallback;
  }
  return state;
}
