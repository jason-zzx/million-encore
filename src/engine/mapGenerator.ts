import { ACT_MAP } from '../data/acts';
import type { ActMap, MapNode, MapNodeType } from '../types/game';

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shuffle<T>(items: readonly T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * Generates a 6-layer branching adventure route for a given Act:
 * Layer 0: Entry combat
 * Layers 1..4: Branching 2-3 nodes (combat, elite, recruit, event, shop, campfire)
 * Layer 5: Act Boss
 */
export function generateActMap(act: 1 | 2 | 3 | 4, seed: number): ActMap {
  const rand = seededRand(seed + act * 7919);
  const actCfg = ACT_MAP[act];

  const len2 = rand() < 0.6 ? 3 : 2;
  const len4 = rand() < 0.6 ? 3 : 2;

  // 1 or 2 shops randomly; when 2, place on non-adjacent layers (2 & 4)
  const shopLayers = new Set(
    rand() < 0.5 ? [act === 1 ? (rand() < 0.5 ? 3 : 4) : 2 + Math.floor(rand() * 3)] : [2, 4],
  );

  // Always >= 1 elite; capped by distinct elite encounters in the Act
  const primaryEliteLayer = rand() < 0.5 ? 2 : 3;
  const eliteLayers = new Set([primaryEliteLayer]);
  if (actCfg.eliteEncounters.length >= 2 && rand() < 0.55) {
    eliteLayers.add((len4 === 3 || !shopLayers.has(4)) && rand() < 0.6 ? 4 : 5 - primaryEliteLayer);
  }

  // Layer 1 (size 3)
  const l1Types = shuffle(['combat', 'recruit', 'event'] as MapNodeType[], rand);

  // Layer 2 (size len2)
  const l2Set: MapNodeType[] = [];
  if (shopLayers.has(2)) l2Set.push('shop');
  if (eliteLayers.has(2)) l2Set.push('elite');
  if (!l2Set.includes('elite')) l2Set.push('combat');
  if (l2Set.length < len2 && !l2Set.includes('combat') && rand() < 0.65) {
    l2Set.push('combat');
  }
  for (const filler of shuffle(['combat', 'event', 'recruit'] as MapNodeType[], rand)) {
    if (l2Set.length >= len2) break;
    if (!l2Set.includes(filler)) l2Set.push(filler);
  }
  const l2Types = shuffle(l2Set, rand);

  // Layer 3 (size 3): always includes a battle for mid-Act pacing and gold
  const l3Set: MapNodeType[] = [];
  if (shopLayers.has(3)) l3Set.push('shop');
  l3Set.push(eliteLayers.has(3) ? 'elite' : 'combat');
  const l3Pair = shuffle(['recruit', 'event'] as MapNodeType[], rand);
  if (l3Set.length === 1) {
    if (rand() < 0.4) {
      l3Set.push('campfire', l3Pair[0]);
    } else {
      l3Set.push(l3Pair[0], l3Pair[1]);
    }
  } else {
    const r = rand();
    l3Set.push(r < 0.45 ? 'recruit' : r < 0.85 ? 'event' : 'campfire');
  }
  const l3Types = shuffle(l3Set, rand);

  // Layer 4 (size len4, pre-Boss): always includes a campfire
  const l4Set: MapNodeType[] = ['campfire'];
  if (shopLayers.has(4)) l4Set.push('shop');
  if (eliteLayers.has(4)) l4Set.push('elite');
  if (l4Set.length < len4 && !l4Set.includes('elite') && rand() < 0.65) {
    l4Set.push('combat');
  }
  for (const filler of shuffle(['combat', 'event', 'recruit'] as MapNodeType[], rand)) {
    if (l4Set.length >= len4) break;
    if (!l4Set.includes(filler)) l4Set.push(filler);
  }
  const l4Types = shuffle(l4Set, rand);

  // When 2 shops exist (L2 & L4), stagger their horizontal positions
  if (shopLayers.has(2) && shopLayers.has(4)) {
    const x2 = (l2Types.indexOf('shop') + 0.5) / len2;
    const validC4: number[] = [];
    for (let c = 0; c < len4; c += 1) {
      if (Math.abs(x2 - (c + 0.5) / len4) >= 0.2) validC4.push(c);
    }
    const curC4 = l4Types.indexOf('shop');
    if (!validC4.includes(curC4)) {
      const targetC4 = validC4[Math.floor(rand() * validC4.length)];
      l4Types[curC4] = l4Types[targetC4];
      l4Types[targetC4] = 'shop';
    }
  }

  const mobDeck = shuffle(actCfg.mobEncounters, rand);
  let mobCursor = 0;
  const eliteDeck = shuffle(actCfg.eliteEncounters, rand);
  let eliteCursor = 0;

  const allTypes: MapNodeType[][] = [['combat'], l1Types, l2Types, l3Types, l4Types, ['boss']];
  const layers: MapNode[][] = allTypes.map((types, l) =>
    types.map((type, c) => {
      const node: MapNode = {
        id: `a${act}_l${l}_n${c}`,
        layer: l,
        col: c,
        type,
        nextIds: [],
        cleared: false,
      };
      if (type === 'combat') {
        node.encounterIds = [...mobDeck[mobCursor % mobDeck.length]];
        mobCursor += 1;
      } else if (type === 'elite') {
        node.encounterIds = [...eliteDeck[eliteCursor % eliteDeck.length]];
        eliteCursor += 1;
      } else if (type === 'boss') {
        node.encounterIds = [...actCfg.bossEncounter];
      }
      return node;
    }),
  );

  // Assign 0..3 sudden bonuses (P(1) > P(2) > P(0) > P(3), max 1 per layer in L1..L4, never on shops)
  const sr = rand();
  const suddenCount = sr < 0.45 ? 1 : sr < 0.73 ? 2 : sr < 0.91 ? 0 : 3;
  for (const l of shuffle([1, 2, 3, 4], rand).slice(0, suddenCount)) {
    const candidates = layers[l].filter((n) => n.type !== 'shop');
    const totalWeight = candidates.reduce(
      (sum, n) => sum + (n.type === 'combat' || n.type === 'elite' ? 1.8 : 1),
      0,
    );
    let pick = rand() * totalWeight;
    for (let idx = 0; idx < candidates.length; idx += 1) {
      const n = candidates[idx];
      pick -= n.type === 'combat' || n.type === 'elite' ? 1.8 : 1;
      if (pick <= 0 || idx === candidates.length - 1) {
        n.hasSuddenBonus = true;
        break;
      }
    }
  }

  // Connect adjacent layers with a strictly planar (zero-crossing), sparsely branched DAG
  for (let l = 0; l < layers.length - 1; l += 1) {
    const cur = layers[l];
    const nxt = layers[l + 1];
    const m = cur.length;
    const n = nxt.length;

    if (m === 1) {
      cur[0].nextIds = nxt.map((t) => t.id);
      continue;
    }
    if (n === 1) {
      for (const node of cur) {
        node.nextIds = [nxt[0].id];
      }
      continue;
    }

    let spans: number[][];
    if (m === 3 && n === 2) {
      spans = rand() < 0.35 ? [[0], [0, 1], [1]] : rand() < 0.5 ? [[0], [0], [1]] : [[0], [1], [1]];
    } else if (m === 2 && n === 3) {
      spans = rand() < 0.35 ? [[0, 1], [1, 2]] : rand() < 0.5 ? [[0, 1], [2]] : [[0], [1, 2]];
    } else {
      spans = [[0], [1], [2]];
      const diagRoll = rand();
      const boundaries = diagRoll < 0.3 ? [] : diagRoll < 0.85 ? [rand() < 0.5 ? 0 : 1] : [0, 1];
      for (const b of boundaries) {
        if (rand() < 0.5) {
          spans[b].push(b + 1);
        } else {
          spans[b + 1].unshift(b);
        }
      }
    }

    for (let i = 0; i < m; i += 1) {
      cur[i].nextIds = spans[i].map((v) => nxt[v].id);
    }
  }

  // Avoid 3 completely disconnected parallel rails across L1..L4
  if (
    layers[2].length === 3 &&
    layers[4].length === 3 &&
    [1, 2, 3].every((l) => layers[l].every((n) => n.nextIds.length === 1))
  ) {
    const l = 1 + Math.floor(rand() * 3);
    const b = rand() < 0.5 ? 0 : 1;
    const cur = layers[l];
    const nxt = layers[l + 1];
    if (rand() < 0.5) {
      cur[b].nextIds.push(nxt[b + 1].id);
    } else {
      cur[b + 1].nextIds.unshift(nxt[b].id);
    }
  }

  // Ensure L2 shop never funnels every downstream path into L4 shop
  if (shopLayers.has(2) && shopLayers.has(4) && layers[4].length === 2) {
    const l2Shop = layers[2].find((n) => n.type === 'shop')!;
    const l4ShopId = layers[4].find((n) => n.type === 'shop')!.id;
    const l4Ids = l2Shop.nextIds.flatMap((id) => layers[3].find((n) => n.id === id)!.nextIds);
    if (l4Ids.every((id) => id === l4ShopId)) {
      layers[3][1].nextIds = layers[4].map((n) => n.id);
    }
  }

  return {
    act,
    layers,
    currentNodeId: null,
    visitedNodeIds: [],
  };
}

export function getReachableNodeIds(map: ActMap): string[] {
  if (!map.currentNodeId) {
    return map.layers[0].map((n) => n.id);
  }
  for (const layer of map.layers) {
    const found = layer.find((n) => n.id === map.currentNodeId);
    if (found) {
      return found.cleared ? found.nextIds : [found.id];
    }
  }
  return [];
}

export function getFutureReachableNodeIds(map: ActMap): Set<string> {
  const reachable = new Set(getReachableNodeIds(map));
  for (const layer of map.layers) {
    for (const node of layer) {
      if (reachable.has(node.id)) {
        for (const nextId of node.nextIds) reachable.add(nextId);
      }
    }
  }
  return reachable;
}
