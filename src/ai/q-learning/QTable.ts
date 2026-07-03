/** JSON-compatible table representation for the Q-learning family. */
export type SerializedQTable = {
  entries: [string, number[]][];
};

export class QTable {
  private readonly values = new Map<string, Float64Array>();

  constructor(private readonly actionCount: number) {}

  get stateCount(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  serialize(): SerializedQTable {
    return {
      entries: Array.from(this.values, ([state, values]) => [state, Array.from(values)]),
    };
  }

  deserialize(data: SerializedQTable): void {
    if (!data || !Array.isArray(data.entries)) {
      throw new Error('Invalid Q-table save format.');
    }

    const restored = new Map<string, Float64Array>();
    for (const entry of data.entries) {
      if (
        !Array.isArray(entry) ||
        typeof entry[0] !== 'string' ||
        !Array.isArray(entry[1]) ||
        entry[1].length !== this.actionCount ||
        entry[1].some((value) => !Number.isFinite(value))
      ) {
        throw new Error('A Q-table entry is invalid.');
      }
      restored.set(entry[0], Float64Array.from(entry[1]));
    }

    this.values.clear();
    for (const [state, values] of restored) this.values.set(state, values);
  }

  chooseAction(stateKey: string, epsilon: number): number {
    if (Math.random() < epsilon) return Math.floor(Math.random() * this.actionCount);

    const actionValues = this.getOrCreate(stateKey);
    let bestValue = Number.NEGATIVE_INFINITY;
    const bestActions: number[] = [];

    for (let action = 0; action < actionValues.length; action += 1) {
      const value = actionValues[action];
      if (value > bestValue) {
        bestValue = value;
        bestActions.length = 0;
        bestActions.push(action);
      } else if (value === bestValue) {
        bestActions.push(action);
      }
    }

    return bestActions[Math.floor(Math.random() * bestActions.length)];
  }

  update(
    stateKey: string,
    action: number,
    reward: number,
    nextStateKey: string,
    terminal: boolean,
    learningRate: number,
    discountFactor: number,
  ): void {
    const stateValues = this.getOrCreate(stateKey);
    const currentValue = stateValues[action];
    const futureValue = terminal ? 0 : this.maximumValue(nextStateKey);
    const target = reward + discountFactor * futureValue;
    stateValues[action] = currentValue + learningRate * (target - currentValue);
  }

  private maximumValue(stateKey: string): number {
    const values = this.getOrCreate(stateKey);
    let maximum = values[0];
    for (let index = 1; index < values.length; index += 1) {
      maximum = Math.max(maximum, values[index]);
    }
    return maximum;
  }

  private getOrCreate(stateKey: string): Float64Array {
    let stateValues = this.values.get(stateKey);
    if (!stateValues) {
      stateValues = new Float64Array(this.actionCount);
      this.values.set(stateKey, stateValues);
    }
    return stateValues;
  }
}
