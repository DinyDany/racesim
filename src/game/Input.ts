export type DriverInput = {
  throttle: boolean;
  brake: boolean;
  steerLeft: boolean;
  steerRight: boolean;
};

export interface DriverController {
  getInput(): DriverInput;
}

export class KeyboardInput {
  private readonly pressed = new Set<string>();
  private readonly justPressed = new Set<string>();

  constructor() {
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp, { passive: false });
    window.addEventListener('blur', this.clear);
  }

  isDown(...codes: string[]): boolean {
    return codes.some((code) => this.pressed.has(code));
  }

  consumePress(code: string): boolean {
    const wasPressed = this.justPressed.has(code);
    this.justPressed.delete(code);
    return wasPressed;
  }

  destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clear);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (KeyboardInput.isGameKey(event.code)) event.preventDefault();
    if (!event.repeat && !this.pressed.has(event.code)) this.justPressed.add(event.code);
    this.pressed.add(event.code);
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if (KeyboardInput.isGameKey(event.code)) event.preventDefault();
    this.pressed.delete(event.code);
  };

  private readonly clear = (): void => {
    this.pressed.clear();
    this.justPressed.clear();
  };

  private static isGameKey(code: string): boolean {
    return [
      'KeyW',
      'KeyA',
      'KeyS',
      'KeyD',
      'ArrowUp',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'Space',
      'KeyR',
      'KeyI',
      'KeyJ',
      'KeyK',
      'KeyL',
      'KeyF',
      'KeyC',
      'NumpadAdd',
      'NumpadSubtract',
      'Equal',
      'Minus',
    ].includes(code);
  }
}

export class HumanDriverController implements DriverController {
  constructor(private readonly keyboard: KeyboardInput) {}

  getInput(): DriverInput {
    return {
      throttle: this.keyboard.isDown('KeyW', 'ArrowUp'),
      brake: this.keyboard.isDown('KeyS', 'ArrowDown'),
      steerLeft: this.keyboard.isDown('KeyA', 'ArrowLeft'),
      steerRight: this.keyboard.isDown('KeyD', 'ArrowRight'),
    };
  }
}
