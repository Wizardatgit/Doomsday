import type { GraphEdge, GraphNode, UnifiedGraph } from './graph.ts';

export const CORE_HUB_KEYS = [
  'title:avengers-doomsday',
  'character:doctor-doom',
  'reality:earth-616',
  'reality:earth-828',
  'reality:earth-10005',
  'reality:tva',
] as const;

export const GRAPH_BOUNDS = {
  minX: -900,
  maxX: 2300,
  minY: -520,
  maxY: 1400,
  sepX: 186,
  sepY: 84,
} as const;

export interface TreePosition {
  node: GraphNode;
  x: number;
  y: number;
}

/** Strips trailing parenthetical annotations and truncates for compact CRT pills. */
export function shortenGraphLabel(label: string, maxLen = 19): string {
  const stripped = label.replace(/(\s*\([^)]*\))+$/g, '').trim() || label;
  if (stripped.length <= maxLen) return stripped;
  return `${stripped.slice(0, maxLen - 1)}…`;
}

/** Returns ranked direct neighbor keys from `graph` not yet in `excludeKeys`. */
export function pickNextNeighbors(
  graph: UnifiedGraph,
  parentKey: string,
  excludeKeys: Set<string>,
  limit = 6,
): { nextKeys: string[]; totalRemaining: number } {
  const adj = graph.adjacency.get(parentKey) ?? [];
  const candidates: string[] = [];
  const seen = new Set<string>();

  for (const item of adj) {
    if (item.neighborKey === parentKey) continue;
    if (excludeKeys.has(item.neighborKey) || seen.has(item.neighborKey)) continue;
    seen.add(item.neighborKey);
    candidates.push(item.neighborKey);
  }

  return {
    nextKeys: candidates.slice(0, limit),
    totalRemaining: candidates.length,
  };
}

/** Computes visible keys and parent->child tree ordering from roots and expanded branches. */
export function collectVisibleTree(
  roots: readonly string[],
  expandedChildren: ReadonlyMap<string, readonly string[]>,
  graph: UnifiedGraph,
): {
  visibleKeys: Set<string>;
  orderedParentPairs: { parentKey: string; childKey: string }[];
} {
  const visibleKeys = new Set<string>();
  const orderedParentPairs: { parentKey: string; childKey: string }[] = [];
  const queue: string[] = [];

  for (const r of roots) {
    if (graph.nodes.has(r) && !visibleKeys.has(r)) {
      visibleKeys.add(r);
      queue.push(r);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const parent = queue[head++]!;
    const children = expandedChildren.get(parent);
    if (!children) continue;
    for (const child of children) {
      if (!graph.nodes.has(child) || visibleKeys.has(child)) continue;
      visibleKeys.add(child);
      orderedParentPairs.push({ parentKey: parent, childKey: child });
      queue.push(child);
    }
  }

  return { visibleKeys, orderedParentPairs };
}

/** Removes a parent branch and recursively prunes any orphaned descendants not anchored elsewhere. */
export function collapseBranchMap(
  roots: readonly string[],
  expandedChildren: ReadonlyMap<string, readonly string[]>,
  parentKey: string,
  graph: UnifiedGraph,
): Map<string, string[]> {
  const next = new Map<string, string[]>();
  for (const [k, v] of expandedChildren.entries()) {
    if (k !== parentKey) next.set(k, [...v]);
  }
  // Drop expansion entries for nodes that are no longer reachable from roots
  const { visibleKeys } = collectVisibleTree(roots, next, graph);
  for (const k of Array.from(next.keys())) {
    if (!visibleKeys.has(k)) next.delete(k);
  }
  return next;
}

/** Deterministic outward tree placement plus 20-iteration box separation within canvas bounds. */
export function computeExploreTreeLayout(
  roots: readonly string[],
  expandedChildren: ReadonlyMap<string, readonly string[]>,
  graph: UnifiedGraph,
): TreePosition[] {
  const cx = 700;
  const cy = 435;
  const { visibleKeys } = collectVisibleTree(roots, expandedChildren, graph);
  const posByKey = new Map<string, { x: number; y: number; isRoot: boolean }>();

  const validRoots = roots.filter((r) => visibleKeys.has(r));
  validRoots.forEach((rootKey, i) => {
    if (validRoots.length === 1) {
      posByKey.set(rootKey, { x: cx, y: cy, isRoot: true });
      return;
    }
    const angle = (i / validRoots.length) * Math.PI * 2 - Math.PI / 2;
    const rx = validRoots.length <= 4 ? 230 : 275;
    const ry = validRoots.length <= 4 ? 155 : 185;
    posByKey.set(rootKey, {
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
      isRoot: true,
    });
  });

  // BFS fan-out placement from each root outward away from canvas center
  const bfsQueue = [...validRoots];
  let idx = 0;
  while (idx < bfsQueue.length) {
    const parentKey = bfsQueue[idx++]!;
    const parentPos = posByKey.get(parentKey);
    if (!parentPos) continue;
    const rawChildren = (expandedChildren.get(parentKey) ?? []).filter(
      (c) => visibleKeys.has(c) && !posByKey.has(c),
    );
    if (rawChildren.length === 0) continue;

    const dxCenter = parentPos.x - cx;
    const dyCenter = parentPos.y - cy;
    const distFromCenter = Math.hypot(dxCenter, dyCenter);
    const outAngle = distFromCenter < 55 ? -Math.PI / 2 : Math.atan2(dyCenter, dxCenter);
    const fullCircle = distFromCenter < 55;

    rawChildren.forEach((childKey, cIdx) => {
      const ring = Math.floor(cIdx / 6);
      const inRingIdx = cIdx % 6;
      const inRingCount = Math.min(6, rawChildren.length - ring * 6);
      const radius = (fullCircle ? 235 : 225) + ring * 135;

      let angle: number;
      if (fullCircle) {
        angle = outAngle + (inRingIdx / Math.max(1, inRingCount)) * Math.PI * 2 + ring * 0.35;
      } else {
        const arc = inRingCount <= 2 ? Math.PI * 0.5 : Math.PI * 0.92;
        const frac = inRingCount === 1 ? 0 : inRingIdx / (inRingCount - 1) - 0.5;
        angle = outAngle + frac * arc + ring * 0.14;
      }

      posByKey.set(childKey, {
        x: parentPos.x + Math.cos(angle) * radius * 1.2,
        y: parentPos.y + Math.sin(angle) * radius * 0.95,
        isRoot: false,
      });
      bfsQueue.push(childKey);
    });
  }

  const clampNode = (p: { x: number; y: number }) => {
    p.x = Math.min(GRAPH_BOUNDS.maxX, Math.max(GRAPH_BOUNDS.minX, p.x));
    p.y = Math.min(GRAPH_BOUNDS.maxY, Math.max(GRAPH_BOUNDS.minY, p.y));
  };

  const ordered = Array.from(posByKey.entries()).map(([key, pos]) => {
    clampNode(pos);
    return { key, pos };
  });

  // 45-iteration deterministic minimum-box separation pass (186px X, 84px Y)
  for (let iter = 0; iter < 45; iter++) {
    for (let i = 0; i < ordered.length; i++) {
      for (let j = i + 1; j < ordered.length; j++) {
        const a = ordered[i]!.pos;
        const b = ordered[j]!.pos;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const overlapX = GRAPH_BOUNDS.sepX - Math.abs(dx);
        const overlapY = GRAPH_BOUNDS.sepY - Math.abs(dy);

        if (overlapX > 0 && overlapY > 0) {
          if (overlapX / GRAPH_BOUNDS.sepX < overlapY / GRAPH_BOUNDS.sepY) {
            const dir = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx);
            const push = overlapX * 0.52;
            a.x -= dir * push;
            b.x += dir * push;
          } else {
            const dir = dy === 0 ? (j % 2 === 0 ? 1 : -1) : Math.sign(dy);
            const push = overlapY * 0.52;
            a.y -= dir * push;
            b.y += dir * push;
          }
          clampNode(a);
          clampNode(b);
        }
      }
    }
  }

  return ordered
    .map(({ key, pos }) => {
      const node = graph.nodes.get(key);
      return node ? { node, x: pos.x, y: pos.y } : null;
    })
    .filter((item): item is TreePosition => item !== null);
}

export const CRT_ZOOM_MIN = 0.35;
export const CRT_ZOOM_MAX = 2.6;

/** Computes the next clamped CRT zoom factor from a mouse-wheel or trackpad event. */
export function nextWheelZoom(currentZoom: number, deltaY: number, deltaMode = 0): number {
  if (deltaY === 0) return currentZoom;
  // Convert MDN WheelEvent.deltaMode units (0=pixel, 1=line, 2=page)
  const step = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 240 : deltaY;
  const delta = -Math.max(-0.22, Math.min(0.22, step * 0.0014));
  return Math.min(CRT_ZOOM_MAX, Math.max(CRT_ZOOM_MIN, Number((currentZoom + delta).toFixed(4))));
}

/** Computes a zoom & pan camera that centers and fits all visible node coordinates. */
export function computeFitCamera(
  positions: readonly { x: number; y: number }[],
): { zoom: number; pan: { x: number; y: number } } {
  if (positions.length === 0) return { zoom: 1, pan: { x: 0, y: 0 } };
  let rawMinX = Infinity;
  let rawMaxX = -Infinity;
  let rawMinY = Infinity;
  let rawMaxY = -Infinity;
  for (const p of positions) {
    if (p.x < rawMinX) rawMinX = p.x;
    if (p.x > rawMaxX) rawMaxX = p.x;
    if (p.y < rawMinY) rawMinY = p.y;
    if (p.y > rawMaxY) rawMaxY = p.y;
  }
  const minX = rawMinX - 105;
  const maxX = rawMaxX + 105;
  const minY = rawMinY - 60;
  const maxY = rawMaxY + 72;
  const spanW = Math.max(1, maxX - minX);
  const spanH = Math.max(1, maxY - minY);
  const zoom = Number(
    Math.min(1.35, Math.max(CRT_ZOOM_MIN, Math.min(1320 / spanW, 800 / spanH))).toFixed(4),
  );
  const midX = (minX + maxX) / 2;
  const midY = (minY + maxY) / 2;
  return {
    zoom,
    pan: {
      x: Math.round((700 - midX) * zoom),
      y: Math.round((440 - midY) * zoom),
    },
  };
}

/** Filters graph edges to connections where both endpoints are active on screen. */
export function getVisibleTreeEdges(
  graph: UnifiedGraph,
  visibleKeys: Set<string>,
): GraphEdge[] {
  return graph.edges.filter((e) => visibleKeys.has(e.fromKey) && visibleKeys.has(e.toKey));
}

export interface StoryMapPreset {
  id: string;
  label: string;
  summary: string;
  centerKey: string;
  nodeKeys: string[];
}

export const STORY_MAPS: StoryMapPreset[] = [
  {
    id: 'colliding-worlds',
    label: '4 Colliding Worlds',
    summary: 'How Earth-616, Earth-828, Fox X-Men, and Loki’s TVA crash into Avengers: Doomsday.',
    centerKey: 'title:avengers-doomsday',
    nodeKeys: [
      'reality:earth-616',
      'reality:earth-828',
      'reality:earth-10005',
      'reality:tva',
      'character:doctor-doom',
      'character:loki',
      'character:reed-richards',
      'character:cyclops',
    ],
  },
  {
    id: 'doom-targets',
    label: "Doom's Targets",
    summary: 'Who Victor von Doom targets first and why Franklin Richards & Steve Rogers matter.',
    centerKey: 'character:doctor-doom',
    nodeKeys: [
      'character:franklin-richards',
      'character:steve-rogers',
      'character:loki',
      'character:reed-richards',
      'reality:earth-828',
      'title:fantastic-four-first-steps',
      'title:avengers-doomsday',
    ],
  },
  {
    id: 'xmen-rift',
    label: 'How X-Men Cross Over',
    summary: 'Monica Rambeau’s spacetime rift and Void survivors pulling Earth-10005 into the MCU.',
    centerKey: 'character:monica-rambeau',
    nodeKeys: [
      'title:the-marvels',
      'character:beast',
      'character:professor-x',
      'character:cyclops',
      'character:deadpool',
      'character:wolverine',
      'character:gambit',
      'reality:earth-10005',
    ],
  },
  {
    id: 'earth-616-teams',
    label: 'Earth-616 Rival Teams',
    summary: "Sam Wilson's Avengers, New Avengers at Watchtower, and Wakanda's alliance before impact.",
    centerKey: 'reality:earth-616',
    nodeKeys: [
      'character:sam-wilson',
      'character:yelena-belova',
      'character:bucky-barnes',
      'character:shuri',
      'character:namor',
      'title:captain-america-brave-new-world',
      'title:thunderbolts',
      'character:sentry',
    ],
  },
];

/** Places a single focus node at center (700, 440) and up to 8 neighbors in a clean orbital ring. */
export function computeRadialFocusLayout(
  centerKey: string,
  neighborKeys: readonly string[],
  graph: UnifiedGraph,
): TreePosition[] {
  const cx = 700;
  const cy = 440;
  const centerNode = graph.nodes.get(centerKey);
  if (!centerNode) return [];

  const result: TreePosition[] = [{ node: centerNode, x: cx, y: cy }];
  const uniqueNeighbors = Array.from(new Set(neighborKeys))
    .filter((k) => k !== centerKey && graph.nodes.has(k))
    .slice(0, 8);

  const rx = 430;
  const ry = 255;
  uniqueNeighbors.forEach((key, idx) => {
    const node = graph.nodes.get(key);
    if (!node) return;
    const angle = (idx / Math.max(1, uniqueNeighbors.length)) * Math.PI * 2 - Math.PI / 2;
    const x = Math.min(1280, Math.max(120, Math.round(cx + Math.cos(angle) * rx)));
    const y = Math.min(790, Math.max(90, Math.round(cy + Math.sin(angle) * ry)));
    result.push({ node, x, y });
  });

  return result;
}

export interface CascadeNodeSlot {
  node: GraphNode;
  x: number;
  y: number;
  tier: 'trail' | 'active' | 'child';
  index: number;
}

/** Places a 3-tier piano-like rising cascade (trail top, active center, child arc below) in 1400x880 space. */
export function computeRisingCascadeLayout(
  trailKeys: readonly string[],
  activeKey: string,
  childKeys: readonly string[],
  awakened: boolean,
  graph: UnifiedGraph,
): CascadeNodeSlot[] {
  const activeNode = graph.nodes.get(activeKey);
  if (!activeNode) return [];

  if (!awakened) {
    return [{ node: activeNode, x: 700, y: 440, tier: 'active', index: 0 }];
  }

  const slots: CascadeNodeSlot[] = [];
  const seen = new Set<string>([activeKey]);

  // Top Rewind Trail (at most last 3 ancestors, y = 148, 230px spacing centered on x = 700)
  const validTrail: GraphNode[] = [];
  for (const key of trailKeys.slice(-3)) {
    if (seen.has(key)) continue;
    const node = graph.nodes.get(key);
    if (!node) continue;
    seen.add(key);
    validTrail.push(node);
  }
  const trailStartX = 700 - ((validTrail.length - 1) * 230) / 2;
  validTrail.forEach((node, idx) => {
    slots.push({
      node,
      x: Math.round(trailStartX + idx * 230),
      y: 148,
      tier: 'trail',
      index: idx,
    });
  });

  // Active focal droplet
  slots.push({
    node: activeNode,
    x: 700,
    y: 382,
    tier: 'active',
    index: 0,
  });

  // Next Wave Children (at most 5, evenly spread across x = 240..1160 with >= 205px min gap, arched y = 635..670)
  const validChildren: GraphNode[] = [];
  for (const key of childKeys) {
    if (validChildren.length >= 5) break;
    if (seen.has(key)) continue;
    const node = graph.nodes.get(key);
    if (!node) continue;
    seen.add(key);
    validChildren.push(node);
  }

  const count = validChildren.length;
  if (count === 1) {
    slots.push({
      node: validChildren[0]!,
      x: 700,
      y: 665,
      tier: 'child',
      index: 0,
    });
  } else if (count > 1) {
    const step = Math.min(280, Math.max(205, Math.floor(920 / (count - 1))));
    const childStartX = 700 - ((count - 1) * step) / 2;
    validChildren.forEach((node, idx) => {
      const norm = (idx / (count - 1)) * 2 - 1;
      const x = Math.min(1160, Math.max(240, Math.round(childStartX + idx * step)));
      const y = Math.round(670 - 35 * norm * norm);
      slots.push({
        node,
        x,
        y,
        tier: 'child',
        index: idx,
      });
    });
  }

  return slots;
}

/** Builds a quadratic Bezier path from a to b offset along the perpendicular normal, plus exact midpoint. */
export function computeCurvedEdgePath(
  a: { x: number; y: number },
  b: { x: number; y: number },
  bend = 0,
): { d: string; midX: number; midY: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const cx = (a.x + b.x) / 2 + nx * bend;
  const cy = (a.y + b.y) / 2 + ny * bend;
  const midX = 0.25 * a.x + 0.5 * cx + 0.25 * b.x;
  const midY = 0.25 * a.y + 0.5 * cy + 0.25 * b.y;
  return {
    d: `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`,
    midX,
    midY,
  };
}

/** Scales energy beam travel time smoothly with Euclidean distance, clamped to [960, 1280] ms. */
export function computeBeamDurationMs(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  return Math.round(Math.min(1280, Math.max(960, 960 + (dist / 850) * 320)));
}
