import type {
  DecisionTreeConfig,
  DecisionTreeNode,
  SerializedDecisionTreeBrain,
} from './DecisionTreeTypes';

export const DECISION_TREE_FEATURE_NAMES = [
  'left sensor',
  'left-front sensor',
  'front sensor',
  'right-front sensor',
  'right sensor',
  'speed',
  'track angle',
  'progress direction',
] as const;

const ACTION_NAMES = [
  'coast',
  'throttle',
  'brake',
  'left',
  'right',
  'throttle + left',
  'throttle + right',
  'brake + left',
  'brake + right',
] as const;

export class DecisionTreeBrain {
  constructor(private root: DecisionTreeNode) {}

  evaluate(inputVector: number[]): number {
    let node = this.root;
    while (node.type === 'decision') {
      node = inputVector[node.featureIndex] < node.threshold ? node.left : node.right;
    }
    return node.action;
  }

  clone(): DecisionTreeBrain {
    return DecisionTreeBrain.deserialize(this.serialize());
  }

  mutate(config: DecisionTreeConfig): this {
    this.root = mutateNode(cloneNode(this.root), config, 0);
    this.root = pruneToDepth(this.root, config.maxDepth, 0, config.actionCount);
    return this;
  }

  crossover(other: DecisionTreeBrain, config: DecisionTreeConfig): DecisionTreeBrain {
    let childRoot = cloneNode(this.root);
    const childPaths = collectPaths(childRoot);
    const donorPaths = collectPaths(other.root);
    const childPath = childPaths[Math.floor(Math.random() * childPaths.length)];
    const donorPath = donorPaths[Math.floor(Math.random() * donorPaths.length)];
    const donorNode = cloneNode(getNodeAtPath(other.root, donorPath));
    childRoot = replaceAtPath(childRoot, childPath, donorNode);
    childRoot = pruneToDepth(childRoot, config.maxDepth, 0, config.actionCount);
    return new DecisionTreeBrain(childRoot);
  }

  getDepth(): number {
    return treeDepth(this.root);
  }

  getNodeCount(): number {
    return nodeCount(this.root);
  }

  toText(): string {
    return nodeToText(this.root, 0);
  }

  serialize(): SerializedDecisionTreeBrain {
    return { root: cloneNode(this.root) };
  }

  static random(config: DecisionTreeConfig): DecisionTreeBrain {
    return new DecisionTreeBrain(createRandomNode(config, 0));
  }

  static deserialize(data: SerializedDecisionTreeBrain): DecisionTreeBrain {
    if (!data || !data.root) throw new Error('Invalid decision-tree save.');
    validateNode(data.root, 0);
    return new DecisionTreeBrain(cloneNode(data.root));
  }
}

function createRandomNode(config: DecisionTreeConfig, depth: number): DecisionTreeNode {
  const mustBranch = depth < config.minDepth;
  const mustLeaf = depth >= config.maxDepth;
  if (mustLeaf || (!mustBranch && Math.random() < config.leafProbability)) {
    return randomLeaf(config.actionCount);
  }
  const featureIndex = Math.floor(Math.random() * config.featureCount);
  return {
    type: 'decision',
    featureIndex,
    threshold: randomThreshold(featureIndex),
    left: createRandomNode(config, depth + 1),
    right: createRandomNode(config, depth + 1),
  };
}

function mutateNode(
  node: DecisionTreeNode,
  config: DecisionTreeConfig,
  depth: number,
): DecisionTreeNode {
  if (Math.random() < config.subtreeMutationRate) return createRandomNode(config, depth);

  if (node.type === 'leaf') {
    if (Math.random() < config.mutationRate) node.action = randomAction(config.actionCount);
    if (depth < config.maxDepth && Math.random() < config.mutationRate * 0.15) {
      return createRandomNode(config, depth);
    }
    return node;
  }

  if (Math.random() < config.mutationRate) {
    node.threshold = clampThreshold(
      node.threshold + randomGaussian() * config.thresholdMutationStrength,
      node.featureIndex,
    );
  }
  if (Math.random() < config.mutationRate * config.mutationStrength) {
    node.featureIndex = Math.floor(Math.random() * config.featureCount);
    node.threshold = randomThreshold(node.featureIndex);
  }
  node.left = mutateNode(node.left, config, depth + 1);
  node.right = mutateNode(node.right, config, depth + 1);
  if (depth >= config.minDepth && Math.random() < config.mutationRate * 0.04) {
    return randomLeaf(config.actionCount);
  }
  return node;
}

function pruneToDepth(
  node: DecisionTreeNode,
  maxDepth: number,
  depth: number,
  actionCount: number,
): DecisionTreeNode {
  if (node.type === 'leaf') return node;
  if (depth >= maxDepth) return randomLeaf(actionCount);
  node.left = pruneToDepth(node.left, maxDepth, depth + 1, actionCount);
  node.right = pruneToDepth(node.right, maxDepth, depth + 1, actionCount);
  return node;
}

function collectPaths(node: DecisionTreeNode, path: number[] = [], result: number[][] = []): number[][] {
  result.push(path);
  if (node.type === 'decision') {
    collectPaths(node.left, [...path, 0], result);
    collectPaths(node.right, [...path, 1], result);
  }
  return result;
}

function getNodeAtPath(root: DecisionTreeNode, path: number[]): DecisionTreeNode {
  let node = root;
  for (const direction of path) {
    if (node.type === 'leaf') break;
    node = direction === 0 ? node.left : node.right;
  }
  return node;
}

function replaceAtPath(
  root: DecisionTreeNode,
  path: number[],
  replacement: DecisionTreeNode,
): DecisionTreeNode {
  if (path.length === 0) return replacement;
  if (root.type === 'leaf') return root;
  const [direction, ...remaining] = path;
  if (direction === 0) root.left = replaceAtPath(root.left, remaining, replacement);
  else root.right = replaceAtPath(root.right, remaining, replacement);
  return root;
}

function treeDepth(node: DecisionTreeNode): number {
  return node.type === 'leaf' ? 0 : 1 + Math.max(treeDepth(node.left), treeDepth(node.right));
}

function nodeCount(node: DecisionTreeNode): number {
  return node.type === 'leaf' ? 1 : 1 + nodeCount(node.left) + nodeCount(node.right);
}

function nodeToText(node: DecisionTreeNode, depth: number): string {
  const indent = '  '.repeat(depth);
  if (node.type === 'leaf') return `${indent}action = ${ACTION_NAMES[node.action]}`;
  const feature = DECISION_TREE_FEATURE_NAMES[node.featureIndex];
  return [
    `${indent}if ${feature} < ${node.threshold.toFixed(2)}:`,
    nodeToText(node.left, depth + 1),
    `${indent}else:`,
    nodeToText(node.right, depth + 1),
  ].join('\n');
}

function validateNode(node: DecisionTreeNode, depth: number): void {
  if (depth > 20 || !node || (node.type !== 'leaf' && node.type !== 'decision')) {
    throw new Error('Corrupted or excessively deep decision tree.');
  }
  if (node.type === 'leaf') {
    if (!Number.isInteger(node.action) || node.action < 0 || node.action > 8) {
      throw new Error('Invalid decision-tree action.');
    }
    return;
  }
  if (
    !Number.isInteger(node.featureIndex) ||
    node.featureIndex < 0 ||
    node.featureIndex > 7 ||
    !Number.isFinite(node.threshold)
  ) {
    throw new Error('Invalid decision-tree condition.');
  }
  validateNode(node.left, depth + 1);
  validateNode(node.right, depth + 1);
}

function cloneNode(node: DecisionTreeNode): DecisionTreeNode {
  return node.type === 'leaf'
    ? { type: 'leaf', action: node.action }
    : {
        type: 'decision',
        featureIndex: node.featureIndex,
        threshold: node.threshold,
        left: cloneNode(node.left),
        right: cloneNode(node.right),
      };
}

function randomLeaf(actionCount: number): DecisionTreeNode {
  return { type: 'leaf', action: randomAction(actionCount) };
}

function randomAction(actionCount: number): number {
  return Math.floor(Math.random() * actionCount);
}

function randomThreshold(featureIndex: number): number {
  return featureIndex < 5 ? Math.random() : Math.random() * 2 - 1;
}

function clampThreshold(value: number, featureIndex: number): number {
  return featureIndex < 5
    ? Math.max(0, Math.min(1, value))
    : Math.max(-1, Math.min(1, value));
}

function randomGaussian(): number {
  const first = Math.max(Number.EPSILON, Math.random());
  return Math.sqrt(-2 * Math.log(first)) * Math.cos(2 * Math.PI * Math.random());
}
