import { useEffect, useRef, useState } from 'react';
import { getFutureReachableNodeIds, getReachableNodeIds } from '../engine/mapGenerator';
import type { ActMap, MapNode, MapNodeType } from '../types/game';
import { GameIcon, type GameIconName } from './GameIcons';

interface AdventureMapProps {
  map: ActMap;
  onSelectNode: (node: MapNode) => void;
}

const NODE_META: Record<MapNodeType, { icon: GameIconName; label: string; color: string }> = {
  combat: { icon: 'sword', label: '遭遇战', color: '#c93b5b' },
  elite: { icon: 'skull', label: '强敌', color: '#7e22ce' },
  recruit: { icon: 'gift', label: '伙伴招募', color: '#0284c7' },
  event: { icon: 'dice', label: '剧场奇遇', color: '#d97706' },
  shop: { icon: 'bag', label: '美咲工坊', color: '#059669' },
  campfire: { icon: 'tea', label: '茶话会', color: '#ea580c' },
  boss: { icon: 'crown', label: '守关头目', color: '#b91c1c' },
};

interface RouteLine {
  key: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  status: 'visited' | 'reachable' | 'dim' | 'dead';
}

export function AdventureMap({ map, onSelectNode }: AdventureMapProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [lines, setLines] = useState<RouteLine[]>([]);
  const [svgSize, setSvgSize] = useState<{ w: number; h: number }>({ w: 800, h: 420 });

  const reachable = new Set(getReachableNodeIds(map));
  const futureReachable = getFutureReachableNodeIds(map);
  const visited = new Set(map.visitedNodeIds);

  useEffect(() => {
    let rafId = 0;
    const computeLines = () => {
      const board = boardRef.current;
      if (!board) return;
      const boardRect = board.getBoundingClientRect();
      if (boardRect.width === 0 || boardRect.height === 0) return;
      const scrollLeft = board.scrollLeft;
      const scrollTop = board.scrollTop;
      setSvgSize({
        w: Math.max(board.scrollWidth, Math.ceil(boardRect.width)),
        h: Math.max(board.scrollHeight, Math.ceil(boardRect.height)),
      });

      const nextLines: RouteLine[] = [];
      for (const layer of map.layers) {
        for (const node of layer) {
          const srcEl = nodeRefs.current.get(node.id);
          if (!srcEl) continue;
          const srcRect = srcEl.getBoundingClientRect();
          if (srcRect.height === 0) continue;

          for (const targetId of node.nextIds) {
            const dstEl = nodeRefs.current.get(targetId);
            if (!dstEl) continue;
            const dstRect = dstEl.getBoundingClientRect();
            if (dstRect.height === 0) continue;

            // Always connect from bottom-center of source node to top-center of target node
            const x1 = srcRect.left - boardRect.left + scrollLeft + srcRect.width / 2;
            const y1 = srcRect.bottom - boardRect.top + scrollTop;
            const x2 = dstRect.left - boardRect.left + scrollLeft + dstRect.width / 2;
            const y2 = dstRect.top - boardRect.top + scrollTop;

            let status: RouteLine['status'] = 'dead';
            if (visited.has(node.id) && visited.has(targetId)) {
              status = 'visited';
            } else if (node.id === map.currentNodeId && reachable.has(targetId)) {
              status = 'reachable';
            } else if (futureReachable.has(node.id) && futureReachable.has(targetId)) {
              status = 'dim';
            }

            nextLines.push({
              key: `${node.id}_${targetId}`,
              x1,
              y1,
              x2,
              y2,
              status,
            });
          }
        }
      }
      setLines(nextLines);
    };

    computeLines();
    rafId = window.requestAnimationFrame(computeLines);
    const ro = new ResizeObserver(computeLines);
    if (boardRef.current) ro.observe(boardRef.current);
    window.addEventListener('resize', computeLines);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', computeLines);
    };
  }, [map]);

  return (
    <div ref={boardRef} className="adventure-map-board">
      <svg
        className="map-svg-layer"
        width={svgSize.w}
        height={svgSize.h}
        viewBox={`0 0 ${svgSize.w} ${svgSize.h}`}
        aria-hidden="true"
      >
        {lines.map((line) => {
          const ctrlDy = Math.max(16, (line.y2 - line.y1) * 0.52);
          const d = `M ${line.x1} ${line.y1} C ${line.x1} ${line.y1 + ctrlDy}, ${line.x2} ${line.y2 - ctrlDy}, ${line.x2} ${line.y2}`;
          return (
            <path
              key={line.key}
              d={d}
              fill="none"
              className={`map-trail trail-${line.status}`}
            />
          );
        })}
      </svg>

      {map.layers.map((layerNodes, layerIdx) => (
        <div key={layerIdx} className="map-layer-col">
          <div className="map-layer-label">
            {layerIdx === map.layers.length - 1 ? '终点' : `第 ${layerIdx + 1} 站`}
          </div>
          <div className="map-layer-nodes">
            {layerNodes.map((node) => {
              const meta = NODE_META[node.type];
              const isReachable = reachable.has(node.id) && !node.cleared;
              const isVisited = visited.has(node.id);
              const isCurrent = map.currentNodeId === node.id;
              const isFuture = futureReachable.has(node.id);
              const isMissed = !isVisited && !isFuture;
              const showSudden = Boolean(node.hasSuddenBonus && !node.cleared && isFuture);

              return (
                <button
                  key={node.id}
                  ref={(el) => {
                    if (el) nodeRefs.current.set(node.id, el);
                    else nodeRefs.current.delete(node.id);
                  }}
                  type="button"
                  disabled={!isReachable}
                  onClick={() => isReachable && onSelectNode(node)}
                  className={`pixel-btn map-node-btn ${isReachable ? 'reachable' : ''} ${
                    isVisited ? 'visited' : ''
                  } ${isCurrent ? 'current' : ''} ${isMissed ? 'missed' : ''} ${
                    showSudden ? 'sudden-gold' : ''
                  }`}
                  style={{ borderColor: isReachable ? meta.color : undefined }}
                >
                  <span className="map-node-icon" style={{ color: meta.color }}>
                    <GameIcon name={meta.icon} size={16} />
                  </span>
                  <span className="map-node-title">{meta.label}</span>
                  {isCurrent && <span className="map-current-pip">当前</span>}
                  {showSudden && <span className="map-bonus-pip">★惊喜</span>}
                  {node.cleared && (
                    <span className="map-cleared-pip">
                      <GameIcon name="check" size={12} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
