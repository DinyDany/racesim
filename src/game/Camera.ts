import { clamp, lerp } from '../math/geometry';
import { Vector2 } from '../math/Vector2';

export type CameraFollowMode =
  | 'followPlayer'
  | 'freeCamera'
  | 'followBestQLearning'
  | 'followBestNeural'
  | 'followBestDQN'
  | 'followBestDecisionTree'
  | 'followBestGenetic'
  | 'followBestNEAT';

export type CameraState = {
  zoom: number;
  followMode: CameraFollowMode;
  followTarget: string;
};

export class Camera {
  readonly position = new Vector2();
  readonly minZoom = 0.25;
  readonly maxZoom = 3;
  readonly defaultZoom = 1;
  zoom = this.defaultZoom;
  followMode: CameraFollowMode = 'followPlayer';
  target: Vector2 | null = null;

  private lastFollowMode: Exclude<CameraFollowMode, 'freeCamera'> = 'followPlayer';

  update(deltaTime: number, target?: Vector2 | null): void {
    this.target = target ?? null;
    if (this.followMode === 'freeCamera' || !this.target) return;
    const followAmount = 1 - Math.exp(-4.5 * deltaTime);
    this.position.x = lerp(this.position.x, this.target.x, followAmount);
    this.position.y = lerp(this.position.y, this.target.y, followAmount);
  }

  pan(deltaX: number, deltaY: number): void {
    this.setFollowMode('freeCamera');
    this.position.x += deltaX;
    this.position.y += deltaY;
  }

  panScreen(deltaX: number, deltaY: number): void {
    this.pan(-deltaX / this.zoom, -deltaY / this.zoom);
  }

  setZoom(
    zoom: number,
    anchorScreen?: Vector2,
    viewportWidth = window.innerWidth,
    viewportHeight = window.innerHeight,
  ): void {
    const anchorBefore = anchorScreen
      ? this.screenToWorld(anchorScreen, viewportWidth, viewportHeight)
      : null;
    this.zoom = clamp(zoom, this.minZoom, this.maxZoom);

    if (anchorBefore && anchorScreen) {
      const anchorAfter = this.screenToWorld(anchorScreen, viewportWidth, viewportHeight);
      this.position.add(Vector2.subtract(anchorBefore, anchorAfter));
    }
  }

  resetZoom(): void {
    this.zoom = this.defaultZoom;
  }

  reset(target: Vector2): void {
    this.target = target;
    this.position.copy(target);
    this.zoom = this.defaultZoom;
    this.setFollowMode('followPlayer');
  }

  fitBounds(minimum: Vector2, maximum: Vector2, viewportWidth: number, viewportHeight: number, padding = 100): void {
    this.position.x = (minimum.x + maximum.x) / 2;
    this.position.y = (minimum.y + maximum.y) / 2;
    const width = Math.max(1, maximum.x - minimum.x), height = Math.max(1, maximum.y - minimum.y);
    this.zoom = clamp(Math.min((viewportWidth-padding*2)/width,(viewportHeight-padding*2)/height),this.minZoom,this.maxZoom);
    this.setFollowMode('freeCamera');
  }

  setFollowMode(mode: CameraFollowMode): void {
    this.followMode = mode;
    if (mode !== 'freeCamera') this.lastFollowMode = mode;
  }

  toggleFollow(): void {
    this.setFollowMode(
      this.followMode === 'freeCamera' ? this.lastFollowMode : 'freeCamera',
    );
  }

  screenToWorld(
    screen: Vector2,
    viewportWidth = window.innerWidth,
    viewportHeight = window.innerHeight,
  ): Vector2 {
    return new Vector2(
      (screen.x - viewportWidth / 2) / this.zoom + this.position.x,
      (screen.y - viewportHeight / 2) / this.zoom + this.position.y,
    );
  }

  worldToScreen(
    world: Vector2,
    viewportWidth = window.innerWidth,
    viewportHeight = window.innerHeight,
  ): Vector2 {
    return new Vector2(
      (world.x - this.position.x) * this.zoom + viewportWidth / 2,
      (world.y - this.position.y) * this.zoom + viewportHeight / 2,
    );
  }

  apply(context: CanvasRenderingContext2D, viewportWidth: number, viewportHeight: number): void {
    context.translate(viewportWidth / 2, viewportHeight / 2);
    context.scale(this.zoom, this.zoom);
    context.translate(-this.position.x, -this.position.y);
  }

  getState(): CameraState {
    return {
      zoom: this.zoom,
      followMode: this.followMode,
      followTarget: cameraModeLabel(this.followMode),
    };
  }
}

function cameraModeLabel(mode: CameraFollowMode): string {
  switch (mode) {
    case 'followPlayer':
      return 'Player';
    case 'followBestQLearning':
      return 'Best Q-learning';
    case 'followBestNeural':
      return 'Best neural network';
    case 'followBestDQN':
      return 'Best DQN';
    case 'followBestDecisionTree':
      return 'Best decision tree';
    case 'followBestGenetic':
      return 'Best genetic algorithm';
    case 'followBestNEAT':
      return 'Best NEAT';
    case 'freeCamera':
      return 'Free camera';
  }
}
