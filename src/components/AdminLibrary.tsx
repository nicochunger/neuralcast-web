"use client";

import { useEffect, useMemo, useState } from "react";
import { AdminStatusBadge, AdminStatusNotice, adminJobTone } from "./AdminStatus";
import { isTerminalJob, useJobStream } from "@/hooks/useJobStream";
import type { HostAdminJob } from "@/types/hostAdmin";
import styles from "./AdminLibrary.module.css";

interface PlaylistSummary {
  name: string;
  track_count: number;
  unvalidated_count: number;
  override_count: number;
  deletion_count: number;
}

interface TrackItem {
  artist: string;
  title: string;
  album: string | null;
  year: string;
  validated: boolean;
  youtube_override: string | null;
  mp3_exists: boolean;
}

const STATION_OPTIONS = [
  { id: "neuralforge", name: "NeuralForge", artwork: "/images/neuralforge-art.webp" },
  { id: "neuralcast", name: "NeuralCast", artwork: "/images/neuralcast-art.webp" }
] as const;

function normalizeLatestJob(raw: Record<string, unknown> | null | undefined): HostAdminJob | null {
  if (!raw || typeof raw.job_id !== "string") return null;
  return {
    jobId: raw.job_id,
    operation: typeof raw.operation === "string" ? raw.operation : "sync_playlists",
    station: typeof raw.station === "string" ? raw.station : "",
    dryRun: raw.dry_run === true,
    status: typeof raw.status === "string" ? raw.status : "unknown",
    acceptedAt: typeof raw.accepted_at === "string" ? raw.accepted_at : undefined,
    startedAt: typeof raw.started_at === "string" ? raw.started_at : undefined,
    finishedAt: typeof raw.finished_at === "string" ? raw.finished_at : undefined,
    exitCode: typeof raw.exit_code === "number" ? raw.exit_code : undefined,
    logTail: typeof raw.log_tail === "string" ? raw.log_tail : undefined
  };
}

export function AdminLibrary() {
  const [station, setStation] = useState("neuralforge");
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<string>("");
  const [tracks, setTracks] = useState<TrackItem[]>([]);
  const [query, setQuery] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "overrides" | "unvalidated" | "missing">("all");
  const [loadingPlaylists, setLoadingPlaylists] = useState(true);
  const [loadingTracks, setLoadingTracks] = useState(false);
  const [syncDryRun, setSyncDryRun] = useState(true);
  const [releasesDryRun, setReleasesDryRun] = useState(true);
  const [submitting, setSubmitting] = useState<"sync" | "new-releases" | null>(null);
  const [activeJob, setActiveJob] = useState<HostAdminJob | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [streamRevision, setStreamRevision] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [overrideUrlInput, setOverrideUrlInput] = useState("");
  const [savingOverride, setSavingOverride] = useState(false);

  const themeClass = station === "neuralforge" ? styles.themeForge : styles.themeCast;
  const base = `/api/admin/library/${station}`;

  const { transport, error: streamError, lastUpdated } = useJobStream({
    jobId: activeJob?.jobId,
    active: streaming,
    revision: streamRevision,
    onUpdate: (job) => setActiveJob(job),
    onTerminal: (job) => {
      setStreaming(false);
      setNotice(
        job.status === "succeeded"
          ? `${job.operation === "update_new_releases" ? "New releases check" : "Playlist sync"} finished${job.dryRun ? " (dry run)" : ""}.`
          : `${job.operation === "update_new_releases" ? "New releases check" : "Playlist sync"} failed.`
      );
      void refreshPlaylists();
      if (selectedPlaylist) void loadTracks(selectedPlaylist);
    }
  });

  async function refreshPlaylists() {
    setLoadingPlaylists(true);
    try {
      const response = await fetch(`${base}/playlists`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail || payload.error || "Unable to load playlists.");
      const list = (payload.playlists ?? []) as PlaylistSummary[];
      setPlaylists(list);
      const latest = normalizeLatestJob(payload.latest_job);
      if (latest) {
        setActiveJob(latest);
        if (!isTerminalJob(latest.status)) {
          setStreaming(true);
        }
      }
      setSelectedPlaylist((current) =>
        current && list.some((p) => p.name === current) ? current : list[0]?.name ?? ""
      );
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load playlists.");
    } finally {
      setLoadingPlaylists(false);
    }
  }

  async function loadTracks(playlistName: string) {
    if (!playlistName) {
      setTracks([]);
      return;
    }
    setLoadingTracks(true);
    try {
      const response = await fetch(`${base}/playlists/${encodeURIComponent(playlistName)}`, { cache: "no-store" });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.detail || payload.error || "Unable to load playlist tracks.");
      setTracks((payload.tracks ?? []) as TrackItem[]);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load playlist tracks.");
    } finally {
      setLoadingTracks(false);
    }
  }

  useEffect(() => {
    setPlaylists([]);
    setSelectedPlaylist("");
    setTracks([]);
    setActiveJob(null);
    setStreaming(false);
    setEditingKey(null);
    setNotice(null);
    setError(null);
    void refreshPlaylists();
  }, [station]);

  useEffect(() => {
    if (selectedPlaylist) {
      void loadTracks(selectedPlaylist);
    }
  }, [selectedPlaylist, station]);

  async function triggerJob(kind: "sync" | "new-releases", dryRun: boolean) {
    if (submitting || streaming) return;
    setSubmitting(kind);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`${base}/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dry_run: dryRun })
      });
      const payload = await response.json();
      if (!response.ok) {
        const detail = typeof payload.detail === "object" ? payload.detail?.message : payload.detail;
        throw new Error(detail || payload.error || "Unable to start library job.");
      }
      setActiveJob({
        jobId: payload.job_id,
        operation: kind === "sync" ? "sync_playlists" : "update_new_releases",
        station,
        dryRun,
        status: "running"
      });
      setStreaming(true);
      setStreamRevision((v) => v + 1);
      setNotice(
        kind === "sync"
          ? `Started playlist sync${dryRun ? " (dry run)" : ""} for ${station}.`
          : `Started New Releases check${dryRun ? " (dry run)" : ""} for ${station}.`
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to start library job.");
    } finally {
      setSubmitting(null);
    }
  }

  async function saveYoutubeOverride(track: TrackItem, url: string | null) {
    if (!selectedPlaylist || savingOverride) return;
    setSavingOverride(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(`${base}/youtube-override`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playlist: selectedPlaylist,
          artist: track.artist,
          title: track.title,
          youtube_url: url
        })
      });
      const payload = await response.json();
      if (!response.ok) {
        const msg = Array.isArray(payload.detail)
          ? payload.detail[0]?.msg
          : payload.detail || payload.error;
        throw new Error(msg || "Unable to save YouTube replacement URL.");
      }
      const updated = payload.track as TrackItem;
      setTracks((current) =>
        current.map((item) =>
          item.artist === updated.artist && item.title === updated.title ? updated : item
        )
      );
      setEditingKey(null);
      setOverrideUrlInput("");
      setNotice(
        updated.youtube_override
          ? `Queued YouTube replacement for "${updated.artist} - ${updated.title}". Run Sync playlists (apply) to replace the MP3.`
          : `Cleared YouTube override for "${updated.artist} - ${updated.title}".`
      );
      void refreshPlaylists();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save YouTube replacement URL.");
    } finally {
      setSavingOverride(false);
    }
  }

  const filteredTracks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tracks.filter((track) => {
      if (filterMode === "overrides" && !track.youtube_override) return false;
      if (filterMode === "unvalidated" && track.validated) return false;
      if (filterMode === "missing" && track.mp3_exists) return false;
      if (!q) return true;
      return (
        track.artist.toLowerCase().includes(q) ||
        track.title.toLowerCase().includes(q) ||
        (track.album || "").toLowerCase().includes(q)
      );
    });
  }, [tracks, query, filterMode]);

  const totalTracks = playlists.reduce((sum, item) => sum + item.track_count, 0);
  const totalOverrides = playlists.reduce((sum, item) => sum + item.override_count, 0);

  return (
    <section className={`${styles.workspace} ${themeClass}`} aria-label="Playlist library and sync console">
      <header className={styles.masthead}>
        <div className={styles.mastheadIntro}>
          <h1>Library &amp; sync</h1>
          <p>Inspect station playlists, flag bad recordings with forced YouTube sources, and run sync jobs live.</p>
        </div>

        <div className={styles.stationSelector} role="radiogroup" aria-label="Station">
          {STATION_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={station === option.id}
              disabled={Boolean(submitting) || streaming}
              className={`${styles.stationOption} ${
                option.id === "neuralforge" ? styles.stationForge : styles.stationCast
              } ${station === option.id ? styles.stationOptionActive : ""}`}
              onClick={() => setStation(option.id)}
            >
              <img src={option.artwork} alt="" width={30} height={30} />
              <strong>{option.name}</strong>
            </button>
          ))}
        </div>
      </header>

      {error ? <AdminStatusNotice tone="error">{error}</AdminStatusNotice> : null}
      {notice ? <AdminStatusNotice tone="success">{notice}</AdminStatusNotice> : null}

      <div className={styles.topGrid}>
        <section className={styles.syncCard}>
          <div className={styles.cardHeader}>
            <div>
              <h2>Sync console</h2>
              <p>
                {playlists.length} playlists · {totalTracks.toLocaleString("en-US")} tracks
                {totalOverrides > 0 ? ` · ${totalOverrides} pending YouTube override${totalOverrides === 1 ? "" : "s"}` : ""}
              </p>
            </div>
          </div>

          <div className={styles.actionRows}>
            <div className={styles.actionRow}>
              <div>
                <strong>Sync playlists &amp; media</strong>
                <p>Reconciles CSV rows, repairs tags/ReplayGain, downloads new songs, and applies YouTube overrides.</p>
              </div>
              <div className={styles.actionControls}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={syncDryRun}
                  className={`adminToggle ${syncDryRun ? "adminToggleActive" : ""}`}
                  onClick={() => setSyncDryRun((value) => !value)}
                >
                  <span className="adminToggleTrack" aria-hidden="true"><span /></span>
                  Dry run
                </button>
                <button
                  type="button"
                  className={styles.primaryButton}
                  disabled={Boolean(submitting) || streaming}
                  onClick={() => void triggerJob("sync", syncDryRun)}
                >
                  {submitting === "sync" ? "Starting…" : syncDryRun ? "Preview sync" : "Apply sync"}
                </button>
              </div>
            </div>

            <div className={styles.actionRow}>
              <div>
                <strong>Update New Releases</strong>
                <p>Checks Deezer for recent releases from your station artists and updates New Releases.csv.</p>
              </div>
              <div className={styles.actionControls}>
                <button
                  type="button"
                  role="switch"
                  aria-checked={releasesDryRun}
                  className={`adminToggle ${releasesDryRun ? "adminToggleActive" : ""}`}
                  onClick={() => setReleasesDryRun((value) => !value)}
                >
                  <span className="adminToggleTrack" aria-hidden="true"><span /></span>
                  Dry run
                </button>
                <button
                  type="button"
                  className={styles.secondaryButton}
                  disabled={Boolean(submitting) || streaming}
                  onClick={() => void triggerJob("new-releases", releasesDryRun)}
                >
                  {submitting === "new-releases" ? "Starting…" : releasesDryRun ? "Preview check" : "Run update"}
                </button>
              </div>
            </div>
          </div>
        </section>

        <aside className="adminActivity" aria-label="Library job stream">
          <div className="adminActivityHeading">
            <span className={`adminLiveDot ${streaming ? "isLive" : ""}`} />
            <h3>Live job log</h3>
            <span>{streaming ? (transport === "sse" ? "Live stream" : "Following") : "Ready"}</span>
          </div>
          {activeJob ? (
            <>
              <div className="adminActivityTools">
                <span>
                  {activeJob.operation === "update_new_releases" ? "New Releases" : "Playlist sync"}
                  {activeJob.dryRun ? " · Dry run" : " · Apply"}
                  {lastUpdated ? ` · ${lastUpdated}` : ""}
                </span>
                <AdminStatusBadge tone={adminJobTone(activeJob.status)}>{activeJob.status}</AdminStatusBadge>
              </div>
              {streamError ? <AdminStatusNotice tone="error">{streamError}</AdminStatusNotice> : null}
              <div className="adminPanel">
                <pre className="adminLogTail" tabIndex={0} aria-label="Library job logs">
                  {activeJob.logTail?.trim() || "Waiting for log output…"}
                </pre>
              </div>
            </>
          ) : (
            <div className="adminActivityEmpty">
              <h4>Sync console ready</h4>
              <p>Run a dry-run preview or apply sync to stream real-time progress logs here.</p>
            </div>
          )}
        </aside>
      </div>

      <div className={styles.browserGrid}>
        <aside className={styles.playlistRail} aria-label="Station playlists">
          <div className={styles.railHeader}>
            <h3>Playlists</h3>
            <span>{playlists.length}</span>
          </div>
          {loadingPlaylists ? (
            <p className={styles.emptyText}>Loading playlists…</p>
          ) : (
            <div className={styles.playlistList}>
              {playlists.map((pl) => (
                <button
                  key={pl.name}
                  type="button"
                  className={`${styles.playlistItem} ${selectedPlaylist === pl.name ? styles.playlistItemActive : ""}`}
                  onClick={() => {
                    setSelectedPlaylist(pl.name);
                    setEditingKey(null);
                  }}
                >
                  <strong>{pl.name}</strong>
                  <span>
                    {pl.track_count} tracks
                    {pl.override_count > 0 ? ` · ${pl.override_count} override` : ""}
                    {pl.unvalidated_count > 0 ? ` · ${pl.unvalidated_count} new` : ""}
                  </span>
                </button>
              ))}
            </div>
          )}
        </aside>

        <section className={styles.trackPanel}>
          <div className={styles.trackToolbar}>
            <div>
              <h3>{selectedPlaylist || "Select a playlist"}</h3>
              <p>
                {filteredTracks.length} of {tracks.length} tracks shown
              </p>
            </div>
            <div className={styles.trackFilters}>
              <input
                type="search"
                className={styles.searchInput}
                value={query}
                placeholder="Search artist, title, or album…"
                aria-label="Search tracks"
                onChange={(event) => setQuery(event.target.value)}
              />
              <div className="adminSegmented" role="radiogroup" aria-label="Filter tracks">
                {(
                  [
                    ["all", "All"],
                    ["overrides", "Overrides"],
                    ["unvalidated", "Unvalidated"],
                    ["missing", "Missing MP3"]
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={filterMode === id}
                    className={`adminSegmentedItem ${filterMode === id ? "isActive" : ""}`}
                    onClick={() => setFilterMode(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {loadingTracks ? (
            <p className={styles.emptyText}>Loading tracks…</p>
          ) : filteredTracks.length === 0 ? (
            <p className={styles.emptyText}>No tracks match the current filter.</p>
          ) : (
            <div className={styles.trackList}>
              {filteredTracks.slice(0, 150).map((track) => {
                const key = `${track.artist}::${track.title}`;
                const isEditing = editingKey === key;
                return (
                  <div key={key} className={styles.trackRow}>
                    <div className={styles.trackMeta}>
                      <strong>{track.title}</strong>
                      <span>
                        {track.artist}
                        {track.album ? ` · ${track.album}` : ""}
                        {track.year ? ` · ${track.year}` : ""}
                      </span>
                      <div className={styles.trackFlags}>
                        {!track.mp3_exists ? <span className={styles.flagWarn}>No MP3</span> : null}
                        {!track.validated ? <span className={styles.flagMuted}>Unvalidated</span> : null}
                        {track.youtube_override ? (
                          <span className={styles.flagAccent}>YouTube override queued</span>
                        ) : null}
                      </div>
                    </div>

                    <div className={styles.trackAction}>
                      <button
                        type="button"
                        className="adminGhostButton"
                        onClick={() => {
                          if (isEditing) {
                            setEditingKey(null);
                          } else {
                            setEditingKey(key);
                            setOverrideUrlInput(track.youtube_override ?? "");
                          }
                        }}
                      >
                        {isEditing ? "Close" : track.youtube_override ? "Edit source" : "Replace source"}
                      </button>
                    </div>

                    {isEditing ? (
                      <div className={styles.overrideEditor}>
                        <label className="adminField">
                          <span>Forced YouTube replacement URL (youtube.com or youtu.be)</span>
                          <input
                            type="url"
                            value={overrideUrlInput}
                            placeholder="https://youtu.be/VIDEO_ID"
                            onChange={(event) => setOverrideUrlInput(event.target.value)}
                          />
                        </label>
                        <div className={styles.overrideButtons}>
                          <button
                            type="button"
                            className={styles.primaryButton}
                            disabled={savingOverride || !overrideUrlInput.trim()}
                            onClick={() => void saveYoutubeOverride(track, overrideUrlInput.trim())}
                          >
                            {savingOverride ? "Saving…" : "Save override"}
                          </button>
                          {track.youtube_override ? (
                            <button
                              type="button"
                              className={styles.secondaryButton}
                              disabled={savingOverride}
                              onClick={() => void saveYoutubeOverride(track, null)}
                            >
                              Clear override
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
              {filteredTracks.length > 150 ? (
                <p className={styles.emptyText}>
                  Showing first 150 of {filteredTracks.length} matching tracks. Use search to narrow results.
                </p>
              ) : null}
            </div>
          )}
        </section>
      </div>
    </section>
  );
}
