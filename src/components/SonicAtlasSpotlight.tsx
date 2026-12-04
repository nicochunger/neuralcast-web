"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { formatEpisodeNumber } from "@/lib/episodes";
import { useI18n } from "@/lib/i18n";
import type {
  AtlasArtistEntry,
  AtlasArtistSummary,
  AtlasEpisodeRef,
  AtlasPlaylistNode,
} from "@/types/atlas";
import type { StationId } from "@/types/radio";
import styles from "./SonicAtlas.module.css";

interface SonicAtlasSpotlightProps {
  station: StationId;
  playlists: AtlasPlaylistNode[];
  topArtists: AtlasArtistSummary[];
  vaultArtists: AtlasArtistEntry[] | null;
  vaultLoading: boolean;
  episodes: AtlasEpisodeRef[];
  query: string;
  onQueryChange: (value: string) => void;
  matchedPlaylistCount: number;
  onSelectPlaylist: (slug: string) => void;
  onSelectArtist: (slug: string, name: string) => void;
}

interface IndexedPlaylist {
  node: AtlasPlaylistNode;
  haystack: string;
}

interface IndexedArtist {
  slug: string;
  name: string;
  trackCount: number;
  playlists: string[];
  haystack: string;
}

interface IndexedTrack {
  artist: string;
  artistSlug: string;
  title: string;
  album: string;
  year: number | null;
  playlists: string[];
  haystack: string;
}

interface IndexedEpisode {
  ep: AtlasEpisodeRef;
  haystack: string;
}

export function SonicAtlasSpotlight({
  station,
  playlists,
  topArtists,
  vaultArtists,
  vaultLoading,
  episodes,
  query,
  onQueryChange,
  matchedPlaylistCount,
  onSelectPlaylist,
  onSelectArtist,
}: SonicAtlasSpotlightProps) {
  const { t } = useI18n();
  const [isOpen, setIsOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const deferredQuery = useDeferredValue(query);
  const normalizedQuery = deferredQuery.trim().toLowerCase();

  // Keyboard shortcut: press "/" outside inputs to focus Spotlight; Escape clears/closes
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const target = event.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase();
        const editable =
          tag === "input" ||
          tag === "textarea" ||
          tag === "select" ||
          target?.isContentEditable;
        if (!editable) {
          event.preventDefault();
          inputRef.current?.focus();
          setIsOpen(true);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, []);

  const playlistNameBySlug = useMemo(() => {
    const map = new Map<string, string>();
    for (const pl of playlists) map.set(pl.slug, pl.name);
    return map;
  }, [playlists]);

  const indexedPlaylists = useMemo<IndexedPlaylist[]>(
    () =>
      playlists.map((node) => ({
        node,
        haystack: `${node.name} ${node.description} ${node.top_artists.map((a) => a.name).join(" ")}`.toLowerCase(),
      })),
    [playlists]
  );

  const indexedArtists = useMemo<IndexedArtist[]>(() => {
    if (vaultArtists) {
      return vaultArtists.map((artist) => ({
        slug: artist.slug,
        name: artist.name,
        trackCount: artist.track_count,
        playlists: artist.playlists,
        haystack: `${artist.name} ${artist.playlists.map((s) => playlistNameBySlug.get(s) ?? s).join(" ")}`.toLowerCase(),
      }));
    }
    return topArtists.map((artist) => ({
      slug: artist.slug,
      name: artist.name,
      trackCount: artist.track_count,
      playlists: artist.playlists,
      haystack: `${artist.name} ${artist.playlists.map((s) => playlistNameBySlug.get(s) ?? s).join(" ")}`.toLowerCase(),
    }));
  }, [playlistNameBySlug, topArtists, vaultArtists]);

  const indexedTracks = useMemo<IndexedTrack[]>(() => {
    if (!vaultArtists) return [];
    const out: IndexedTrack[] = [];
    for (const artist of vaultArtists) {
      for (const track of artist.tracks) {
        out.push({
          artist: track.artist,
          artistSlug: artist.slug,
          title: track.title,
          album: track.album,
          year: track.year,
          playlists: track.playlists,
          haystack: `${track.title} ${track.artist} ${track.album}`.toLowerCase(),
        });
      }
    }
    return out;
  }, [vaultArtists]);

  const indexedEpisodes = useMemo<IndexedEpisode[]>(
    () =>
      episodes.map((ep) => ({
        ep,
        haystack: `${ep.title} ${ep.description} ${ep.matched_artists.join(" ")}`.toLowerCase(),
      })),
    [episodes]
  );

  const results = useMemo(() => {
    if (!normalizedQuery) {
      return { playlists: [], artists: [], tracks: [], episodes: [] };
    }

    const matchedPlaylists = indexedPlaylists
      .filter((item) => item.haystack.includes(normalizedQuery))
      .slice(0, 5)
      .map((item) => item.node);

    const matchedArtists = indexedArtists
      .filter((item) => item.haystack.includes(normalizedQuery))
      .slice(0, 6);

    const matchedTracks = indexedTracks
      .filter((item) => item.haystack.includes(normalizedQuery))
      .slice(0, 6);

    const matchedEpisodes = indexedEpisodes
      .filter((item) => item.haystack.includes(normalizedQuery))
      .slice(0, 3)
      .map((item) => item.ep);

    return {
      playlists: matchedPlaylists,
      artists: matchedArtists,
      tracks: matchedTracks,
      episodes: matchedEpisodes,
    };
  }, [indexedArtists, indexedEpisodes, indexedPlaylists, indexedTracks, normalizedQuery]);

  const totalShown =
    results.playlists.length +
    results.artists.length +
    results.tracks.length +
    results.episodes.length;

  const showDropdown = isOpen && normalizedQuery.length > 0;

  return (
    <div className={styles.spotlightWrap} ref={wrapRef}>
      <div className={styles.spotlightField}>
        <svg
          className={styles.spotlightIcon}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" strokeLinecap="round" />
        </svg>

        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(event) => {
            onQueryChange(event.target.value);
            setIsOpen(true);
          }}
          onFocus={() => {
            if (query.trim().length > 0) setIsOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              if (query) {
                onQueryChange("");
              } else {
                setIsOpen(false);
                inputRef.current?.blur();
              }
            }
          }}
          placeholder={t("atlas.search.placeholder")}
          aria-label={t("atlas.search.placeholder")}
          aria-expanded={showDropdown}
          aria-controls="atlas-spotlight-results"
          data-spotlight-input="true"
          className={styles.spotlightInput}
        />

        <div className={styles.spotlightRightSlot}>
          {query ? (
            <button
              type="button"
              className={styles.spotlightClear}
              onClick={() => {
                onQueryChange("");
                setIsOpen(false);
                inputRef.current?.focus();
              }}
              aria-label={t("atlas.search.clear")}
              title={t("atlas.search.clear")}
            >
              ×
            </button>
          ) : (
            <kbd className={styles.shortcutKbd} title={t("atlas.search.shortcutHint")}>
              /
            </kbd>
          )}
        </div>
      </div>

      {showDropdown ? (
        <div
          id="atlas-spotlight-results"
          className={styles.spotlightDropdown}
          role="region"
          aria-label={t("atlas.search.placeholder")}
          data-spotlight-dropdown="true"
        >
          <div className={styles.spotlightStatusRow}>
            <span>
              {matchedPlaylistCount > 0
                ? t("atlas.search.matchesOnMap", { count: matchedPlaylistCount })
                : t("atlas.search.noMatches")}
            </span>
            {vaultLoading && !vaultArtists ? (
              <span>{t("atlas.search.loadingVault")}</span>
            ) : null}
          </div>

          {totalShown === 0 ? (
            <div className={styles.emptyState}>{t("atlas.search.noMatches")}</div>
          ) : (
            <>
              {results.playlists.length > 0 ? (
                <div className={styles.spotlightGroup}>
                  <h3 className={styles.spotlightGroupTitle}>
                    {t("atlas.search.groupPlaylists")}
                  </h3>
                  <ul className={styles.spotlightItemList}>
                    {results.playlists.map((pl) => (
                      <li key={pl.slug}>
                        <button
                          type="button"
                          className={styles.spotlightItemButton}
                          onClick={() => {
                            onSelectPlaylist(pl.slug);
                            setIsOpen(false);
                          }}
                        >
                          <span className={styles.spotlightItemMain}>
                            <span className={styles.spotlightItemTitle}>{pl.name}</span>
                            <span className={styles.spotlightItemSub}>
                              {t(`atlas.role.${pl.rotation_role}`)}
                            </span>
                          </span>
                          <span className={styles.spotlightItemMeta}>
                            {t("atlas.timeline.tracksLabel", { count: pl.track_count })}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {results.artists.length > 0 ? (
                <div className={styles.spotlightGroup}>
                  <h3 className={styles.spotlightGroupTitle}>
                    {t("atlas.search.groupArtists")}
                  </h3>
                  <ul className={styles.spotlightItemList}>
                    {results.artists.map((artist) => (
                      <li key={artist.slug}>
                        <button
                          type="button"
                          className={styles.spotlightItemButton}
                          onClick={() => {
                            onSelectArtist(artist.slug, artist.name);
                            setIsOpen(false);
                          }}
                        >
                          <span className={styles.spotlightItemMain}>
                            <span className={styles.spotlightItemTitle}>{artist.name}</span>
                            <span className={styles.spotlightItemSub}>
                              {artist.playlists
                                .slice(0, 3)
                                .map((s) => playlistNameBySlug.get(s) ?? s)
                                .join(" · ")}
                            </span>
                          </span>
                          <span className={styles.spotlightItemMeta}>
                            {t("atlas.timeline.tracksLabel", { count: artist.trackCount })}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {results.tracks.length > 0 ? (
                <div className={styles.spotlightGroup}>
                  <h3 className={styles.spotlightGroupTitle}>
                    {t("atlas.search.groupTracks")}
                  </h3>
                  <ul className={styles.spotlightItemList}>
                    {results.tracks.map((track, idx) => (
                      <li key={`${track.artistSlug}-${track.title}-${idx}`}>
                        <button
                          type="button"
                          className={styles.spotlightItemButton}
                          onClick={() => {
                            onSelectArtist(track.artistSlug, track.artist);
                            setIsOpen(false);
                          }}
                        >
                          <span className={styles.spotlightItemMain}>
                            <span className={styles.spotlightItemTitle}>{track.title}</span>
                            <span className={styles.spotlightItemSub}>
                              {track.artist}
                              {track.album ? ` · ${track.album}` : ""}
                            </span>
                          </span>
                          <span className={styles.spotlightItemMeta}>
                            {track.year ?? ""}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {results.episodes.length > 0 ? (
                <div className={styles.spotlightGroup}>
                  <h3 className={styles.spotlightGroupTitle}>
                    {t("atlas.search.groupEpisodes")}
                  </h3>
                  <ul className={styles.spotlightItemList}>
                    {results.episodes.map((ep) => (
                      <li key={ep.id}>
                        <Link
                          href={`/episodes/${station}/${ep.id}`}
                          className={styles.spotlightItemButton}
                          onClick={() => setIsOpen(false)}
                        >
                          <span className={styles.spotlightItemMain}>
                            <span className={styles.spotlightItemTitle}>{ep.title}</span>
                            <span className={styles.spotlightItemSub}>
                              {ep.episode_number !== null
                                ? t("podcasts.episodeNumber", {
                                    number: formatEpisodeNumber(ep.episode_number),
                                  })
                                : t("nav.podcasts")}
                            </span>
                          </span>
                          <span className={styles.spotlightItemMeta}>→</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
