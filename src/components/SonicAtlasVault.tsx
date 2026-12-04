"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { PRE_1950_SENTINEL } from "@/components/SonicAtlasConstellation";
import { useI18n } from "@/lib/i18n";
import type {
  AtlasArtistEntry,
  AtlasArtistSummary,
  AtlasArtistTrack,
  AtlasPlaylistNode,
  RotationRole,
} from "@/types/atlas";
import styles from "./SonicAtlas.module.css";

interface SonicAtlasVaultProps {
  topArtists: AtlasArtistSummary[];
  vaultArtists: AtlasArtistEntry[] | null;
  vaultLoading: boolean;
  playlists: AtlasPlaylistNode[];
  selectedDecades: number[];
  selectedArtistSlug: string | null;
  onSelectArtist: (slug: string, name: string) => void;
  onSelectPlaylist: (slug: string) => void;
}

type VaultTab = "artists" | "tracks" | "playlists";

interface IndexedVaultArtist {
  slug: string;
  name: string;
  track_count: number;
  min_year: number | null;
  max_year: number | null;
  playlists: string[];
  episode_ids: string[];
  tracks: AtlasArtistTrack[] | null;
  haystack: string;
}

interface IndexedVaultTrack extends AtlasArtistTrack {
  artistSlug: string;
  haystack: string;
}

const MAX_VISIBLE_ARTISTS = 48;
const MAX_VISIBLE_TRACKS = 80;

function formatEra(minYear: number | null, maxYear: number | null): string {
  if (minYear && maxYear) {
    return minYear === maxYear ? String(minYear) : `${minYear}–${maxYear}`;
  }
  if (minYear) return `${minYear}–`;
  if (maxYear) return `–${maxYear}`;
  return "—";
}

function yearMatchesDecades(year: number | null, selectedDecades: number[]): boolean {
  if (selectedDecades.length === 0) return true;
  if (year === null) return false;
  return selectedDecades.some((decade) => {
    if (decade === PRE_1950_SENTINEL) return year < 1950;
    return Math.floor(year / 10) * 10 === decade;
  });
}

function playlistMatchesDecades(
  pl: AtlasPlaylistNode,
  selectedDecades: number[]
): boolean {
  if (selectedDecades.length === 0) return true;
  return selectedDecades.some((d) => {
    if (d === PRE_1950_SENTINEL) {
      return Object.entries(pl.decades).some(
        ([k, count]) => Number(k) < 1950 && count > 0
      );
    }
    return (pl.decades[String(d)] ?? 0) > 0;
  });
}

function roleBadgeClass(role: RotationRole): string {
  if (role === "open_only") return styles.roleOpen;
  if (role === "reserved_window") return styles.roleReserved;
  return styles.roleThemed;
}

export function SonicAtlasVault({
  topArtists,
  vaultArtists,
  vaultLoading,
  playlists,
  selectedDecades,
  selectedArtistSlug,
  onSelectArtist,
  onSelectPlaylist,
}: SonicAtlasVaultProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [activeTab, setActiveTab] = useState<VaultTab>("artists");

  const deferredQuery = useDeferredValue(query);
  const normalizedQuery = deferredQuery.trim().toLowerCase();

  const playlistNameBySlug = useMemo(() => {
    const map = new Map<string, string>();
    for (const pl of playlists) map.set(pl.slug, pl.name);
    return map;
  }, [playlists]);

  const indexedArtists = useMemo<IndexedVaultArtist[]>(() => {
    if (vaultArtists) {
      return vaultArtists.map((artist) => ({
        slug: artist.slug,
        name: artist.name,
        track_count: artist.track_count,
        min_year: artist.min_year,
        max_year: artist.max_year,
        playlists: artist.playlists,
        episode_ids: artist.episode_ids,
        tracks: artist.tracks,
        haystack: `${artist.name} ${artist.playlists
          .map((s) => playlistNameBySlug.get(s) ?? s)
          .join(" ")} ${artist.tracks
          .map((tr) => `${tr.title} ${tr.album}`)
          .join(" ")}`.toLowerCase(),
      }));
    }

    return topArtists.map((artist) => ({
      slug: artist.slug,
      name: artist.name,
      track_count: artist.track_count,
      min_year: artist.min_year,
      max_year: artist.max_year,
      playlists: artist.playlists,
      episode_ids: artist.episode_ids,
      tracks: null,
      haystack: `${artist.name} ${artist.playlists
        .map((s) => playlistNameBySlug.get(s) ?? s)
        .join(" ")}`.toLowerCase(),
    }));
  }, [playlistNameBySlug, topArtists, vaultArtists]);

  const indexedTracks = useMemo<IndexedVaultTrack[]>(() => {
    if (!vaultArtists) return [];
    const out: IndexedVaultTrack[] = [];
    for (const artist of vaultArtists) {
      for (const track of artist.tracks) {
        out.push({
          ...track,
          artistSlug: artist.slug,
          haystack: `${track.title} ${track.artist} ${track.album} ${track.year ?? ""} ${track.playlists
            .map((s) => playlistNameBySlug.get(s) ?? s)
            .join(" ")}`.toLowerCase(),
        });
      }
    }
    return out;
  }, [playlistNameBySlug, vaultArtists]);

  const filteredArtists = useMemo(() => {
    return indexedArtists.filter((artist) => {
      if (selectedDecades.length > 0) {
        if (artist.tracks) {
          const hasMatch = artist.tracks.some((tr) =>
            yearMatchesDecades(tr.year, selectedDecades)
          );
          if (!hasMatch) return false;
        } else {
          const hasYearMatch =
            yearMatchesDecades(artist.min_year, selectedDecades) ||
            yearMatchesDecades(artist.max_year, selectedDecades);
          if (!hasYearMatch) return false;
        }
      }
      if (!normalizedQuery) return true;
      return artist.haystack.includes(normalizedQuery);
    });
  }, [indexedArtists, normalizedQuery, selectedDecades]);

  const filteredTracks = useMemo(() => {
    return indexedTracks.filter((track) => {
      if (!yearMatchesDecades(track.year, selectedDecades)) return false;
      if (!normalizedQuery) return true;
      return track.haystack.includes(normalizedQuery);
    });
  }, [indexedTracks, normalizedQuery, selectedDecades]);

  const filteredPlaylists = useMemo(() => {
    return playlists.filter((pl) => {
      if (!playlistMatchesDecades(pl, selectedDecades)) return false;
      if (!normalizedQuery) return true;
      return (
        pl.name.toLowerCase().includes(normalizedQuery) ||
        pl.description.toLowerCase().includes(normalizedQuery) ||
        pl.top_artists.some((a) => a.name.toLowerCase().includes(normalizedQuery))
      );
    });
  }, [normalizedQuery, playlists, selectedDecades]);

  return (
    <section
      className={styles.vaultSection}
      aria-labelledby="atlas-vault-heading"
      data-vault-directory="true"
    >
      <div className={styles.vaultTop}>
        <div className={styles.sectionHeadingGroup}>
          <h2 id="atlas-vault-heading" className={styles.sectionTitle}>
            {t("atlas.vault.title")}
          </h2>
          <p className={styles.sectionSubtitle}>{t("atlas.vault.subtitle")}</p>
        </div>

        {vaultLoading && !vaultArtists ? (
          <div className={styles.loadingBar}>
            <span className={styles.loadingDot} aria-hidden="true" />
            <span>{t("atlas.search.loadingVault")}</span>
          </div>
        ) : null}
      </div>

      <div className={styles.vaultSearchRow}>
        <div className={styles.vaultSearchWrap}>
          <svg
            className={styles.vaultSearchIcon}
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
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("atlas.vault.searchPlaceholder")}
            aria-label={t("atlas.vault.searchPlaceholder")}
            className={styles.vaultSearchInput}
          />
          {query ? (
            <button
              type="button"
              className={styles.vaultClearButton}
              onClick={() => setQuery("")}
              aria-label={t("atlas.vault.clearSearch")}
            >
              ×
            </button>
          ) : null}
        </div>

        <div className={styles.vaultTabs} role="tablist" aria-label={t("atlas.vault.title")}>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "artists"}
            className={`${styles.vaultTab} ${activeTab === "artists" ? styles.vaultTabActive : ""}`}
            onClick={() => setActiveTab("artists")}
          >
            <span>{t("atlas.vault.tabArtists")}</span>
            <span className={styles.vaultTabCount}>{filteredArtists.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "tracks"}
            className={`${styles.vaultTab} ${activeTab === "tracks" ? styles.vaultTabActive : ""}`}
            onClick={() => setActiveTab("tracks")}
          >
            <span>{t("atlas.vault.tabTracks")}</span>
            <span className={styles.vaultTabCount}>{filteredTracks.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "playlists"}
            className={`${styles.vaultTab} ${activeTab === "playlists" ? styles.vaultTabActive : ""}`}
            onClick={() => setActiveTab("playlists")}
          >
            <span>{t("atlas.vault.tabPlaylists")}</span>
            <span className={styles.vaultTabCount}>{filteredPlaylists.length}</span>
          </button>
        </div>
      </div>

      {activeTab === "artists" ? (
        filteredArtists.length === 0 ? (
          <div className={styles.emptyState}>{t("atlas.vault.noResults")}</div>
        ) : (
          <>
            {filteredArtists.length > MAX_VISIBLE_ARTISTS ? (
              <p className={styles.vaultMetaNote}>
                {t("atlas.vault.showingTop", {
                  shown: MAX_VISIBLE_ARTISTS,
                  total: filteredArtists.length,
                })}
              </p>
            ) : null}
            <div className={styles.artistGrid}>
              {filteredArtists.slice(0, MAX_VISIBLE_ARTISTS).map((artist) => {
                const isSelected = selectedArtistSlug === artist.slug;
                return (
                  <button
                    key={artist.slug}
                    type="button"
                    className={`${styles.artistCard} ${
                      isSelected ? styles.artistCardSelected : ""
                    }`}
                    aria-pressed={isSelected}
                    onClick={() => onSelectArtist(artist.slug, artist.name)}
                  >
                    <div className={styles.artistCardTop}>
                      <span className={styles.artistCardName}>{artist.name}</span>
                      <span className={styles.artistCardStats}>
                        {t("atlas.timeline.tracksLabel", { count: artist.track_count })}
                      </span>
                    </div>
                    <div className={styles.playlistListCardMeta}>
                      <span>{formatEra(artist.min_year, artist.max_year)}</span>
                      <span>·</span>
                      <span>
                        {artist.playlists.length}{" "}
                        {t("atlas.vault.playlistsSpanned").toLowerCase()}
                      </span>
                    </div>
                    <div className={styles.artistCardTags}>
                      {artist.playlists.slice(0, 3).map((slug) => (
                        <span key={slug} className={styles.artistPlaylistTag}>
                          {playlistNameBySlug.get(slug) ?? slug}
                        </span>
                      ))}
                      {artist.playlists.length > 3 ? (
                        <span className={styles.artistPlaylistTag}>
                          +{artist.playlists.length - 3}
                        </span>
                      ) : null}
                      {artist.episode_ids.length > 0 ? (
                        <span className={styles.goldBadge}>{t("nav.podcasts")}</span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )
      ) : null}

      {activeTab === "tracks" ? (
        vaultLoading && !vaultArtists ? (
          <div className={styles.loadingBar}>
            <span className={styles.loadingDot} aria-hidden="true" />
            <span>{t("atlas.search.loadingVault")}</span>
          </div>
        ) : filteredTracks.length === 0 ? (
          <div className={styles.emptyState}>{t("atlas.vault.noResults")}</div>
        ) : (
          <>
            {filteredTracks.length > MAX_VISIBLE_TRACKS ? (
              <p className={styles.vaultMetaNote}>
                {t("atlas.vault.showingTop", {
                  shown: MAX_VISIBLE_TRACKS,
                  total: filteredTracks.length,
                })}
              </p>
            ) : null}
            <div className={styles.vaultTrackTableWrap}>
              <table className={styles.vaultTrackTable}>
                <thead>
                  <tr>
                    <th>{t("atlas.inspector.colTitle")}</th>
                    <th>{t("atlas.inspector.colArtist")}</th>
                    <th>{t("atlas.inspector.colAlbum")}</th>
                    <th>{t("atlas.inspector.colYear")}</th>
                    <th>{t("atlas.vault.playlistsSpanned")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTracks.slice(0, MAX_VISIBLE_TRACKS).map((track, idx) => (
                    <tr key={`${track.artistSlug}-${track.title}-${idx}`}>
                      <td>
                        <strong>{track.title}</strong>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={styles.inlineArtistButton}
                          onClick={() => onSelectArtist(track.artistSlug, track.artist)}
                        >
                          {track.artist}
                        </button>
                      </td>
                      <td>{track.album || "—"}</td>
                      <td>{track.year ?? "—"}</td>
                      <td>
                        <div className={styles.pillGroup}>
                          {track.playlists.map((slug) => (
                            <button
                              key={slug}
                              type="button"
                              className={styles.miniPlaylistPill}
                              onClick={() => onSelectPlaylist(slug)}
                            >
                              {playlistNameBySlug.get(slug) ?? slug}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )
      ) : null}

      {activeTab === "playlists" ? (
        filteredPlaylists.length === 0 ? (
          <div className={styles.emptyState}>{t("atlas.vault.noResults")}</div>
        ) : (
          <div className={styles.artistGrid}>
            {filteredPlaylists.map((pl) => (
              <button
                key={pl.slug}
                type="button"
                className={styles.artistCard}
                onClick={() => onSelectPlaylist(pl.slug)}
              >
                <div className={styles.playlistListCardTop}>
                  <span className={styles.artistCardName}>{pl.name}</span>
                  <span className={`${styles.roleBadge} ${roleBadgeClass(pl.rotation_role)}`}>
                    {t(`atlas.role.${pl.rotation_role}`)}
                  </span>
                </div>
                <div className={styles.playlistListCardMeta}>
                  <span>{t("atlas.timeline.tracksLabel", { count: pl.track_count })}</span>
                  <span>·</span>
                  <span>{formatEra(pl.min_year, pl.max_year)}</span>
                </div>
                {pl.description ? (
                  <p className={styles.storySummary}>
                    {pl.description.length > 130
                      ? `${pl.description.slice(0, 128).trimEnd()}…`
                      : pl.description}
                  </p>
                ) : null}
              </button>
            ))}
          </div>
        )
      ) : null}
    </section>
  );
}
