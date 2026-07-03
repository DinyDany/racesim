import type {
  DQNTransition,
  SerializedDQNReplayBuffer,
} from './DQNTypes';

export class DQNReplayBuffer {
  private readonly transitions: Array<DQNTransition | undefined>;
  private nextIndex = 0;
  private length = 0;

  constructor(readonly capacity: number) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new Error('Replay-buffer capacity must be a positive integer.');
    }
    this.transitions = new Array(capacity);
  }

  get size(): number {
    return this.length;
  }

  add(transition: DQNTransition): void {
    this.transitions[this.nextIndex] = cloneTransition(transition);
    this.nextIndex = (this.nextIndex + 1) % this.capacity;
    this.length = Math.min(this.length + 1, this.capacity);
  }

  sample(batchSize: number): DQNTransition[] {
    const size = Math.min(batchSize, this.length);
    const batch: DQNTransition[] = [];
    for (let index = 0; index < size; index += 1) {
      const transition = this.transitions[Math.floor(Math.random() * this.length)];
      if (transition) batch.push(transition);
    }
    return batch;
  }

  clear(): void {
    this.transitions.fill(undefined);
    this.nextIndex = 0;
    this.length = 0;
  }

  serialize(): SerializedDQNReplayBuffer {
    const transitions: DQNTransition[] = [];
    for (let index = 0; index < this.length; index += 1) {
      const transition = this.transitions[index];
      if (transition) transitions.push(cloneTransition(transition));
    }
    return { capacity: this.capacity, transitions };
  }

  deserialize(data: SerializedDQNReplayBuffer): void {
    if (!data || !Array.isArray(data.transitions)) {
      throw new Error('Invalid DQN replay-buffer save.');
    }
    this.clear();
    for (const transition of data.transitions.slice(-this.capacity)) {
      validateTransition(transition);
      this.add(transition);
    }
  }
}

function cloneTransition(transition: DQNTransition): DQNTransition {
  return {
    state: [...transition.state],
    action: transition.action,
    reward: transition.reward,
    nextState: [...transition.nextState],
    done: transition.done,
  };
}

function validateTransition(transition: DQNTransition): void {
  if (
    !transition ||
    !Array.isArray(transition.state) ||
    transition.state.length !== 8 ||
    !Array.isArray(transition.nextState) ||
    transition.nextState.length !== 8 ||
    !Number.isInteger(transition.action) ||
    transition.action < 0 ||
    transition.action > 8 ||
    !Number.isFinite(transition.reward) ||
    typeof transition.done !== 'boolean'
  ) {
    throw new Error('Invalid transition in the DQN replay buffer.');
  }
}
