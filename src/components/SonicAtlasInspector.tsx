"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { formatEpisodeNumber } from "@/lib/episodes";
import { getSegmentTitle, useI18n } from "@/lib/i18n";
import { formatTrackTime } from "@/lib/trackProgress";
import type {
  ArtistDetailPayload,
  AtlasArtistEntry,
  AtlasBridge,
  AtlasEpisodeRef,
  AtlasPlaylistNode,
  PlaylistDetailPayload,
  RotationRole,
} from "@/types/atlas";
import type { ScheduleSegment, StationId } from "@/types/radio";
import styles from "./SonicAtlas.module.css";

export type DrawerEntry =
  | { kind: "playlist"; slug: string; label: string }
  | { kind: "artist"; slug: string; label: string };

interface SonicAtlasInspectorProps {
  station: StationId;
  stationTimeZone: string;
  drawerStack: DrawerEntry[];
  allPlaylists: AtlasPlaylistNode[];
  bridges: AtlasBridge[];
  episodes: AtlasEpisodeRef[];
  scheduleSegments: ScheduleSegment[];
  onAirSlugs: ReadonlySet<string>;
  playlistDetail: PlaylistDetailPayload | null;
  playlistDetailLoading: boolean;
  playlistDetailError: boolean;
  onRetryPlaylistDetail: () => void;
  artistEntry: AtlasArtistEntry | null;
  artistDetail: ArtistDetailPayload | null;
  artistLoading: boolean;
  artistError: boolean;
  onRetryArtistDetail: () => void;
  onBack: () => void;
  onJumpToCrumb: (index: number) => void;
  onClose: () => void;
  onOpenPlaylist: (slug: string) => void;
  onOpenArtist: (slug: string, name: string) => void;
}

type TrackSortField = "artist" | "title" | "year";

function roleBadgeClass(role: RotationRole): string {
  if (role === "open_only") return styles.roleOpen;
  if (role === "reserved_window") return styles.roleReserved;
  return styles.roleThemed;
}

function formatYearRange(minYear: number | null, maxYear: number | null): string {
  if (minYear && maxYear) {
    return minYear === maxYear ? String(minYear) : `${minYear}–${maxYear}`;
  }
  if (minYear) return `${minYear}–`;
  if (maxYear) return `–${maxYear}`;
  return "—";
}

function formatBlockTime(segment: ScheduleSegment, timeZone: string, locale: string): string {
  try {
    const formatter = new Intl.DateTimeFormat(locale, {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    return `${formatter.format(new Date(segment.startTime))}–${formatter.format(new Date(segment.endTime))}`;
  } catch {
    return `${segment.startTime.slice(11, 16)}–${segment.endTime.slice(11, 16)}`;
  }
}

export function SonicAtlasInspector({
  station,
  stationTimeZone,
  drawerStack,
  allPlaylists,
  bridges,
  episodes,
  scheduleSegments,
  onAirSlugs,
  playlistDetail,
  playlistDetailLoading,
  playlistDetailError,
  onRetryPlaylistDetail,
  artistEntry,
  artistDetail,
  artistLoading,
  artistError,
  onRetryArtistDetail,
  onBack,
  onJumpToCrumb,
  onClose,
  onOpenPlaylist,
  onOpenArtist,
}: SonicAtlasInspectorProps) {
  const { t, locale } = useI18n();
  const [trackQuery, setTrackQuery] = useState("");
  const [sortField, setSortField] = useState<TrackSortField>("artist");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [viewerTimeZone, setViewerTimeZone] = useState(stationTimeZone);

  const currentEntry = drawerStack[drawerStack.length - 1] ?? null;

  useEffect(() => {
    try {
      setViewerTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone || stationTimeZone);
    } catch {
      setViewerTimeZone(stationTimeZone);
    }
  }, [stationTimeZone]);

  useEffect(() => {
    setTrackQuery("");
  }, [currentEntry?.kind, currentEntry?.slug, station]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const playlistBySlug = useMemo(() => {
    const map = new Map<string, AtlasPlaylistNode>();
    for (const pl of allPlaylists) map.set(pl.slug, pl);
    return map;
  }, [allPlaylists]);

  const episodeById = useMemo(() => {
    const map = new Map<string, AtlasEpisodeRef>();
    for (const ep of episodes) map.set(ep.id, ep);
    return map;
  }, [episodes]);

  const activePlaylist =
    currentEntry?.kind === "playlist"
      ? playlistBySlug.get(currentEntry.slug) ?? null
      : null;

  const resolvedArtist = artistDetail?.artist ?? artistEntry ?? null;

  // Collapse pre-1950 decades cleanly inside the mini decade chart too
  const playlistDecades = useMemo(() => {
    if (!activePlaylist) return [];
    const raw =
      playlistDetail?.decades && playlistDetail.decades.length > 0
        ? playlistDetail.decades
        : Object.entries(activePlaylist.decades)
            .map(([dec, count]) => ({
              decade: Number(dec),
              label: `${Number(dec)}s`,
              track_count: count,
            }))
            .filter((item) => Number.isFinite(item.decade) && item.track_count > 0)
            .sort((a, b) => a.decade - b.decade);

    const pre = raw.filter((item) => item.decade < 1950);
    const modern = raw.filter((item) => item.decade >= 1950);
    if (pre.length <= 2) return raw;
    const preSum = pre.reduce((acc, item) => acc + item.track_count, 0);
    return [
      { decade: 1940, label: t("atlas.timeline.pre1950"), track_count: preSum },
      ...modern,
    ];
  }, [activePlaylist, playlistDetail?.decades, t]);

  const maxMiniDecade = useMemo(
    () => Math.max(1, ...playlistDecades.map((d) => d.track_count)),
    [playlistDecades]
  );

  const connectedPlaylists = useMemo(() => {
    if (!activePlaylist) return [];
    if (playlistDetail?.bridges) {
      return playlistDetail.bridges;
    }
    return bridges
      .filter((b) => b.source === activePlaylist.slug || b.target === activePlaylist.slug)
      .map((b) => {
        const otherSlug = b.source === activePlaylist.slug ? b.target : b.source;
        return {
          playlist_slug: otherSlug,
          playlist_name: playlistBySlug.get(otherSlug)?.name ?? otherSlug,
          shared_count: b.shared_count,
          jaccard: b.jaccard,
          sample_tracks: b.sample_tracks,
        };
      })
      .sort(
        (a, b) =>
          b.shared_count - a.shared_count ||
          a.playlist_name.localeCompare(b.playlist_name)
      );
  }, [activePlaylist, bridges, playlistBySlug, playlistDetail?.bridges]);

  const featuredEpisodes = useMemo(() => {
    if (!activePlaylist) return [];
    if (playlistDetail?.episodes && playlistDetail.episodes.length > 0) {
      return playlistDetail.episodes;
    }
    const idSet = new Set(activePlaylist.episode_ids);
    return episodes.filter((ep) => idSet.has(ep.id));
  }, [activePlaylist, episodes, playlistDetail?.episodes]);

  const matchingScheduleBlocks = useMemo(() => {
    if (!activePlaylist) return [];
    const targetName = activePlaylist.name.trim().toLowerCase();
    return scheduleSegments.filter((segment) =>
      segment.playlistNames.some((name) => name.trim().toLowerCase() === targetName)
    );
  }, [activePlaylist, scheduleSegments]);

  const filteredTracks = useMemo(() => {
    const tracks = playlistDetail?.tracks ?? [];
    const q = trackQuery.trim().toLowerCase();
    const matched = q
      ? tracks.filter(
          (item) =>
            item.artist.toLowerCase().includes(q) ||
            item.title.toLowerCase().includes(q) ||
            item.album.toLowerCase().includes(q) ||
            (item.year !== null && String(item.year).includes(q))
        )
      : tracks;

    const dir = sortDir === "asc" ? 1 : -1;
    return [...matched].sort((a, b) => {
      if (sortField === "title") {
        return a.title.localeCompare(b.title) * dir || a.artist.localeCompare(b.artist);
      }
      if (sortField === "year") {
        const ay = a.year ?? (sortDir === "asc" ? 9999 : -1);
        const by = b.year ?? (sortDir === "asc" ? 9999 : -1);
        return (ay - by) * dir || a.artist.localeCompare(b.artist);
      }
      return a.artist.localeCompare(b.artist) * dir || a.title.localeCompare(b.title);
    });
  }, [playlistDetail?.tracks, sortDir, sortField, trackQuery]);

  const artistEpisodes = useMemo(() => {
    if (artistDetail?.episodes && artistDetail.episodes.length > 0) {
      return artistDetail.episodes;
    }
    if (!resolvedArtist) return [];
    return resolvedArtist.episode_ids
      .map((id) => episodeById.get(id))
      .filter((ep): ep is AtlasEpisodeRef => Boolean(ep));
  }, [artistDetail?.episodes, episodeById, resolvedArtist]);

  if (!currentEntry) return null;

  const handleSortClick = (field: TrackSortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  };

  return (
    <aside
      className={styles.inspectorPanel}
      aria-label={`${
        currentEntry.kind === "playlist"
          ? t("atlas.drawer.playlistNotes")
          : t("atlas.drawer.artistDossier")
      } — ${currentEntry.label}`}
      data-drawer-kind={currentEntry.kind}
      data-inspector-slug={currentEntry.kind === "playlist" ? currentEntry.slug : undefined}
      data-artist-dossier={currentEntry.kind === "artist" ? currentEntry.slug : undefined}
    >
      {/* Unified Drawer Navigation Bar + Breadcrumbs */}
      <div className={styles.drawerNavRow}>
        <div className={styles.drawerBreadcrumbs} aria-label="Breadcrumb">
          {drawerStack.length > 1 ? (
            <button
              type="button"
              className={styles.breadcrumbBack}
              onClick={onBack}
              data-drawer-back="true"
            >
              ← {t("atlas.drawer.back")}
            </button>
          ) : null}

          {drawerStack.slice(-3).map((entry, idx, arr) => {
            const actualIdx = drawerStack.length - arr.length + idx;
            const isLast = actualIdx === drawerStack.length - 1;
            return (
              <span
                key={`${entry.kind}-${entry.slug}-${actualIdx}`}
                style={{ display: "inline-flex", alignItems: "center", gap: 4 }}
              >
                {idx > 0 ? <span aria-hidden="true">→</span> : null}
                {isLast ? (
                  <span className={styles.breadcrumbCurrent}>{entry.label}</span>
                ) : (
                  <button
                    type="button"
                    className={styles.breadcrumbButton}
                    onClick={() => onJumpToCrumb(actualIdx)}
                  >
                    {entry.label}
                  </button>
                )}
              </span>
            );
          })}
        </div>

        <button
          type="button"
          className={styles.closeButton}
          onClick={onClose}
          aria-label={t("atlas.inspector.close")}
          title={t("atlas.inspector.close")}
        >
          ×
        </button>
      </div>

      {/* ─── PLAYLIST LINER NOTES VIEW ──────────────────────────────── */}
      {currentEntry.kind === "playlist" && activePlaylist ? (
        <>
          <div className={styles.inspectorHeader}>
            <div className={styles.inspectorTitleGroup}>
              <div className={styles.inspectorBadgeRow}>
                <span
                  className={`${styles.roleBadge} ${roleBadgeClass(
                    activePlaylist.rotation_role
                  )}`}
                >
                  {t(`atlas.role.${activePlaylist.rotation_role}`)}
                </span>
                {onAirSlugs.has(activePlaylist.slug) ? (
                  <span className={styles.onAirBadge}>
                    <span className={styles.onAirDot} aria-hidden="true" />
                    {t("atlas.drawer.onAirNow")}
                  </span>
                ) : null}
              </div>
              <h2>{activePlaylist.name}</h2>
              <div className={styles.inspectorMetaChips}>
                <span className={styles.metaChip}>
                  {t("atlas.timeline.tracksLabel", { count: activePlaylist.track_count })}
                </span>
                <span className={styles.metaChip}>
                  {activePlaylist.unique_artist_count}{" "}
                  {t("atlas.stats.artists").toLowerCase()}
                </span>
                <span className={styles.metaChip}>
                  {formatYearRange(activePlaylist.min_year, activePlaylist.max_year)}
                </span>
              </div>
            </div>
          </div>

          {activePlaylist.description ? (
            <div className={styles.inspectorBlock}>
              <h3 className={styles.inspectorBlockHeading}>
                {t("atlas.inspector.manifesto")}
              </h3>
              <p className={styles.manifestoBox}>{activePlaylist.description}</p>
            </div>
          ) : null}

          {activePlaylist.placement_notes ? (
            <div className={styles.inspectorBlock}>
              <h3 className={styles.inspectorBlockHeading}>
                {t("atlas.inspector.placementNotes")}
              </h3>
              <p className={styles.placementText}>{activePlaylist.placement_notes}</p>
            </div>
          ) : null}

          {playlistDecades.length > 0 ? (
            <div className={styles.inspectorBlock}>
              <h3 className={styles.inspectorBlockHeading}>
                {t("atlas.inspector.decadeSpread")}
              </h3>
              <div className={styles.miniDecadeBars}>
                {playlistDecades.map((item) => (
                  <div key={item.decade} className={styles.miniDecadeRow}>
                    <span className={styles.miniDecadeLabel}>{item.label}</span>
                    <span className={styles.miniDecadeTrack}>
                      <span
                        className={styles.miniDecadeFill}
                        style={{
                          width: `${Math.max(
                            6,
                            Math.round((item.track_count / maxMiniDecade) * 100)
                          )}%`,
                        }}
                      />
                    </span>
                    <span className={styles.miniDecadeCount}>{item.track_count}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Bridge Stepping Stones (top 3 with inline shared-track chips) */}
          {connectedPlaylists.length > 0 ? (
            <div className={styles.inspectorBlock}>
              <h3 className={styles.inspectorBlockHeading}>
                {t("atlas.drawer.steppingStones")} ({connectedPlaylists.length})
              </h3>
              <ul className={styles.steppingStoneList}>
                {connectedPlaylists.slice(0, 3).map((bridge) => (
                  <li key={bridge.playlist_slug}>
                    <button
                      type="button"
                      className={styles.steppingStoneCard}
                      onClick={() => onOpenPlaylist(bridge.playlist_slug)}
                    >
                      <div className={styles.steppingStoneTop}>
                        <span className={styles.steppingStoneName}>
                          {bridge.playlist_name} →
                        </span>
                        <span className={styles.pillMetric}>
                          {t("atlas.map.sharedTracks", { count: bridge.shared_count })}
                        </span>
                      </div>
                      {bridge.sample_tracks.length > 0 ? (
                        <div className={styles.steppingStoneTracks}>
                          {bridge.sample_tracks.slice(0, 3).map((tr, i) => (
                            <span
                              key={`${tr.artist}-${tr.title}-${i}`}
                              className={styles.sharedTrackChip}
                            >
                              {tr.artist} — {tr.title}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
              {connectedPlaylists.length > 3 ? (
                <div className={styles.pillGroup}>
                  {connectedPlaylists.slice(3).map((bridge) => (
                    <button
                      key={bridge.playlist_slug}
                      type="button"
                      className={styles.pillButton}
                      onClick={() => onOpenPlaylist(bridge.playlist_slug)}
                    >
                      <span>{bridge.playlist_name}</span>
                      <span className={styles.pillMetric}>{bridge.shared_count}</span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {featuredEpisodes.length > 0 ? (
            <div className={styles.inspectorBlock}>
              <h3 className={styles.inspectorBlockHeading}>
                {t("atlas.inspector.featuredEpisodes")}
              </h3>
              <ul className={styles.linkedList}>
                {featuredEpisodes.map((ep) => (
                  <li key={ep.id}>
                    <Link
                      href={`/episodes/${station}/${ep.id}`}
                      className={styles.episodeLinkCard}
                    >
                      <div className={styles.episodeLinkTop}>
                        <span>
                          {ep.episode_number !== null
                            ? t("podcasts.episodeNumber", {
                                number: formatEpisodeNumber(ep.episode_number),
                              })
                            : t("nav.podcasts")}
                        </span>
                        {ep.duration ? <span>{formatTrackTime(ep.duration)}</span> : null}
                      </div>
                      <span className={styles.episodeLinkTitle}>{ep.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className={styles.inspectorBlock}>
            <h3 className={styles.inspectorBlockHeading}>
              {t("atlas.inspector.upcomingBlocks")}
            </h3>
            {matchingScheduleBlocks.length > 0 ? (
              <ul className={styles.linkedList}>
                {matchingScheduleBlocks.slice(0, 6).map((segment) => (
                  <li
                    key={`${segment.startTime}-${segment.endTime}`}
                    className={styles.scheduleBlockItem}
                  >
                    <span className={styles.scheduleBlockTime}>
                      {formatBlockTime(segment, viewerTimeZone, locale)}
                    </span>
                    <span className={styles.scheduleBlockTitle}>
                      {getSegmentTitle(segment, locale)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.placementText}>
                {t("atlas.inspector.noUpcomingBlocks")}
              </p>
            )}
          </div>

          <div className={styles.inspectorBlock}>
            <h3 className={styles.inspectorBlockHeading}>
              {t("atlas.inspector.tracksHeading")} (
              {playlistDetail ? filteredTracks.length : activePlaylist.track_count})
            </h3>

            {playlistDetailLoading && !playlistDetail ? (
              <div className={styles.loadingBar}>
                <span className={styles.loadingDot} aria-hidden="true" />
                <span>{t("atlas.inspector.loadingTracks")}</span>
              </div>
            ) : playlistDetailError && !playlistDetail ? (
              <div className={styles.emptyState}>
                <p style={{ margin: "0 0 10px" }}>{t("atlas.inspector.errorTracks")}</p>
                <button
                  type="button"
                  className={styles.retryButton}
                  onClick={onRetryPlaylistDetail}
                >
                  {t("atlas.retry")}
                </button>
              </div>
            ) : playlistDetail ? (
              <>
                <div className={styles.tracklistControls}>
                  <input
                    type="search"
                    value={trackQuery}
                    onChange={(event) => setTrackQuery(event.target.value)}
                    placeholder={t("atlas.inspector.filterTracks")}
                    aria-label={t("atlas.inspector.filterTracks")}
                    className={styles.searchInput}
                  />
                  <div className={styles.sortBar}>
                    {(
                      [
                        { field: "artist", label: t("atlas.inspector.sortArtist") },
                        { field: "title", label: t("atlas.inspector.sortTitle") },
                        { field: "year", label: t("atlas.inspector.sortYear") },
                      ] as Array<{ field: TrackSortField; label: string }>
                    ).map((item) => {
                      const active = sortField === item.field;
                      return (
                        <button
                          key={item.field}
                          type="button"
                          className={`${styles.sortChip} ${active ? styles.sortChipActive : ""}`}
                          aria-pressed={active}
                          onClick={() => handleSortClick(item.field)}
                        >
                          <span>{item.label}</span>
                          {active ? (
                            <span aria-hidden="true">{sortDir === "asc" ? "↑" : "↓"}</span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {filteredTracks.length === 0 ? (
                  <div className={styles.emptyState}>{t("atlas.vault.noResults")}</div>
                ) : (
                  <div className={styles.tracklistScroll}>
                    <ul className={styles.trackRowList}>
                      {filteredTracks.map((track, index) => (
                        <li
                          key={`${track.artist_slug}-${track.title}-${index}`}
                          className={styles.trackRow}
                        >
                          <div className={styles.trackRowMain}>
                            <span className={styles.trackTitleText}>{track.title}</span>
                            {track.year ? (
                              <span className={styles.trackYear}>{track.year}</span>
                            ) : null}
                          </div>
                          <div className={styles.trackSubRow}>
                            <button
                              type="button"
                              className={styles.inlineArtistButton}
                              onClick={() => onOpenArtist(track.artist_slug, track.artist)}
                            >
                              {track.artist}
                            </button>
                            {track.album ? <span>· {track.album}</span> : null}
                          </div>
                          {track.other_playlists.length > 0 ? (
                            <div className={styles.otherPlaylistRow}>
                              <span>{t("atlas.inspector.alsoIn")}:</span>
                              {track.other_playlists.map((otherSlug) => (
                                <button
                                  key={otherSlug}
                                  type="button"
                                  className={styles.miniPlaylistPill}
                                  onClick={() => onOpenPlaylist(otherSlug)}
                                >
                                  {playlistBySlug.get(otherSlug)?.name ?? otherSlug}
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            ) : null}
          </div>
        </>
      ) : null}

      {/* ─── ARTIST DOSSIER VIEW ────────────────────────────────────── */}
      {currentEntry.kind === "artist" ? (
        <>
          <div className={styles.inspectorHeader}>
            <div className={styles.inspectorTitleGroup}>
              <span className={`${styles.roleBadge} ${styles.roleThemed}`}>
                {t("atlas.drawer.artistDossier")}
              </span>
              <h2>{resolvedArtist?.name ?? currentEntry.label}</h2>
              {resolvedArtist ? (
                <div className={styles.inspectorMetaChips}>
                  <span className={styles.metaChip}>
                    {t("atlas.timeline.tracksLabel", {
                      count: resolvedArtist.track_count,
                    })}
                  </span>
                  <span className={styles.metaChip}>
                    {formatYearRange(resolvedArtist.min_year, resolvedArtist.max_year)}
                  </span>
                  <span className={styles.metaChip}>
                    {resolvedArtist.playlists.length}{" "}
                    {t("atlas.vault.playlistsSpanned").toLowerCase()}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          {artistLoading && !resolvedArtist ? (
            <div className={styles.loadingBar}>
              <span className={styles.loadingDot} aria-hidden="true" />
              <span>{t("atlas.drawer.loadingArtist")}</span>
            </div>
          ) : artistError && !resolvedArtist ? (
            <div className={styles.emptyState}>
              <p style={{ margin: "0 0 10px" }}>{t("atlas.drawer.errorArtist")}</p>
              <button
                type="button"
                className={styles.retryButton}
                onClick={onRetryArtistDetail}
              >
                {t("atlas.retry")}
              </button>
            </div>
          ) : resolvedArtist ? (
            <>
              <div className={styles.inspectorBlock}>
                <h3 className={styles.inspectorBlockHeading}>
                  {t("atlas.vault.playlistsSpanned")}
                </h3>
                <div className={styles.pillGroup}>
                  {resolvedArtist.playlists.map((slug) => (
                    <button
                      key={slug}
                      type="button"
                      className={styles.pillButton}
                      onClick={() => onOpenPlaylist(slug)}
                    >
                      {playlistBySlug.get(slug)?.name ?? slug}
                    </button>
                  ))}
                </div>
              </div>

              {artistEpisodes.length > 0 ? (
                <div className={styles.inspectorBlock}>
                  <h3 className={styles.inspectorBlockHeading}>
                    {t("atlas.vault.linkedEpisodes")}
                  </h3>
                  <ul className={styles.linkedList}>
                    {artistEpisodes.map((ep) => (
                      <li key={ep.id}>
                        <Link
                          href={`/episodes/${station}/${ep.id}`}
                          className={styles.episodeLinkCard}
                        >
                          <div className={styles.episodeLinkTop}>
                            <span>
                              {ep.episode_number !== null
                                ? t("podcasts.episodeNumber", {
                                    number: formatEpisodeNumber(ep.episode_number),
                                  })
                                : t("nav.podcasts")}
                            </span>
                            {ep.duration ? (
                              <span>{formatTrackTime(ep.duration)}</span>
                            ) : null}
                          </div>
                          <span className={styles.episodeLinkTitle}>{ep.title}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {resolvedArtist.host_stories.length > 0 ? (
                <div className={styles.inspectorBlock}>
                  <h3 className={styles.inspectorBlockHeading}>
                    {t("atlas.vault.hostStories")}
                  </h3>
                  <ul className={styles.linkedList}>
                    {resolvedArtist.host_stories.map((story, idx) => (
                      <li key={`${story.title}-${idx}`} className={styles.storyCard}>
                        <div className={styles.storyMeta}>
                          <span>{story.archetype.replaceAll("_", " ")}</span>
                          {story.created_at ? (
                            <time dateTime={story.created_at}>
                              {new Date(story.created_at).toLocaleDateString(locale, {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </time>
                          ) : null}
                        </div>
                        <p className={styles.storyTitle}>{story.title}</p>
                        {story.summary ? (
                          <p className={styles.storySummary}>{story.summary}</p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div className={styles.inspectorBlock}>
                <h3 className={styles.inspectorBlockHeading}>
                  {t("atlas.vault.tracksOnStation")} ({resolvedArtist.tracks.length})
                </h3>
                <div className={styles.tracklistScroll}>
                  <ul className={styles.trackRowList}>
                    {resolvedArtist.tracks.map((track, idx) => (
                      <li key={`${track.title}-${track.album}-${idx}`} className={styles.trackRow}>
                        <div className={styles.trackRowMain}>
                          <span className={styles.trackTitleText}>{track.title}</span>
                          {track.year ? (
                            <span className={styles.trackYear}>{track.year}</span>
                          ) : null}
                        </div>
                        {track.album ? (
                          <div className={styles.trackSubRow}>
                            <span>{track.album}</span>
                          </div>
                        ) : null}
                        {track.playlists.length > 0 ? (
                          <div className={styles.otherPlaylistRow}>
                            {track.playlists.map((slug) => (
                              <button
                                key={slug}
                                type="button"
                                className={styles.miniPlaylistPill}
                                onClick={() => onOpenPlaylist(slug)}
                              >
                                {playlistBySlug.get(slug)?.name ?? slug}
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          ) : null}
        </>
      ) : null}
    </aside>
  );
}
