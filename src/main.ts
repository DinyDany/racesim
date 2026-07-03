import './style.css';
import { Game } from './game/Game';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas');
const hudRoot = document.querySelector<HTMLElement>('#hud');

if (!canvas || !hudRoot) {
  throw new Error('The DOM elements required to start the game were not found.');
}

const game = new Game(canvas, hudRoot);
game.start();
