"use client";

import Link from "next/link";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { SiteHeader } from "@/components/SiteHeader";
import {
  SonicAtlasConstellation,
  type AtlasQuickLens,
} from "@/components/SonicAtlasConstellation";
import {
  SonicAtlasInspector,
  type DrawerEntry,
} from "@/components/SonicAtlasInspector";
import { SonicAtlasSpotlight } from "@/components/SonicAtlasSpotlight";
import { SonicAtlasTimeline } from "@/components/SonicAtlasTimeline";
import { SonicAtlasVault } from "@/components/SonicAtlasVault";
import { useI18n } from "@/lib/i18n";
import { STATIONS } from "@/lib/stations";
import type {
  ArtistDetailPayload,
  AtlasArtistEntry,
  AtlasErrorCode,
  PlaylistDetailPayload,
  StationAtlasPayload,
  StationVaultPayload,
} from "@/types/atlas";
import type {
  ScheduleSegment,
  StationId,
  StationNowPlaying,
  StationScheduleDay,
} from "@/types/radio";
import styles from "./SonicAtlas.module.css";

interface SonicAtlasPageProps {
  initialStation: StationId;
  initialAtlas: StationAtlasPayload | null;
  initialErrorCode: AtlasErrorCode | null;
}

function formatEraSpan(minYear: number | null, maxYear: number | null): string {
  if (minYear && maxYear) {
    return minYear === maxYear ? String(minYear) : `${minYear}–${maxYear}`;
  }
  if (minYear) return `${minYear}–`;
  if (maxYear) return `–${maxYear}`;
  return "—";
}

function normalizeText(value: string | undefined | null): string {
  return (value ?? "").trim().toLowerCase();
}

export function SonicAtlasPage({
  initialStation,
  initialAtlas,
  initialErrorCode,
}: SonicAtlasPageProps) {
  const { t, locale } = useI18n();

  const [activeStation, setActiveStation] = useState<StationId>(initialStation);
  const [atlas, setAtlas] = useState<StationAtlasPayload | null>(initialAtlas);
  const [errorCode, setErrorCode] = useState<AtlasErrorCode | null>(initialErrorCode);
  const [isLoadingAtlas, setIsLoadingAtlas] = useState(false);

  const [vaultArtists, setVaultArtists] = useState<AtlasArtistEntry[] | null>(
    () => initialAtlas?.artists ?? null
  );
  const [vaultLoading, setVaultLoading] = useState(false);

  const [spotlightQuery, setSpotlightQuery] = useState("");
  const deferredSpotlightQuery = useDeferredValue(spotlightQuery);
  const [selectedDecades, setSelectedDecades] = useState<number[]>([]);
  const [activeLens, setActiveLens] = useState<AtlasQuickLens>("all");
  const [drawerStack, setDrawerStack] = useState<DrawerEntry[]>([]);

  const [playlistDetail, setPlaylistDetail] = useState<PlaylistDetailPayload | null>(null);
  const [playlistDetailLoading, setPlaylistDetailLoading] = useState(false);
  const [playlistDetailError, setPlaylistDetailError] = useState(false);

  const [artistDetail, setArtistDetail] = useState<ArtistDetailPayload | null>(null);
  const [artistDetailLoading, setArtistDetailLoading] = useState(false);
  const [artistDetailError, setArtistDetailError] = useState(false);

  const [scheduleSegments, setScheduleSegments] = useState<ScheduleSegment[]>([]);
  const [nowPlaying, setNowPlaying] = useState<{
    artist?: string;
    title?: string;
  } | null>(null);

  const atlasCacheRef = useRef<Map<StationId, StationAtlasPayload>>(new Map());
  const vaultCacheRef = useRef<Map<StationId, AtlasArtistEntry[]>>(new Map());
  const detailCacheRef = useRef<Map<string, PlaylistDetailPayload>>(new Map());
  const artistCacheRef = useRef<Map<string, ArtistDetailPayload>>(new Map());
  const scheduleCacheRef = useRef<Map<StationId, ScheduleSegment[]>>(new Map());
  const activeStationRef = useRef<StationId>(initialStation);
  const workspaceRef = useRef<HTMLDivElement | null>(null);

  if (initialAtlas && !atlasCacheRef.current.has(initialStation)) {
    atlasCacheRef.current.set(initialStation, initialAtlas);
    if (initialAtlas.artists && initialAtlas.artists.length > 0) {
      vaultCacheRef.current.set(initialStation, initialAtlas.artists);
    }
  }

  // Sync only when Next.js route props genuinely change externally
  useEffect(() => {
    const stationChangedExternally = initialStation !== activeStationRef.current;
    if (stationChangedExternally) {
      activeStationRef.current = initialStation;
      setActiveStation(initialStation);
      setSpotlightQuery("");
      setSelectedDecades([]);
      setActiveLens("all");
      setDrawerStack([]);
      setPlaylistDetail(null);
      setArtistDetail(null);
    }

    if (initialAtlas) {
      atlasCacheRef.current.set(initialStation, initialAtlas);
      if (initialAtlas.artists && initialAtlas.artists.length > 0) {
        vaultCacheRef.current.set(initialStation, initialAtlas.artists);
      }
      if (stationChangedExternally || !atlas) {
        setAtlas(initialAtlas);
        setVaultArtists(
          vaultCacheRef.current.get(initialStation) ?? initialAtlas.artists ?? null
        );
        setErrorCode(null);
        setIsLoadingAtlas(false);
      }
    } else if (stationChangedExternally) {
      if (atlasCacheRef.current.has(initialStation)) {
        setAtlas(atlasCacheRef.current.get(initialStation)!);
        setVaultArtists(vaultCacheRef.current.get(initialStation) ?? null);
        setErrorCode(null);
        setIsLoadingAtlas(false);
      } else {
        setAtlas(null);
        setVaultArtists(null);
        setErrorCode(initialErrorCode);
      }
    }
  }, [initialStation, initialAtlas, initialErrorCode]);

  const fetchStationAtlas = useCallback(
    async (station: StationId, forceReload = false) => {
      if (!forceReload && atlasCacheRef.current.has(station)) {
        const cached = atlasCacheRef.current.get(station)!;
        setAtlas(cached);
        setVaultArtists(vaultCacheRef.current.get(station) ?? cached.artists ?? null);
        setErrorCode(null);
        setIsLoadingAtlas(false);
        return;
      }

      setIsLoadingAtlas(true);
      setErrorCode(null);

      try {
        const response = await fetch(`/api/atlas/${station}`, {
          cache: forceReload ? "no-store" : "default",
        });

        if (activeStationRef.current !== station) return;

        if (!response.ok) {
          let code: AtlasErrorCode = "unavailable";
          try {
            const body = (await response.json()) as { code?: string };
            if (body.code === "unconfigured") code = "unconfigured";
          } catch {
            // Keep default unavailable code
          }
          setAtlas(null);
          setVaultArtists(null);
          setErrorCode(code);
          return;
        }

        const payload = (await response.json()) as StationAtlasPayload;
        if (activeStationRef.current !== station) return;

        atlasCacheRef.current.set(station, payload);
        if (payload.artists && payload.artists.length > 0) {
          vaultCacheRef.current.set(station, payload.artists);
        }
        setAtlas(payload);
        setVaultArtists(vaultCacheRef.current.get(station) ?? payload.artists ?? null);
        setErrorCode(null);
      } catch {
        if (activeStationRef.current !== station) return;
        setAtlas(null);
        setVaultArtists(null);
        setErrorCode("unavailable");
      } finally {
        if (activeStationRef.current === station) {
          setIsLoadingAtlas(false);
        }
      }
    },
    []
  );

  // Background prefetch of the *other* station's slim core atlas (idle + hover)
  const prefetchStationAtlas = useCallback((station: StationId) => {
    if (atlasCacheRef.current.has(station)) return;
    void fetch(`/api/atlas/${station}`)
      .then((res) => (res.ok ? (res.json() as Promise<StationAtlasPayload>) : null))
      .then((payload) => {
        if (payload && !atlasCacheRef.current.has(station)) {
          atlasCacheRef.current.set(station, payload);
        }
      })
      .catch(() => {
        // Silent background prefetch failure
      });
  }, []);

  useEffect(() => {
    if (!atlas) return;
    const otherStation: StationId =
      activeStation === "neuralcast" ? "neuralforge" : "neuralcast";
    if (atlasCacheRef.current.has(otherStation)) return;

    const timer = window.setTimeout(() => {
      prefetchStationAtlas(otherStation);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [activeStation, atlas, prefetchStationAtlas]);

  // Lazy-fetch full Vault payload after first paint (cached per station)
  useEffect(() => {
    if (!atlas) return;
    let cancelled = false;

    if (vaultCacheRef.current.has(activeStation)) {
      setVaultArtists(vaultCacheRef.current.get(activeStation)!);
      setVaultLoading(false);
      return;
    }

    setVaultArtists(null);
    setVaultLoading(true);

    (async () => {
      try {
        const res = await fetch(`/api/atlas/${activeStation}/vault`);
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as StationVaultPayload;
        if (cancelled) return;
        const list = Array.isArray(data.artists) ? data.artists : [];
        vaultCacheRef.current.set(activeStation, list);
        if (activeStationRef.current === activeStation) {
          setVaultArtists(list);
        }
      } catch {
        // Degrade gracefully to slim top_artists
      } finally {
        if (!cancelled && activeStationRef.current === activeStation) {
          setVaultLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeStation, atlas]);

  // 0 ms station switch using client cache + shallow URL sync without SSR reload
  const handleStationSwitch = (nextStation: StationId) => {
    if (nextStation === activeStation && atlas) return;
    activeStationRef.current = nextStation;
    setActiveStation(nextStation);
    setSpotlightQuery("");
    setSelectedDecades([]);
    setActiveLens("all");
    setDrawerStack([]);
    setPlaylistDetail(null);
    setArtistDetail(null);

    if (typeof window !== "undefined") {
      try {
        window.history.replaceState(null, "", `/explore?station=${nextStation}`);
      } catch {
        // Ignore history restriction
      }
    }

    void fetchStationAtlas(nextStation);
  };

  // Best-effort fetch of today's schedule once per station
  useEffect(() => {
    let cancelled = false;

    if (scheduleCacheRef.current.has(activeStation)) {
      setScheduleSegments(scheduleCacheRef.current.get(activeStation)!);
      return;
    }

    setScheduleSegments([]);

    (async () => {
      try {
        const res = await fetch(`/api/schedule/${activeStation}`, { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as StationScheduleDay;
        if (cancelled) return;
        const segments = Array.isArray(data.segments) ? data.segments : [];
        scheduleCacheRef.current.set(activeStation, segments);
        setScheduleSegments(segments);
      } catch {
        // Schedule enrichment is optional
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeStation]);

  // Lightweight fetch of /api/nowplaying/${station} for live "On air now" pulse
  useEffect(() => {
    let cancelled = false;
    setNowPlaying(null);

    (async () => {
      try {
        const res = await fetch(`/api/nowplaying/${activeStation}`, { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as StationNowPlaying & {
          nowPlaying?: { artist?: string; title?: string };
        };
        if (cancelled) return;
        const artist = data.artist ?? data.nowPlaying?.artist;
        const title = data.title ?? data.nowPlaying?.title;
        if (artist || title) {
          setNowPlaying({ artist, title });
        }
      } catch {
        // Live metadata is optional; degrade silently
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeStation]);

  const currentDrawer = drawerStack[drawerStack.length - 1] ?? null;

  // On-demand playlist detail fetch with client cache
  const loadPlaylistDetail = useCallback(
    async (station: StationId, slug: string, forceReload = false) => {
      const cacheKey = `${station}:${slug}`;
      if (!forceReload && detailCacheRef.current.has(cacheKey)) {
        setPlaylistDetail(detailCacheRef.current.get(cacheKey)!);
        setPlaylistDetailLoading(false);
        setPlaylistDetailError(false);
        return;
      }

      setPlaylistDetailLoading(true);
      setPlaylistDetailError(false);
      setPlaylistDetail(null);

      try {
        const res = await fetch(
          `/api/atlas/${station}/playlist/${encodeURIComponent(slug)}`,
          { cache: forceReload ? "no-store" : "default" }
        );
        if (!res.ok) throw new Error("Playlist detail unavailable");
        const payload = (await res.json()) as PlaylistDetailPayload;
        detailCacheRef.current.set(cacheKey, payload);
        if (activeStationRef.current === station) {
          setPlaylistDetail(payload);
          setPlaylistDetailError(false);
        }
      } catch {
        if (activeStationRef.current === station) {
          setPlaylistDetailError(true);
        }
      } finally {
        if (activeStationRef.current === station) {
          setPlaylistDetailLoading(false);
        }
      }
    },
    []
  );

  // On-demand artist detail fetch (or instant lookup from cached vault!)
  const loadArtistDetail = useCallback(
    async (station: StationId, slug: string, forceReload = false) => {
      const cacheKey = `${station}:${slug}`;
      if (!forceReload && artistCacheRef.current.has(cacheKey)) {
        setArtistDetail(artistCacheRef.current.get(cacheKey)!);
        setArtistDetailLoading(false);
        setArtistDetailError(false);
        return;
      }

      setArtistDetailLoading(true);
      setArtistDetailError(false);
      setArtistDetail(null);

      try {
        const res = await fetch(
          `/api/atlas/${station}/artist/${encodeURIComponent(slug)}`,
          { cache: forceReload ? "no-store" : "default" }
        );
        if (!res.ok) throw new Error("Artist detail unavailable");
        const payload = (await res.json()) as ArtistDetailPayload;
        artistCacheRef.current.set(cacheKey, payload);
        if (activeStationRef.current === station) {
          setArtistDetail(payload);
          setArtistDetailError(false);
        }
      } catch {
        if (activeStationRef.current === station) {
          setArtistDetailError(true);
        }
      } finally {
        if (activeStationRef.current === station) {
          setArtistDetailLoading(false);
        }
      }
    },
    []
  );

  const vaultArtistMatch = useMemo(() => {
    if (currentDrawer?.kind !== "artist" || !vaultArtists) return null;
    return vaultArtists.find((a) => a.slug === currentDrawer.slug) ?? null;
  }, [currentDrawer, vaultArtists]);

  useEffect(() => {
    if (!currentDrawer) {
      setPlaylistDetail(null);
      setArtistDetail(null);
      setPlaylistDetailLoading(false);
      setArtistDetailLoading(false);
      return;
    }

    if (currentDrawer.kind === "playlist") {
      void loadPlaylistDetail(activeStation, currentDrawer.slug);
    } else if (currentDrawer.kind === "artist") {
      void loadArtistDetail(activeStation, currentDrawer.slug);
    }
  }, [activeStation, currentDrawer, loadArtistDetail, loadPlaylistDetail]);

  // Match live "On Air Now" track against vault or playlist top_artists
  const onAirSlugs = useMemo<ReadonlySet<string>>(() => {
    const out = new Set<string>();
    if (!atlas || !nowPlaying) return out;
    const liveArtist = normalizeText(nowPlaying.artist);
    const liveTitle = normalizeText(nowPlaying.title);
    if (!liveArtist && !liveTitle) return out;

    if (vaultArtists) {
      // 1. Exact recording match (artist + title)
      if (liveArtist && liveTitle) {
        for (const artist of vaultArtists) {
          if (normalizeText(artist.name) === liveArtist) {
            for (const track of artist.tracks) {
              if (normalizeText(track.title) === liveTitle) {
                for (const slug of track.playlists) out.add(slug);
              }
            }
          }
        }
      }
      // 2. Fallback: artist match
      if (out.size === 0 && liveArtist) {
        const matched = vaultArtists.find((a) => normalizeText(a.name) === liveArtist);
        if (matched) {
          for (const slug of matched.playlists) out.add(slug);
        }
      }
    }

    // 3. Fallback before vault loads: match top_artists across playlists
    if (out.size === 0 && liveArtist) {
      for (const pl of atlas.playlists) {
        if (pl.top_artists.some((a) => normalizeText(a.name) === liveArtist)) {
          out.add(pl.slug);
        }
      }
    }

    return out;
  }, [atlas, nowPlaying, vaultArtists]);

  // Live Spotlight Search highlighting on the Constellation Map
  const searchMatchedSlugs = useMemo<ReadonlySet<string> | null>(() => {
    const q = deferredSpotlightQuery.trim().toLowerCase();
    if (!q || !atlas) return null;

    const matched = new Set<string>();
    for (const pl of atlas.playlists) {
      if (
        pl.name.toLowerCase().includes(q) ||
        pl.description.toLowerCase().includes(q) ||
        pl.top_artists.some((a) => a.name.toLowerCase().includes(q))
      ) {
        matched.add(pl.slug);
      }
    }

    if (vaultArtists) {
      for (const artist of vaultArtists) {
        if (artist.name.toLowerCase().includes(q)) {
          for (const slug of artist.playlists) matched.add(slug);
          continue;
        }
        for (const track of artist.tracks) {
          if (
            track.title.toLowerCase().includes(q) ||
            track.album.toLowerCase().includes(q)
          ) {
            for (const slug of track.playlists) matched.add(slug);
          }
        }
      }
    } else {
      for (const artist of atlas.top_artists) {
        if (artist.name.toLowerCase().includes(q)) {
          for (const slug of artist.playlists) matched.add(slug);
        }
      }
    }

    for (const ep of atlas.episodes) {
      if (
        ep.title.toLowerCase().includes(q) ||
        ep.matched_artists.some((a) => a.toLowerCase().includes(q))
      ) {
        for (const slug of ep.playlist_slugs) matched.add(slug);
      }
    }

    return matched;
  }, [atlas, deferredSpotlightQuery, vaultArtists]);

  // When an Artist Dossier is open in the unified drawer, highlight their spanned playlists on the map!
  const highlightedArtistPlaylists = useMemo<ReadonlySet<string> | null>(() => {
    if (currentDrawer?.kind !== "artist") return null;
    const targetArtist = artistDetail?.artist ?? vaultArtistMatch;
    if (!targetArtist || targetArtist.playlists.length === 0) return null;
    return new Set(targetArtist.playlists);
  }, [artistDetail?.artist, currentDrawer?.kind, vaultArtistMatch]);

  const stationMeta = useMemo(
    () => STATIONS.find((s) => s.id === activeStation) ?? STATIONS[0],
    [activeStation]
  );

  const numberFormatter = useMemo(() => new Intl.NumberFormat(locale), [locale]);

  const openPlaylistInDrawer = useCallback(
    (slug: string | null, scrollToWorkspace = false) => {
      if (!slug) {
        setDrawerStack([]);
        return;
      }
      const pl = atlas?.playlists.find((p) => p.slug === slug);
      const label = pl?.name ?? slug;
      setDrawerStack((prev) => {
        const top = prev[prev.length - 1];
        if (top?.kind === "playlist" && top.slug === slug) return prev;
        return [...prev, { kind: "playlist", slug, label }];
      });
      if (scrollToWorkspace) {
        workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [atlas?.playlists]
  );

  const openArtistInDrawer = useCallback(
    (slug: string, name: string, scrollToWorkspace = false) => {
      setDrawerStack((prev) => {
        const top = prev[prev.length - 1];
        if (top?.kind === "artist" && top.slug === slug) return prev;
        return [...prev, { kind: "artist", slug, label: name }];
      });
      if (scrollToWorkspace) {
        workspaceRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    []
  );

  const handleToggleDecade = (decade: number) => {
    setSelectedDecades((prev) =>
      prev.includes(decade) ? prev.filter((item) => item !== decade) : [...prev, decade]
    );
  };

  const selectedPlaylistSlug =
    currentDrawer?.kind === "playlist" ? currentDrawer.slug : null;
  const selectedArtistSlug =
    currentDrawer?.kind === "artist" ? currentDrawer.slug : null;

  const stationClass =
    activeStation === "neuralforge" ? styles.stationNeuralforge : styles.stationNeuralcast;

  return (
    <div className="appShell">
      <SiteHeader exploreStation={activeStation} />
      <main className={`${styles.page} ${stationClass}`}>
        {/* Compact 1-Row Editorial Hero + Spotlight Search + Inline Stat Pills */}
        <section className={styles.hero} aria-labelledby="atlas-page-heading">
          <div className={styles.heroBar}>
            <div className={styles.heroIdentity}>
              <div className={styles.eyebrowRow}>
                <p className={styles.eyebrow}>{t("atlas.eyebrow")}</p>
                {onAirSlugs.size > 0 && nowPlaying?.artist ? (
                  <span className={styles.onAirBadge}>
                    <span className={styles.onAirDot} aria-hidden="true" />
                    {t("atlas.drawer.onAirNow")}: {nowPlaying.artist}
                  </span>
                ) : null}
              </div>
              <h1 id="atlas-page-heading">{t("atlas.title")}</h1>
            </div>

            <div className={styles.heroRightCluster}>
              <nav
                className={styles.stationSwitcher}
                aria-label={t("atlas.stationSwitcherAria")}
              >
                {STATIONS.map((item) => {
                  const isActive = item.id === activeStation;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`${styles.stationTab} ${isActive ? styles.stationTabActive : ""}`}
                      aria-pressed={isActive}
                      aria-label={t("atlas.switchToStation", { station: item.name })}
                      onMouseEnter={() => prefetchStationAtlas(item.id)}
                      onFocus={() => prefetchStationAtlas(item.id)}
                      onClick={() => handleStationSwitch(item.id)}
                    >
                      <img
                        src={item.artworkImage}
                        alt=""
                        width={24}
                        height={24}
                        className={styles.stationTabThumb}
                      />
                      <span>{item.name}</span>
                      <span
                        className={`${styles.stationDot} ${
                          item.id === "neuralforge"
                            ? styles.stationDotNeuralforge
                            : styles.stationDotNeuralcast
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>

          {isLoadingAtlas ? (
            <div className={styles.loadingBar} role="status" aria-live="polite">
              <span className={styles.loadingDot} aria-hidden="true" />
              <span>{t("atlas.loading")}</span>
            </div>
          ) : null}

          {atlas ? (
            <div className={styles.heroBottomRow}>
              <SonicAtlasSpotlight
                station={activeStation}
                playlists={atlas.playlists}
                topArtists={atlas.top_artists ?? []}
                vaultArtists={vaultArtists}
                vaultLoading={vaultLoading}
                episodes={atlas.episodes}
                query={spotlightQuery}
                onQueryChange={setSpotlightQuery}
                matchedPlaylistCount={searchMatchedSlugs ? searchMatchedSlugs.size : 0}
                onSelectPlaylist={(slug) => openPlaylistInDrawer(slug)}
                onSelectArtist={(slug, name) => openArtistInDrawer(slug, name)}
              />

              <div className={styles.statPills}>
                <span className={styles.statPill}>
                  <span className={styles.statPillValue}>
                    {numberFormatter.format(atlas.stats.unique_tracks)}
                  </span>
                  <span className={styles.statPillLabel}>{t("atlas.stats.tracks")}</span>
                </span>
                <span className={styles.statPill}>
                  <span className={styles.statPillValue}>
                    {numberFormatter.format(atlas.stats.unique_artists)}
                  </span>
                  <span className={styles.statPillLabel}>{t("atlas.stats.artists")}</span>
                </span>
                <span className={styles.statPill}>
                  <span className={styles.statPillValue}>
                    {numberFormatter.format(atlas.stats.playlist_count)}
                  </span>
                  <span className={styles.statPillLabel}>{t("atlas.stats.playlists")}</span>
                </span>
                <span className={styles.statPill}>
                  <span className={styles.statPillValue}>
                    {formatEraSpan(atlas.stats.min_year, atlas.stats.max_year)}
                  </span>
                  <span className={styles.statPillLabel}>{t("atlas.stats.eraSpan")}</span>
                </span>
                <span className={styles.statPill}>
                  <span className={styles.statPillValue}>
                    {numberFormatter.format(atlas.stats.bridge_count)}
                  </span>
                  <span className={styles.statPillLabel}>{t("atlas.stats.bridges")}</span>
                </span>
                {atlas.stats.episode_count > 0 ? (
                  <span className={styles.statPill}>
                    <span className={styles.statPillValue}>
                      {numberFormatter.format(atlas.stats.episode_count)}
                    </span>
                    <span className={styles.statPillLabel}>
                      {t("atlas.stats.episodes")}
                    </span>
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>

        {/* Degraded / Error State */}
        {!atlas && !isLoadingAtlas ? (
          <section className={styles.statusBanner} role="alert">
            <div className={styles.statusBannerCopy}>
              <h2>{t("atlas.errorTitle")}</h2>
              <p>
                {errorCode === "unconfigured"
                  ? t("atlas.errorUnconfigured")
                  : t("atlas.errorUnavailable")}
              </p>
            </div>
            <div className={styles.toolbarControls}>
              <button
                type="button"
                className={styles.retryButton}
                onClick={() => void fetchStationAtlas(activeStation, true)}
              >
                {t("atlas.retry")}
              </button>
              <Link href="/" className={styles.backButton}>
                {t("atlas.listenLive")} →
              </Link>
            </div>
          </section>
        ) : null}

        {/* Unified Observatory Workspace (Constellation + Collapsed Era Ribbon + Sticky Detail Drawer) */}
        {atlas ? (
          <>
            <div
              ref={workspaceRef}
              className={`${styles.atlasWorkspace} ${
                currentDrawer ? styles.atlasWorkspaceWithDrawer : ""
              }`}
            >
              <div className={styles.mapDeckColumn}>
                <SonicAtlasConstellation
                  stationId={activeStation}
                  stationName={atlas.station_name}
                  playlists={atlas.playlists}
                  bridges={atlas.bridges}
                  clusters={atlas.clusters ?? []}
                  selectedSlug={selectedPlaylistSlug}
                  highlightedArtistPlaylists={highlightedArtistPlaylists}
                  searchMatchedSlugs={searchMatchedSlugs}
                  onAirSlugs={onAirSlugs}
                  selectedDecades={selectedDecades}
                  activeLens={activeLens}
                  onLensChange={setActiveLens}
                  onSelectPlaylist={(slug) => openPlaylistInDrawer(slug)}
                />

                <SonicAtlasTimeline
                  decades={atlas.decades}
                  selectedDecades={selectedDecades}
                  onToggleDecade={handleToggleDecade}
                  onClearDecades={() => setSelectedDecades([])}
                  onSelectPlaylist={(slug) => openPlaylistInDrawer(slug)}
                />
              </div>

              {currentDrawer ? (
                <SonicAtlasInspector
                  station={activeStation}
                  stationTimeZone={stationMeta.timeZone}
                  drawerStack={drawerStack}
                  allPlaylists={atlas.playlists}
                  bridges={atlas.bridges}
                  episodes={atlas.episodes}
                  scheduleSegments={scheduleSegments}
                  onAirSlugs={onAirSlugs}
                  playlistDetail={
                    playlistDetail &&
                    currentDrawer.kind === "playlist" &&
                    playlistDetail.playlist.slug === currentDrawer.slug
                      ? playlistDetail
                      : null
                  }
                  playlistDetailLoading={playlistDetailLoading}
                  playlistDetailError={playlistDetailError}
                  onRetryPlaylistDetail={() => {
                    if (currentDrawer.kind === "playlist") {
                      void loadPlaylistDetail(activeStation, currentDrawer.slug, true);
                    }
                  }}
                  artistEntry={vaultArtistMatch}
                  artistDetail={
                    artistDetail &&
                    currentDrawer.kind === "artist" &&
                    artistDetail.artist.slug === currentDrawer.slug
                      ? artistDetail
                      : null
                  }
                  artistLoading={artistDetailLoading}
                  artistError={artistDetailError}
                  onRetryArtistDetail={() => {
                    if (currentDrawer.kind === "artist") {
                      void loadArtistDetail(activeStation, currentDrawer.slug, true);
                    }
                  }}
                  onBack={() => setDrawerStack((prev) => prev.slice(0, -1))}
                  onJumpToCrumb={(idx) =>
                    setDrawerStack((prev) => prev.slice(0, idx + 1))
                  }
                  onClose={() => setDrawerStack([])}
                  onOpenPlaylist={(slug) => openPlaylistInDrawer(slug)}
                  onOpenArtist={(slug, name) => openArtistInDrawer(slug, name)}
                />
              ) : null}
            </div>

            {/* Full Browsable Station Vault Directory */}
            <SonicAtlasVault
              topArtists={atlas.top_artists ?? []}
              vaultArtists={vaultArtists}
              vaultLoading={vaultLoading}
              playlists={atlas.playlists}
              selectedDecades={selectedDecades}
              selectedArtistSlug={selectedArtistSlug}
              onSelectArtist={(slug, name) => openArtistInDrawer(slug, name, true)}
              onSelectPlaylist={(slug) => openPlaylistInDrawer(slug, true)}
            />
          </>
        ) : null}
      </main>
    </div>
  );
}
