"use client";

import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { useI18n } from "@/lib/i18n";
import type {
  AtlasBridge,
  AtlasClusterRegion,
  AtlasPlaylistNode,
  RotationRole,
} from "@/types/atlas";
import styles from "./SonicAtlas.module.css";

export type AtlasQuickLens =
  | "all"
  | "themed"
  | "open_only"
  | "has_episodes"
  | "most_connected";

export const PRE_1950_SENTINEL = 1940;

interface SonicAtlasConstellationProps {
  stationId: "neuralcast" | "neuralforge";
  stationName: string;
  playlists: AtlasPlaylistNode[];
  bridges: AtlasBridge[];
  clusters: AtlasClusterRegion[];
  selectedSlug: string | null;
  highlightedArtistPlaylists: ReadonlySet<string> | null;
  searchMatchedSlugs: ReadonlySet<string> | null;
  onAirSlugs: ReadonlySet<string>;
  selectedDecades: number[];
  activeLens: AtlasQuickLens;
  onLensChange: (lens: AtlasQuickLens) => void;
  onSelectPlaylist: (slug: string | null) => void;
}

interface PositionedNode {
  playlist: AtlasPlaylistNode;
  cx: number;
  cy: number;
  r: number;
  lx: number;
  ly: number;
  lines: string[];
  anchor: "start" | "middle" | "end";
  matchesFilter: boolean;
  isHub: boolean;
}

const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 620;
const PAD_X = 54;
const PAD_Y = 42;
const MIN_ZOOM = 0.75;
const MAX_ZOOM = 2.4;
const ZOOM_STEP = 0.25;
const LABEL_LINE_HEIGHT = 12.2;

type ListSortKey = "tracks" | "name" | "bridges";

const CLUSTER_TINTS = [
  "#34b8a1",
  "#7aa7e8",
  "#d7bb86",
  "#df7b6a",
  "#a78bfa",
  "#6ee7b7",
];

function roleBadgeClass(role: RotationRole): string {
  if (role === "open_only") return styles.roleOpen;
  if (role === "reserved_window") return styles.roleReserved;
  return styles.roleThemed;
}

export function playlistMatchesDecades(
  playlist: AtlasPlaylistNode,
  selectedDecades: number[]
): boolean {
  if (selectedDecades.length === 0) return true;
  return selectedDecades.some((decade) => {
    if (decade === PRE_1950_SENTINEL) {
      return Object.entries(playlist.decades).some(
        ([key, count]) => Number(key) < 1950 && count > 0
      );
    }
    return (playlist.decades[String(decade)] ?? 0) > 0;
  });
}

function playlistMatchesLens(
  playlist: AtlasPlaylistNode,
  lens: AtlasQuickLens,
  connectedThreshold: number
): boolean {
  if (lens === "all") return true;
  if (lens === "themed") return playlist.rotation_role === "themed";
  if (lens === "open_only") return playlist.rotation_role === "open_only";
  if (lens === "has_episodes") return playlist.episode_ids.length > 0;
  if (lens === "most_connected") return playlist.bridge_count >= connectedThreshold;
  return true;
}

function formatYearSpan(minYear: number | null, maxYear: number | null): string {
  if (minYear && maxYear) {
    return minYear === maxYear ? String(minYear) : `${minYear}–${maxYear}`;
  }
  if (minYear) return `${minYear}–`;
  if (maxYear) return `–${maxYear}`;
  return "—";
}

function wrapPlaylistLabel(name: string): string[] {
  const trimmed = name.trim();
  if (trimmed.length <= 16) return [trimmed];

  const mid = trimmed.length / 2;
  let bestIdx = -1;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 3; i < trimmed.length - 3; i += 1) {
    if (trimmed[i] === " ") {
      const dist = Math.abs(i - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
  }

  if (bestIdx === -1) return [trimmed];
  return [trimmed.slice(0, bestIdx).trim(), trimmed.slice(bestIdx + 1).trim()];
}

function computeQuadraticEdgePath(x1: number, y1: number, x2: number, y2: number): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy) || 1;
  const curve = Math.min(34, dist * 0.11);
  const nx = -dy / dist;
  const ny = dx / dist;
  const cx = mx + nx * curve;
  const cy = my + ny * curve;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function computeInsetHitPath(
  x1: number,
  y1: number,
  r1: number,
  x2: number,
  y2: number,
  r2: number
): string | null {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const pad1 = r1 + 9;
  const pad2 = r2 + 9;
  if (dist <= pad1 + pad2 + 12) {
    return null;
  }

  const ux = dx / dist;
  const uy = dy / dist;
  const sx = x1 + ux * pad1;
  const sy = y1 + uy * pad1;
  const ex = x2 - ux * pad2;
  const ey = y2 - uy * pad2;

  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const curve = Math.min(34, dist * 0.11);
  const nx = -uy;
  const ny = ux;
  const cx = mx + nx * curve;
  const cy = my + ny * curve;
  return `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
}

function rectOverlapArea(
  a: { x1: number; y1: number; x2: number; y2: number },
  b: { x1: number; y1: number; x2: number; y2: number }
): number {
  const ox = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1));
  const oy = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
  return ox * oy;
}

function mapCoordX(normX: number): number {
  return PAD_X + normX * (VIEW_WIDTH - PAD_X * 2);
}

function mapCoordY(normY: number): number {
  return PAD_Y + normY * (VIEW_HEIGHT - PAD_Y * 2);
}

const SkyGridBackdrop = memo(function SkyGridBackdrop() {
  return (
    <g aria-hidden="true">
      <circle cx="500" cy="310" r="115" className={styles.skyRing} />
      <circle cx="500" cy="310" r="225" className={styles.skyRing} />
      <circle cx="500" cy="310" r="340" className={styles.skyRing} />
      <circle cx="500" cy="310" r="460" className={styles.skyRing} />
      <line x1="60" y1="310" x2="940" y2="310" className={styles.skyCrosshair} />
      <line x1="500" y1="30" x2="500" y2="590" className={styles.skyCrosshair} />
    </g>
  );
});

const ClusterNebulaeLayer = memo(function ClusterNebulaeLayer({
  clusters,
  stationId,
}: {
  clusters: AtlasClusterRegion[];
  stationId: "neuralcast" | "neuralforge";
}) {
  if (clusters.length === 0) return null;

  return (
    <g aria-hidden="true" data-cluster-nebulae="true">
      <defs>
        {clusters.map((cluster, idx) => {
          const tint =
            idx === 0
              ? stationId === "neuralforge"
                ? "#df7b6a"
                : "#39bfa8"
              : CLUSTER_TINTS[idx % CLUSTER_TINTS.length];
          return (
            <radialGradient
              key={cluster.id}
              id={`atlasClusterGrad-${stationId}-${cluster.id}`}
              cx="50%"
              cy="50%"
              r="50%"
            >
              <stop offset="0%" stopColor={tint} stopOpacity="0.11" />
              <stop offset="62%" stopColor={tint} stopOpacity="0.045" />
              <stop offset="100%" stopColor={tint} stopOpacity="0" />
            </radialGradient>
          );
        })}
      </defs>

      {clusters.map((cluster, idx) => {
        const cx = mapCoordX(cluster.cx);
        const cy = mapCoordY(cluster.cy);
        const rx = Math.max(76, Math.min(250, cluster.rx * (VIEW_WIDTH - PAD_X * 2)));
        const ry = Math.max(60, Math.min(185, cluster.ry * (VIEW_HEIGHT - PAD_Y * 2)));
        const tint =
          idx === 0
            ? stationId === "neuralforge"
              ? "#df7b6a"
              : "#39bfa8"
            : CLUSTER_TINTS[idx % CLUSTER_TINTS.length];
        const labelX = Math.max(88, Math.min(VIEW_WIDTH - 88, cx));
        const labelY = Math.max(22, Math.min(VIEW_HEIGHT - 16, cy - ry * 0.72));

        return (
          <g key={cluster.id} className={styles.clusterRegion}>
            <ellipse
              cx={cx}
              cy={cy}
              rx={rx}
              ry={ry}
              fill={`url(#atlasClusterGrad-${stationId}-${cluster.id})`}
              stroke={tint}
              strokeOpacity="0.18"
              strokeWidth="1"
              strokeDasharray="4 6"
            />
            <text
              x={labelX}
              y={labelY}
              textAnchor="middle"
              className={styles.clusterLabel}
            >
              {cluster.label}
            </text>
          </g>
        );
      })}
    </g>
  );
});

export function SonicAtlasConstellation({
  stationId,
  stationName,
  playlists,
  bridges,
  clusters,
  selectedSlug,
  highlightedArtistPlaylists,
  searchMatchedSlugs,
  onAirSlugs,
  selectedDecades,
  activeLens,
  onLensChange,
  onSelectPlaylist,
}: SonicAtlasConstellationProps) {
  const { t } = useI18n();
  const accentHex = stationId === "neuralforge" ? "#b55748" : "#1f8a78";
  const accentBrightHex = stationId === "neuralforge" ? "#df7b6a" : "#39bfa8";
  const accentDeepHex = stationId === "neuralforge" ? "#5f231a" : "#0e433a";
  const isDenseStation = playlists.length > 20;

  const [viewMode, setViewMode] = useState<"map" | "list">("map");
  const [userChoseView, setUserChoseView] = useState(false);
  const [bridgeMode, setBridgeMode] = useState<"strongest" | "all">("strongest");
  const [showClusters, setShowClusters] = useState(true);
  const [labelMode, setLabelMode] = useState<"smart" | "all">(() =>
    playlists.length > 20 ? "smart" : "all"
  );
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);
  const [hoveredEdgeKey, setHoveredEdgeKey] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [listSort, setListSort] = useState<ListSortKey>("tracks");

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    originPanX: number;
    originPanY: number;
    pointerId: number | null;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    originPanX: 0,
    originPanY: 0,
    pointerId: null,
  });

  useEffect(() => {
    if (userChoseView) return;
    if (typeof window === "undefined") return;
    if (window.matchMedia("(max-width: 639px)").matches) {
      setViewMode("list");
    }
  }, [userChoseView]);

  const stationSignature = `${stationId}:${playlists.length}`;
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setHoveredSlug(null);
    setHoveredEdgeKey(null);
    setLabelMode(playlists.length > 20 ? "smart" : "all");
  }, [stationSignature, playlists.length]);

  const connectedThreshold = useMemo(() => {
    const counts = playlists.map((p) => p.bridge_count).filter((c) => c > 0);
    if (counts.length === 0) return 1;
    return Math.max(2, Math.min(3, Math.max(...counts)));
  }, [playlists]);

  // Top hub slugs for progressive smart label density on dense stations
  const hubSlugSet = useMemo(() => {
    const scored = [...playlists]
      .sort(
        (a, b) =>
          b.track_count +
          b.bridge_count * 14 -
          (a.track_count + a.bridge_count * 14)
      )
      .slice(0, 14);
    return new Set(scored.map((pl) => pl.slug));
  }, [playlists]);

  const hasActiveFilter =
    selectedDecades.length > 0 ||
    activeLens !== "all" ||
    searchMatchedSlugs !== null ||
    highlightedArtistPlaylists !== null;

  const positionedNodes = useMemo<PositionedNode[]>(() => {
    const raw = playlists.map((playlist) => {
      const cx = mapCoordX(playlist.x);
      const cy = mapCoordY(playlist.y);
      const r = Math.max(
        9,
        Math.min(22, 6.8 + Math.sqrt(Math.max(1, playlist.track_count)) * 1.12)
      );
      const lines = wrapPlaylistLabel(playlist.name);
      const matchesDecade = playlistMatchesDecades(playlist, selectedDecades);
      const matchesLens = playlistMatchesLens(playlist, activeLens, connectedThreshold);
      const matchesSearch =
        searchMatchedSlugs === null || searchMatchedSlugs.has(playlist.slug);
      const matchesArtist =
        highlightedArtistPlaylists === null ||
        highlightedArtistPlaylists.has(playlist.slug);

      return {
        playlist,
        cx,
        cy,
        r,
        lines,
        matchesFilter: matchesDecade && matchesLens && matchesSearch && matchesArtist,
        isHub: hubSlugSet.has(playlist.slug),
      };
    });

    const order = [...raw.keys()].sort(
      (a, b) =>
        raw[b].playlist.track_count - raw[a].playlist.track_count ||
        raw[b].playlist.bridge_count - raw[a].playlist.bridge_count
    );

    const placedBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = raw.map(
      (item) => ({
        x1: item.cx - item.r - 4,
        y1: item.cy - item.r - 4,
        x2: item.cx + item.r + 4,
        y2: item.cy + item.r + 4,
      })
    );

    const labelPositions = new Map<
      number,
      { lx: number; ly: number; anchor: "start" | "middle" | "end" }
    >();

    for (const idx of order) {
      const item = raw[idx];
      const maxChars = Math.max(...item.lines.map((line) => line.length));
      const estWidth = Math.min(168, Math.max(46, maxChars * 6.9 + 6));
      const estHeight = item.lines.length * LABEL_LINE_HEIGHT + 3;
      const diag = (item.r + 6) * 0.78;

      const buildCandidate = (
        lx: number,
        ly: number,
        anchor: "start" | "middle" | "end",
        bias: number
      ) => {
        const x1 =
          anchor === "middle"
            ? lx - estWidth / 2
            : anchor === "start"
              ? lx
              : lx - estWidth;
        const x2 = x1 + estWidth;
        const y1 = ly - 10;
        const y2 = y1 + estHeight;
        return { lx, ly, anchor, box: { x1, y1, x2, y2 }, bias };
      };

      const topBaseline = item.cy - item.r - 7 - (item.lines.length - 1) * LABEL_LINE_HEIGHT;
      const midBaseline = item.cy + 4 - ((item.lines.length - 1) * LABEL_LINE_HEIGHT) / 2;
      const bottomBaseline = item.cy + item.r + 13;

      const candidates = [
        buildCandidate(item.cx, bottomBaseline, "middle", 0),
        buildCandidate(item.cx, topBaseline, "middle", 5),
        buildCandidate(item.cx + item.r + 8, midBaseline, "start", 9),
        buildCandidate(item.cx - item.r - 8, midBaseline, "end", 10),
        buildCandidate(item.cx + diag + 4, item.cy + diag + 10, "start", 14),
        buildCandidate(item.cx - diag - 4, item.cy + diag + 10, "end", 15),
        buildCandidate(
          item.cx + diag + 4,
          item.cy - diag - 4 - (item.lines.length - 1) * LABEL_LINE_HEIGHT,
          "start",
          16
        ),
        buildCandidate(
          item.cx - diag - 4,
          item.cy - diag - 4 - (item.lines.length - 1) * LABEL_LINE_HEIGHT,
          "end",
          17
        ),
        buildCandidate(item.cx, bottomBaseline + 10, "middle", 28),
        buildCandidate(item.cx, topBaseline - 10, "middle", 30),
        buildCandidate(item.cx + item.r + 16, midBaseline, "start", 32),
        buildCandidate(item.cx - item.r - 16, midBaseline, "end", 34),
      ];

      let best = candidates[0];
      let bestCost = Number.POSITIVE_INFINITY;

      for (const candidate of candidates) {
        let cost = candidate.bias;
        if (candidate.box.x1 < 12) cost += (12 - candidate.box.x1) * 50;
        if (candidate.box.x2 > VIEW_WIDTH - 12)
          cost += (candidate.box.x2 - (VIEW_WIDTH - 12)) * 50;
        if (candidate.box.y1 < 14) cost += (14 - candidate.box.y1) * 50;
        if (candidate.box.y2 > VIEW_HEIGHT - 12)
          cost += (candidate.box.y2 - (VIEW_HEIGHT - 12)) * 50;

        for (let bIdx = 0; bIdx < placedBoxes.length; bIdx += 1) {
          if (bIdx === idx) continue;
          const overlap = rectOverlapArea(candidate.box, placedBoxes[bIdx]);
          if (overlap > 0) {
            cost += overlap * (bIdx < raw.length ? 8.5 : 10.5);
          }
        }

        if (cost < bestCost) {
          bestCost = cost;
          best = candidate;
        }
      }

      const clampedX =
        best.anchor === "middle"
          ? Math.max(estWidth / 2 + 10, Math.min(VIEW_WIDTH - estWidth / 2 - 10, best.lx))
          : best.anchor === "start"
            ? Math.min(VIEW_WIDTH - estWidth - 10, best.lx)
            : Math.max(estWidth + 10, best.lx);

      const finalBox = {
        x1:
          best.anchor === "middle"
            ? clampedX - estWidth / 2
            : best.anchor === "start"
              ? clampedX
              : clampedX - estWidth,
        y1: best.box.y1,
        x2:
          best.anchor === "middle"
            ? clampedX + estWidth / 2
            : best.anchor === "start"
              ? clampedX + estWidth
              : clampedX,
        y2: best.box.y2,
      };

      labelPositions.set(idx, { lx: clampedX, ly: best.ly, anchor: best.anchor });
      placedBoxes.push(finalBox);
    }

    return raw.map((item, idx) => {
      const pos = labelPositions.get(idx) ?? {
        lx: item.cx,
        ly: item.cy + item.r + 13,
        anchor: "middle" as const,
      };
      return { ...item, ...pos };
    });
  }, [
    activeLens,
    connectedThreshold,
    highlightedArtistPlaylists,
    hubSlugSet,
    playlists,
    searchMatchedSlugs,
    selectedDecades,
  ]);

  const nodeBySlug = useMemo(() => {
    const map = new Map<string, PositionedNode>();
    for (const node of positionedNodes) {
      map.set(node.playlist.slug, node);
    }
    return map;
  }, [positionedNodes]);

  const activeFocusSlug = hoveredSlug ?? selectedSlug;

  const strongestBridgeKeys = useMemo(() => {
    const limit = Math.max(18, Math.min(40, Math.ceil(playlists.length * 1.15)));
    const keys = new Set<string>();
    for (let i = 0; i < Math.min(limit, bridges.length); i += 1) {
      const b = bridges[i];
      keys.add(`${b.source}::${b.target}`);
    }
    return keys;
  }, [bridges, playlists.length]);

  const visibleBridges = useMemo(() => {
    const maxShared = Math.max(1, ...bridges.map((b) => b.shared_count));
    return bridges
      .filter((bridge) => {
        if (!nodeBySlug.has(bridge.source) || !nodeBySlug.has(bridge.target)) return false;
        if (bridgeMode === "all") return true;
        const key = `${bridge.source}::${bridge.target}`;
        if (strongestBridgeKeys.has(key)) return true;
        if (
          activeFocusSlug &&
          (bridge.source === activeFocusSlug || bridge.target === activeFocusSlug)
        ) {
          return true;
        }
        return false;
      })
      .map((bridge) => {
        const src = nodeBySlug.get(bridge.source)!;
        const dst = nodeBySlug.get(bridge.target)!;
        const key = `${bridge.source}::${bridge.target}`;
        const strength = bridge.shared_count / maxShared;
        return {
          bridge,
          key,
          src,
          dst,
          path: computeQuadraticEdgePath(src.cx, src.cy, dst.cx, dst.cy),
          hitPath: computeInsetHitPath(src.cx, src.cy, src.r, dst.cx, dst.cy, dst.r),
          strokeWidth: 1.05 + strength * 3.1 + bridge.jaccard * 2.1,
          baseOpacity: Math.min(0.6, 0.15 + strength * 0.34 + bridge.jaccard * 0.24),
        };
      });
  }, [activeFocusSlug, bridgeMode, bridges, nodeBySlug, strongestBridgeKeys]);

  const connectedToFocus = useMemo(() => {
    if (!activeFocusSlug) return null;
    const neighbors = new Set<string>([activeFocusSlug]);
    for (const bridge of bridges) {
      if (bridge.source === activeFocusSlug) neighbors.add(bridge.target);
      if (bridge.target === activeFocusSlug) neighbors.add(bridge.source);
    }
    return neighbors;
  }, [activeFocusSlug, bridges]);

  const hoveredEdgeData = useMemo(() => {
    if (!hoveredEdgeKey) return null;
    return visibleBridges.find((item) => item.key === hoveredEdgeKey) ?? null;
  }, [hoveredEdgeKey, visibleBridges]);

  const matchingCount = useMemo(
    () => positionedNodes.filter((n) => n.matchesFilter).length,
    [positionedNodes]
  );

  const revealAllLabels = labelMode === "all" || zoom >= 1.25 || !isDenseStation;

  const layeredNodes = useMemo(() => {
    return [...positionedNodes].sort((a, b) => {
      const rank = (node: PositionedNode): number => {
        if (node.playlist.slug === selectedSlug) return 5;
        if (node.playlist.slug === hoveredSlug) return 4;
        if (onAirSlugs.has(node.playlist.slug)) return 3;
        if (connectedToFocus?.has(node.playlist.slug)) return 2;
        if (node.matchesFilter) return 1;
        return 0;
      };
      return rank(a) - rank(b);
    });
  }, [connectedToFocus, hoveredSlug, onAirSlugs, positionedNodes, selectedSlug]);

  const sortedListPlaylists = useMemo(() => {
    return [...positionedNodes].sort((a, b) => {
      if (hasActiveFilter && a.matchesFilter !== b.matchesFilter) {
        return a.matchesFilter ? -1 : 1;
      }
      if (listSort === "name") {
        return a.playlist.name.localeCompare(b.playlist.name);
      }
      if (listSort === "bridges") {
        return (
          b.playlist.bridge_count - a.playlist.bridge_count ||
          b.playlist.track_count - a.playlist.track_count
        );
      }
      return b.playlist.track_count - a.playlist.track_count;
    });
  }, [hasActiveFilter, listSort, positionedNodes]);

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return;
    dragRef.current = {
      active: true,
      moved: false,
      startX: event.clientX,
      startY: event.clientY,
      originPanX: pan.x,
      originPanY: pan.y,
      pointerId: event.pointerId,
    };
  };

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    const dx = event.clientX - dragRef.current.startX;
    const dy = event.clientY - dragRef.current.startY;
    if (!dragRef.current.moved && Math.hypot(dx, dy) > 5) {
      dragRef.current.moved = true;
      setIsDragging(true);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Ignore capture failure on synthetic pointers
      }
    }
    if (dragRef.current.moved) {
      const svgRect = event.currentTarget.getBoundingClientRect();
      const scaleX = svgRect.width > 0 ? VIEW_WIDTH / svgRect.width : 1;
      const scaleY = svgRect.height > 0 ? VIEW_HEIGHT / svgRect.height : 1;
      setPan({
        x: Math.max(-420, Math.min(420, dragRef.current.originPanX + (dx * scaleX) / zoom)),
        y: Math.max(-280, Math.min(280, dragRef.current.originPanY + (dy * scaleY) / zoom)),
      });
    }
  };

  const handlePointerUp = (event: PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    if (dragRef.current.moved) {
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Ignore
      }
    }
    dragRef.current.active = false;
    setIsDragging(false);
  };

  const handleNodeSelect = (slug: string) => {
    if (dragRef.current.moved) {
      dragRef.current.moved = false;
      return;
    }
    onSelectPlaylist(selectedSlug === slug ? null : slug);
  };

  const handleNodeKeyDown = (event: KeyboardEvent<SVGGElement>, slug: string) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelectPlaylist(selectedSlug === slug ? null : slug);
    }
  };

  const cameraTransform = `translate(${VIEW_WIDTH / 2}, ${VIEW_HEIGHT / 2}) scale(${zoom.toFixed(3)}) translate(${(-VIEW_WIDTH / 2 + pan.x).toFixed(1)}, ${(-VIEW_HEIGHT / 2 + pan.y).toFixed(1)})`;

  const lensOptions: Array<{ key: AtlasQuickLens; label: string }> = [
    { key: "all", label: t("atlas.lens.all") },
    { key: "themed", label: t("atlas.lens.themed") },
    { key: "open_only", label: t("atlas.lens.open_only") },
    { key: "has_episodes", label: t("atlas.lens.has_episodes") },
    { key: "most_connected", label: t("atlas.lens.most_connected") },
  ];

  return (
    <section
      className={styles.constellationSection}
      aria-label={t("atlas.map.ariaLabel", { station: stationName })}
    >
      <div className={styles.sectionHeader}>
        <div className={styles.sectionHeadingGroup}>
          <h2 className={styles.sectionTitle}>{t("atlas.map.title")}</h2>
          <p className={styles.sectionSubtitle}>{t("atlas.map.subtitle")}</p>
        </div>

        <div className={styles.toolbarControls}>
          {viewMode === "map" ? (
            <>
              {clusters.length > 0 ? (
                <button
                  type="button"
                  className={`${styles.iconButton} ${showClusters ? styles.iconButtonActive : ""}`}
                  aria-pressed={showClusters}
                  onClick={() => setShowClusters((prev) => !prev)}
                  data-clusters-toggle="true"
                >
                  {showClusters ? t("atlas.map.clustersOn") : t("atlas.map.clustersOff")}
                </button>
              ) : null}

              {isDenseStation ? (
                <button
                  type="button"
                  className={`${styles.iconButton} ${labelMode === "all" ? styles.iconButtonActive : ""}`}
                  aria-pressed={labelMode === "all"}
                  onClick={() =>
                    setLabelMode((prev) => (prev === "smart" ? "all" : "smart"))
                  }
                  data-labels-toggle="true"
                >
                  {labelMode === "all"
                    ? t("atlas.map.allLabels")
                    : t("atlas.map.smartLabels")}
                </button>
              ) : null}

              <div
                className={styles.segmentedControl}
                role="group"
                aria-label={t("atlas.stats.bridges")}
              >
                <button
                  type="button"
                  className={`${styles.segmentedButton} ${bridgeMode === "strongest" ? styles.segmentedButtonActive : ""}`}
                  aria-pressed={bridgeMode === "strongest"}
                  onClick={() => setBridgeMode("strongest")}
                >
                  {t("atlas.map.strongestBridges")}
                </button>
                <button
                  type="button"
                  className={`${styles.segmentedButton} ${bridgeMode === "all" ? styles.segmentedButtonActive : ""}`}
                  aria-pressed={bridgeMode === "all"}
                  onClick={() => setBridgeMode("all")}
                >
                  {t("atlas.map.showAllBridges")}
                </button>
              </div>

              <div className={styles.zoomControls}>
                <button
                  type="button"
                  className={styles.iconButton}
                  onClick={() =>
                    setZoom((z) => Math.max(MIN_ZOOM, Number((z - ZOOM_STEP).toFixed(2))))
                  }
                  disabled={zoom <= MIN_ZOOM}
                  aria-label={t("atlas.map.zoomOut")}
                  title={t("atlas.map.zoomOut")}
                >
                  −
                </button>
                <button
                  type="button"
                  className={styles.iconButton}
                  onClick={() =>
                    setZoom((z) => Math.min(MAX_ZOOM, Number((z + ZOOM_STEP).toFixed(2))))
                  }
                  disabled={zoom >= MAX_ZOOM}
                  aria-label={t("atlas.map.zoomIn")}
                  title={t("atlas.map.zoomIn")}
                >
                  +
                </button>
                <button
                  type="button"
                  className={styles.iconButton}
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  disabled={zoom === 1 && pan.x === 0 && pan.y === 0}
                  aria-label={t("atlas.map.resetView")}
                  title={t("atlas.map.resetView")}
                >
                  {t("atlas.map.resetView")}
                </button>
              </div>
            </>
          ) : null}

          <div
            className={styles.segmentedControl}
            role="group"
            aria-label={t("atlas.map.mapView")}
          >
            <button
              type="button"
              className={`${styles.segmentedButton} ${viewMode === "map" ? styles.segmentedButtonActive : ""}`}
              aria-pressed={viewMode === "map"}
              onClick={() => {
                setUserChoseView(true);
                setViewMode("map");
              }}
            >
              {t("atlas.map.mapView")}
            </button>
            <button
              type="button"
              className={`${styles.segmentedButton} ${viewMode === "list" ? styles.segmentedButtonActive : ""}`}
              aria-pressed={viewMode === "list"}
              onClick={() => {
                setUserChoseView(true);
                setViewMode("list");
              }}
            >
              {t("atlas.map.listView")}
            </button>
          </div>
        </div>
      </div>

      {/* Quick-Lens Filter Strip */}
      <div className={styles.lensStrip} role="group" aria-label={t("atlas.lens.all")}>
        <div className={styles.lensPills}>
          {lensOptions.map((opt) => {
            const active = activeLens === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                className={`${styles.lensPill} ${active ? styles.lensPillActive : ""}`}
                aria-pressed={active}
                data-lens={opt.key}
                onClick={() => onLensChange(opt.key)}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {hasActiveFilter ? (
          <span className={styles.vaultMetaNote}>
            {matchingCount === 0
              ? t("atlas.map.noMatches")
              : t("atlas.map.matchingCount", {
                  count: matchingCount,
                  total: playlists.length,
                })}
          </span>
        ) : null}
      </div>

      {viewMode === "map" ? (
        <>
          <div
            className={`${styles.canvasStage} ${isDragging ? styles.canvasStageDragging : styles.canvasStageGrabbable}`}
          >
            {selectedSlug ? (
              <div className={styles.filterBadgeRow}>
                <button
                  type="button"
                  className={styles.filterBadge}
                  onClick={() => onSelectPlaylist(null)}
                >
                  {t("atlas.map.clearSelection")} ×
                </button>
              </div>
            ) : null}

            <svg
              viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
              className={styles.constellationSvg}
              role="img"
              aria-label={t("atlas.map.ariaLabel", { station: stationName })}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              <defs>
                {/* Ambient glow filter for hovered, selected, and on-air orbs */}
                <filter
                  id={`atlasOrbGlow-${stationId}`}
                  x="-50%"
                  y="-50%"
                  width="200%"
                  height="200%"
                >
                  <feGaussianBlur stdDeviation="3.4" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>

                {/* Multi-stop celestial glass gradient for themed orbs */}
                <radialGradient
                  id={`atlasThemedOrb-${stationId}`}
                  cx="32%"
                  cy="28%"
                  r="72%"
                >
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.88" />
                  <stop offset="22%" stopColor={accentBrightHex} stopOpacity="0.98" />
                  <stop offset="68%" stopColor={accentHex} stopOpacity="0.96" />
                  <stop offset="100%" stopColor={accentDeepHex} stopOpacity="1" />
                </radialGradient>

                {/* Multi-stop sapphire glass gradient for open_only orbs */}
                <radialGradient
                  id={`atlasOpenOrb-${stationId}`}
                  cx="32%"
                  cy="28%"
                  r="72%"
                >
                  <stop offset="0%" stopColor="#f0f9ff" stopOpacity="0.85" />
                  <stop offset="26%" stopColor="#85c5ff" stopOpacity="0.94" />
                  <stop offset="72%" stopColor="#356eab" stopOpacity="0.94" />
                  <stop offset="100%" stopColor="#162f4d" stopOpacity="1" />
                </radialGradient>

                {/* Multi-stop warm amber gradient for reserved_window orbs */}
                <radialGradient
                  id={`atlasReservedOrb-${stationId}`}
                  cx="34%"
                  cy="30%"
                  r="72%"
                >
                  <stop offset="0%" stopColor="#fff9eb" stopOpacity="0.92" />
                  <stop offset="30%" stopColor="#e8cc92" stopOpacity="0.96" />
                  <stop offset="76%" stopColor="#ad8742" stopOpacity="0.96" />
                  <stop offset="100%" stopColor="#523b16" stopOpacity="1" />
                </radialGradient>

                <radialGradient
                  id={`atlasNodeHalo-${stationId}`}
                  cx="50%"
                  cy="50%"
                  r="50%"
                >
                  <stop offset="0%" stopColor={accentBrightHex} stopOpacity="0.38" />
                  <stop offset="55%" stopColor={accentHex} stopOpacity="0.14" />
                  <stop offset="100%" stopColor={accentHex} stopOpacity="0" />
                </radialGradient>
              </defs>

              <SkyGridBackdrop />

              <g transform={cameraTransform}>
                {showClusters ? (
                  <ClusterNebulaeLayer clusters={clusters} stationId={stationId} />
                ) : null}

                {/* Shared-track bridge chords */}
                <g>
                  {visibleBridges.map(
                    ({ bridge, key, src, dst, path, hitPath, strokeWidth, baseOpacity }) => {
                      const isEdgeHovered = hoveredEdgeKey === key;
                      const touchesFocus =
                        activeFocusSlug !== null &&
                        (bridge.source === activeFocusSlug ||
                          bridge.target === activeFocusSlug);
                      const matchesFilter = src.matchesFilter && dst.matchesFilter;

                      let opacity = baseOpacity;
                      let stroke = "rgba(186, 204, 224, 0.52)";
                      let width = strokeWidth;

                      if (isEdgeHovered) {
                        opacity = 0.96;
                        stroke = accentBrightHex;
                        width = strokeWidth + 1.4;
                      } else if (touchesFocus) {
                        opacity = 0.86;
                        stroke = accentBrightHex;
                        width = strokeWidth + 0.7;
                      } else if (activeFocusSlug !== null || hoveredEdgeKey !== null) {
                        opacity = 0.055;
                      } else if (hasActiveFilter && !matchesFilter) {
                        opacity = 0.045;
                      }

                      const edgeLabel = `${t("atlas.map.bridgeTooltip", {
                        source: src.playlist.name,
                        target: dst.playlist.name,
                      })} — ${t("atlas.map.sharedTracks", { count: bridge.shared_count })}`;

                      return (
                        <g key={key}>
                          <path
                            d={path}
                            className={styles.bridgeEdge}
                            stroke={stroke}
                            strokeWidth={width}
                            strokeOpacity={opacity}
                            pointerEvents="none"
                          />
                          {hitPath ? (
                            <path
                              d={hitPath}
                              className={styles.bridgeHitArea}
                              aria-label={edgeLabel}
                              onMouseEnter={() => setHoveredEdgeKey(key)}
                              onMouseLeave={() =>
                                setHoveredEdgeKey((prev) => (prev === key ? null : prev))
                              }
                              onClick={(event) => {
                                event.stopPropagation();
                                setHoveredEdgeKey((prev) => (prev === key ? null : key));
                              }}
                            />
                          ) : null}
                        </g>
                      );
                    }
                  )}
                </g>

                {/* Luminous Celestial/Vinyl Playlist Orbs */}
                <g>
                  {layeredNodes.map((node) => {
                    const { playlist, cx, cy, r, lx, ly, lines, anchor, matchesFilter, isHub } =
                      node;
                    const isSelected = playlist.slug === selectedSlug;
                    const isHovered = playlist.slug === hoveredSlug;
                    const isOnAir = onAirSlugs.has(playlist.slug);
                    const isNeighbor = connectedToFocus?.has(playlist.slug) ?? false;
                    const isEdgeEndpoint =
                      hoveredEdgeData !== null &&
                      (hoveredEdgeData.bridge.source === playlist.slug ||
                        hoveredEdgeData.bridge.target === playlist.slug);
                    const isDimmedByFocus =
                      (activeFocusSlug !== null && !isNeighbor) ||
                      (hoveredEdgeData !== null && !isEdgeEndpoint);
                    const isDimmedByFilter = hasActiveFilter && !matchesFilter;

                    const groupOpacity =
                      isSelected || isHovered || isOnAir
                        ? 1
                        : isDimmedByFilter
                          ? 0.14
                          : isDimmedByFocus
                            ? 0.2
                            : 0.96;

                    const isEmphasized =
                      isSelected ||
                      isHovered ||
                      isOnAir ||
                      isEdgeEndpoint ||
                      (activeFocusSlug !== null && isNeighbor);

                    const showLabel =
                      revealAllLabels ||
                      isHub ||
                      isEmphasized ||
                      (hasActiveFilter && matchesFilter);

                    const useGlowFilter = isSelected || isHovered || isOnAir;

                    const ariaText = `${playlist.name}, ${t(
                      `atlas.role.${playlist.rotation_role}`
                    )}, ${t("atlas.timeline.tracksLabel", {
                      count: playlist.track_count,
                    })}${isOnAir ? `, ${t("atlas.map.onAir")}` : ""}`;

                    const specularArc = `M ${(cx - r * 0.56).toFixed(1)} ${(
                      cy -
                      r * 0.28
                    ).toFixed(1)} A ${(r * 0.65).toFixed(1)} ${(r * 0.65).toFixed(
                      1
                    )} 0 0 1 ${(cx + r * 0.22).toFixed(1)} ${(cy - r * 0.62).toFixed(1)}`;

                    return (
                      <g
                        key={playlist.slug}
                        className={`${styles.nodeGroup} ${isSelected || isHovered ? styles.nodeGroupActive : ""}`}
                        style={{ opacity: groupOpacity }}
                        role="button"
                        tabIndex={0}
                        aria-label={ariaText}
                        aria-pressed={isSelected}
                        data-playlist-slug={playlist.slug}
                        data-on-air={isOnAir ? "true" : undefined}
                        onMouseEnter={() => {
                          setHoveredSlug(playlist.slug);
                          setHoveredEdgeKey(null);
                        }}
                        onMouseLeave={() =>
                          setHoveredSlug((prev) => (prev === playlist.slug ? null : prev))
                        }
                        onFocus={() => setHoveredSlug(playlist.slug)}
                        onBlur={() =>
                          setHoveredSlug((prev) => (prev === playlist.slug ? null : prev))
                        }
                        onClick={(event) => {
                          event.stopPropagation();
                          handleNodeSelect(playlist.slug);
                        }}
                        onKeyDown={(event) => handleNodeKeyDown(event, playlist.slug)}
                      >
                        {/* Transparent hit target bridging orb and label above bridge hit-areas */}
                        <circle cx={cx} cy={cy} r={Math.max(17, r + 6)} fill="transparent" />
                        {showLabel ? (
                          <line
                            x1={cx}
                            y1={cy}
                            x2={lx}
                            y2={ly}
                            stroke="transparent"
                            strokeWidth={12}
                          />
                        ) : null}

                        {/* On-air animated sonar beacon */}
                        {isOnAir ? (
                          <>
                            <circle cx={cx} cy={cy} r={r + 3} className={styles.sonarRing} />
                            <circle
                              cx={cx}
                              cy={cy}
                              r={r + 3}
                              className={`${styles.sonarRing} ${styles.sonarRingDelayed}`}
                            />
                          </>
                        ) : null}

                        <g
                          className={styles.nodeOrbBody}
                          filter={useGlowFilter ? `url(#atlasOrbGlow-${stationId})` : undefined}
                        >
                          {/* Soft atmospheric outer aura */}
                          <circle
                            cx={cx}
                            cy={cy}
                            r={isSelected ? r * 2.25 : isHovered ? r * 2.0 : r * 1.55}
                            fill={`url(#atlasNodeHalo-${stationId})`}
                            className={styles.nodeHalo}
                            opacity={isSelected ? 0.96 : isHovered ? 0.85 : 0.42}
                          />

                          {/* Focus-visible ring */}
                          <circle cx={cx} cy={cy} r={r + 6} className={styles.nodeFocusRing} />

                          {/* Selected orbital ring */}
                          {isSelected ? (
                            <circle
                              cx={cx}
                              cy={cy}
                              r={r + 5}
                              fill="none"
                              stroke="#ffffff"
                              strokeWidth="1.9"
                              strokeOpacity="0.92"
                            />
                          ) : null}

                          {/* Role-differentiated multi-layered celestial/vinyl orb */}
                          {playlist.rotation_role === "reserved_window" ? (
                            <g transform={`translate(${cx}, ${cy})`}>
                              <rect
                                x={-(r * 0.92)}
                                y={-(r * 0.92)}
                                width={r * 1.84}
                                height={r * 1.84}
                                rx={3.5}
                                transform="rotate(45)"
                                fill="rgba(215, 187, 134, 0.16)"
                                stroke="#e6cb91"
                                strokeWidth={isSelected || isHovered ? 2.1 : 1.5}
                              />
                              <circle
                                cx={0}
                                cy={0}
                                r={Math.max(5.5, r * 0.62)}
                                fill={`url(#atlasReservedOrb-${stationId})`}
                                stroke="rgba(255, 249, 235, 0.55)"
                                strokeWidth="1"
                              />
                            </g>
                          ) : playlist.rotation_role === "open_only" ? (
                            <>
                              <circle
                                cx={cx}
                                cy={cy}
                                r={r + 3.2}
                                fill="none"
                                stroke="#8cc8ff"
                                strokeWidth="1.4"
                                strokeDasharray="3.5 2.6"
                                strokeOpacity="0.82"
                              />
                              {/* Cardinal orbital ticks */}
                              <line
                                x1={cx}
                                y1={cy - r - 5.2}
                                x2={cx}
                                y2={cy - r - 2.2}
                                stroke="#8cc8ff"
                                strokeWidth="1.2"
                                strokeOpacity="0.72"
                              />
                              <line
                                x1={cx}
                                y1={cy + r + 2.2}
                                x2={cx}
                                y2={cy + r + 5.2}
                                stroke="#8cc8ff"
                                strokeWidth="1.2"
                                strokeOpacity="0.72"
                              />
                              <circle
                                cx={cx}
                                cy={cy}
                                r={r}
                                fill={`url(#atlasOpenOrb-${stationId})`}
                                stroke={
                                  isSelected || isHovered
                                    ? "#ffffff"
                                    : "rgba(219, 238, 255, 0.72)"
                                }
                                strokeWidth={isSelected || isHovered ? 1.9 : 1.1}
                              />
                              <path
                                d={specularArc}
                                fill="none"
                                stroke="rgba(255, 255, 255, 0.34)"
                                strokeWidth="1.4"
                                strokeLinecap="round"
                                pointerEvents="none"
                              />
                            </>
                          ) : (
                            <>
                              {/* Subtle outer orbital rim */}
                              <circle
                                cx={cx}
                                cy={cy}
                                r={r + 2.6}
                                fill="none"
                                stroke={accentBrightHex}
                                strokeWidth="0.9"
                                strokeOpacity={isSelected || isHovered ? 0.72 : 0.3}
                              />
                              {/* Luminous celestial glass sphere */}
                              <circle
                                cx={cx}
                                cy={cy}
                                r={r}
                                fill={`url(#atlasThemedOrb-${stationId})`}
                                stroke={
                                  isSelected || isHovered
                                    ? "#ffffff"
                                    : "rgba(255, 255, 255, 0.45)"
                                }
                                strokeWidth={isSelected || isHovered ? 2 : 1.1}
                              />
                              {/* Subtle vinyl groove contour on larger hubs */}
                              {r >= 13 ? (
                                <circle
                                  cx={cx}
                                  cy={cy}
                                  r={r * 0.72}
                                  fill="none"
                                  stroke="rgba(255, 255, 255, 0.16)"
                                  strokeWidth="0.8"
                                  pointerEvents="none"
                                />
                              ) : null}
                              {/* Crisp top-left specular crescent */}
                              <path
                                d={specularArc}
                                fill="none"
                                stroke="rgba(255, 255, 255, 0.36)"
                                strokeWidth="1.45"
                                strokeLinecap="round"
                                pointerEvents="none"
                              />
                            </>
                          )}

                          {/* Track count inside larger orbs */}
                          {r >= 13.5 ? (
                            <text x={cx} y={cy} className={styles.nodeCountBadge}>
                              {playlist.track_count}
                            </text>
                          ) : null}
                        </g>

                        {/* Progressive multi-line label */}
                        {showLabel ? (
                          <text
                            x={lx}
                            y={ly}
                            textAnchor={anchor}
                            className={`${styles.nodeLabel} ${
                              isEmphasized
                                ? styles.nodeLabelEmphasized
                                : isDimmedByFocus || isDimmedByFilter
                                  ? styles.nodeLabelDimmed
                                  : ""
                            }`}
                          >
                            {lines.map((line, lineIdx) => (
                              <tspan
                                key={lineIdx}
                                x={lx}
                                dy={lineIdx === 0 ? 0 : LABEL_LINE_HEIGHT}
                              >
                                {line}
                              </tspan>
                            ))}
                          </text>
                        ) : null}
                      </g>
                    );
                  })}
                </g>
              </g>
            </svg>

            {/* Floating bridge detail tooltip */}
            {hoveredEdgeData ? (
              <div className={styles.bridgeTooltip} role="status" aria-live="polite">
                <div className={styles.bridgeTooltipHeader}>
                  <span className={styles.bridgeTooltipTitle}>
                    {t("atlas.map.bridgeTooltip", {
                      source: hoveredEdgeData.src.playlist.name,
                      target: hoveredEdgeData.dst.playlist.name,
                    })}
                  </span>
                  <span className={styles.bridgeTooltipMetric}>
                    {t("atlas.map.sharedTracks", {
                      count: hoveredEdgeData.bridge.shared_count,
                    })}
                  </span>
                </div>
                {hoveredEdgeData.bridge.sample_tracks.length > 0 ? (
                  <ul className={styles.bridgeSampleList}>
                    {hoveredEdgeData.bridge.sample_tracks.slice(0, 5).map((track, index) => (
                      <li key={`${track.artist}-${track.title}-${index}`}>
                        <span className={styles.bridgeSampleTrack}>
                          {track.artist} — {track.title}
                        </span>
                        {track.year ? (
                          <span className={styles.bridgeSampleYear}>{track.year}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className={styles.canvasLegendBar}>
            <div className={styles.legendItems}>
              <span className={styles.legendItem}>
                <span className={styles.legendSwatchThemed} aria-hidden="true" />
                {t("atlas.role.themed")}
              </span>
              <span className={styles.legendItem}>
                <span className={styles.legendSwatchOpen} aria-hidden="true" />
                {t("atlas.role.open_only")}
              </span>
              <span className={styles.legendItem}>
                <span className={styles.legendSwatchReserved} aria-hidden="true" />
                {t("atlas.role.reserved_window")}
              </span>
              {onAirSlugs.size > 0 ? (
                <span className={styles.legendItem}>
                  <span className={styles.legendSwatchLive} aria-hidden="true" />
                  {t("atlas.map.onAir")}
                </span>
              ) : null}
            </div>
            <span className={styles.keyboardHint}>{t("atlas.map.keyboardHint")}</span>
          </div>
        </>
      ) : (
        <div className={styles.playlistListWrap}>
          <div className={styles.playlistListSortRow}>
            <span className={styles.vaultMetaNote}>
              {hasActiveFilter
                ? t("atlas.map.matchingCount", {
                    count: matchingCount,
                    total: playlists.length,
                  })
                : t("atlas.vault.resultsCount", { count: playlists.length })}
            </span>
            <div className={styles.sortBar}>
              {(
                [
                  { key: "tracks", label: t("atlas.stats.tracks") },
                  { key: "name", label: t("atlas.inspector.sortTitle") },
                  { key: "bridges", label: t("atlas.stats.bridges") },
                ] as Array<{ key: ListSortKey; label: string }>
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  className={`${styles.sortChip} ${listSort === opt.key ? styles.sortChipActive : ""}`}
                  aria-pressed={listSort === opt.key}
                  onClick={() => setListSort(opt.key)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {hasActiveFilter && matchingCount === 0 ? (
            <div className={styles.emptyState}>{t("atlas.map.noMatches")}</div>
          ) : (
            <ul className={styles.playlistListGrid}>
              {sortedListPlaylists.map(({ playlist, matchesFilter }) => {
                const isSelected = playlist.slug === selectedSlug;
                const isOnAir = onAirSlugs.has(playlist.slug);
                return (
                  <li key={playlist.slug}>
                    <button
                      type="button"
                      className={`${styles.playlistListCard} ${
                        isSelected ? styles.playlistListCardSelected : ""
                      } ${hasActiveFilter && !matchesFilter ? styles.playlistListCardDimmed : ""}`}
                      aria-pressed={isSelected}
                      onClick={() => onSelectPlaylist(isSelected ? null : playlist.slug)}
                    >
                      <div className={styles.playlistListCardTop}>
                        <span className={styles.playlistListCardName}>{playlist.name}</span>
                        <span
                          className={`${styles.roleBadge} ${roleBadgeClass(
                            playlist.rotation_role
                          )}`}
                        >
                          {t(`atlas.role.${playlist.rotation_role}`)}
                        </span>
                      </div>
                      <div className={styles.playlistListCardMeta}>
                        {isOnAir ? (
                          <span className={styles.onAirBadge}>
                            <span className={styles.onAirDot} aria-hidden="true" />
                            {t("atlas.map.onAir")}
                          </span>
                        ) : null}
                        <span>
                          {t("atlas.timeline.tracksLabel", { count: playlist.track_count })}
                        </span>
                        <span>·</span>
                        <span>{formatYearSpan(playlist.min_year, playlist.max_year)}</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
