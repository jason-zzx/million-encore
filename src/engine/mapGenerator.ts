import { ACT_MAP } from '../data/acts';
import type { ActMap, EnemyId, MapNode, MapNodeType } from '../types/game';

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pickEncounter(pool: EnemyId[][], rand: () => number): EnemyId[] {
  return [...pool[Math.floor(rand() * pool.length)]];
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
  const layers: MapNode[][] = [];

  // Layer 0: Opening combat
  layers.push([
    {
      id: `a${act}_l0_n0`,
      layer: 0,
      col: 0,
      type: 'combat',
      nextIds: [],
      cleared: false,
      encounterIds: pickEncounter(actCfg.mobEncounters, rand),
    },
  ]);

  const layerBlueprints: MapNodeType[][] = [
    ['combat', 'recruit', 'event'],
    ['elite', 'shop', 'combat'],
    ['event', 'campfire', 'recruit'],
    ['campfire', 'shop', 'elite'],
  ];

  for (let l = 1; l <= 4; l += 1) {
    const basePool = [...layerBlueprints[l - 1]];
    // Shuffle slightly for variety
    if (rand() > 0.45) {
      const tmp = basePool[0];
      basePool[0] = basePool[2];
      basePool[2] = tmp;
    }
    const count = l === 1 || l === 3 ? 3 : rand() > 0.4 ? 3 : 2;
    const nodes: MapNode[] = [];
    for (let c = 0; c < count; c += 1) {
      const type = basePool[c % basePool.length];
      const hasSuddenBonus = type !== 'shop' && rand() < 0.16;
      const node: MapNode = {
        id: `a${act}_l${l}_n${c}`,
        layer: l,
        col: c,
        type,
        nextIds: [],
        cleared: false,
        hasSuddenBonus,
      };
      if (type === 'combat') {
        node.encounterIds = pickEncounter(actCfg.mobEncounters, rand);
      } else if (type === 'elite') {
        node.encounterIds = pickEncounter(actCfg.eliteEncounters, rand);
      }
      nodes.push(node);
    }
    layers.push(nodes);
  }

  // Layer 5: Boss
  layers.push([
    {
      id: `a${act}_l5_n0`,
      layer: 5,
      col: 0,
      type: 'boss',
      nextIds: [],
      cleared: false,
      encounterIds: [...actCfg.bossEncounter],
    },
  ]);

  // Connect adjacent layers with a strictly planar (zero-crossing) bipartite DAG.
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

    // Build monotonic intervals [lo[i], hi[i]] so that for all i < j, hi[i] <= lo[j].
    // This guarantees zero crossing edges in left-to-right / top-to-bottom layout.
    const lo = new Array<number>(m).fill(0);
    const hi = new Array<number>(m).fill(0);

    if (m <= n) {
      const assigned = Array.from({ length: m }, () => [] as number[]);
      for (let v = 0; v < n; v += 1) {
        const owner = Math.min(m - 1, Math.floor((v * m) / n));
        assigned[owner].push(v);
      }
      for (let i = 0; i < m; i += 1) {
        lo[i] = assigned[i][0];
        hi[i] = assigned[i][assigned[i].length - 1];
      }
    } else {
      for (let i = 0; i < m; i += 1) {
        const t = Math.round((i * (n - 1)) / (m - 1));
        lo[i] = t;
        hi[i] = t;
      }
    }

    // Add optional non-crossing shared merge/fork between adjacent boundaries (hi[i] + 1 === lo[i + 1])
    for (let i = 0; i < m - 1; i += 1) {
      if (hi[i] + 1 === lo[i + 1] && rand() > 0.42) {
        if (rand() > 0.5) {
          hi[i] += 1;
        } else {
          lo[i + 1] -= 1;
        }
      }
    }

    for (let i = 0; i < m; i += 1) {
      const ids: string[] = [];
      for (let v = lo[i]; v <= hi[i]; v += 1) {
        ids.push(nxt[v].id);
      }
      cur[i].nextIds = ids;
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
