"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AdminStatusBadge, AdminStatusNotice, adminJobTone } from "./AdminStatus";
import styles from "./AdminDiscovery.module.css";

type Feedback = { accepted: boolean; reasoning: string };
type Candidate = {
  id: string;
  artist: string;
  title: string;
  album: string;
  year: string;
  playlist: string;
  rationale: string;
  artist_background?: string;
  listening_note?: string;
  research_urls: string[];
};
type Batch = {
  id: string;
  created_at: string;
  status: "preparing" | "review" | "submitted" | "processed";
  candidates: Candidate[];
  auditions: Record<string, unknown>;
  feedback: Record<string, Feedback>;
  revision: number;
  error: string | null;
  promoted: string[];
  editorial: {
    placements: { candidate_id: string; playlist: string }[];
    preference_updates: { text: string; scope: string }[];
  } | null;
};
type Job = { job_id: string; status: string; log_tail?: string };
type View = { station: string; batch: Batch | null; job?: Job | null };

const STATION_OPTIONS = [
  { id: "neuralforge", name: "NeuralForge", artwork: "/images/neuralforge-art.webp" },
  { id: "neuralcast", name: "NeuralCast", artwork: "/images/neuralcast-art.webp" }
] as const;

const errorMessage = (p: { error?: unknown; detail?: unknown }) =>
  typeof p.error === "string"
    ? p.error
    : typeof p.detail === "string"
      ? p.detail
      : "The request failed. Reload and try again.";

function AlbumCover({ src, album }: { src: string; album: string }) {
  const [missing, setMissing] = useState(false);
  return (
    <div className={styles.cover}>
      {missing ? (
        <span className={styles.coverPlaceholder}>No cover available</span>
      ) : (
        <Image src={src} alt={`${album} album cover`} width={160} height={160} unoptimized onError={() => setMissing(true)} />
      )}
    </div>
  );
}

export function AdminDiscovery() {
  const [station, setStation] = useState("neuralforge");
  const [view, setView] = useState<View | null>(null);
  const [feedback, setFeedback] = useState<Record<string, Feedback>>({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [reload, setReload] = useState(0);
  const dirtyRef = useRef(false);
  const revisionRef = useRef<string | null>(null);
  const players = useRef<HTMLDivElement | null>(null);
  const base = `/api/admin/discovery/${station}`;
  const batch = view?.batch;
  const running = job?.status === "running" || job?.status === "accepted";
  const editable = batch?.status === "review" && !busy && !running;
  const reviewed = batch?.candidates.filter((candidate) => feedback[candidate.id]).length ?? 0;
  const accepted = batch?.candidates.filter((candidate) => feedback[candidate.id]?.accepted).length ?? 0;
  const complete = batch?.candidates.length === 5 && batch.candidates.every((c) => feedback[c.id]);
  const themeClass = station === "neuralforge" ? styles.themeForge : styles.themeCast;

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    let failures = 0;
    let activeJob = false;

    function scheduleNext() {
      clearTimeout(timer);
      if (stopped || document.hidden) return;
      const baseDelay = activeJob ? 5000 : 30000;
      const delay = Math.min(baseDelay * 2 ** failures, 60000);
      timer = setTimeout(() => {
        if (!stopped && !document.hidden) void refresh();
      }, delay);
    }

    async function refresh() {
      clearTimeout(timer);
      controller?.abort();
      const requestController = new AbortController();
      controller = requestController;
      const timeout = setTimeout(() => requestController.abort(), 20000);
      try {
        const response = await fetch(`${base}/state`, { cache: "no-store", signal: requestController.signal });
        const payload = await response.json();
        if (!response.ok) throw new Error(errorMessage(payload));
        if (stopped || requestController.signal.aborted) return;
        const result = payload as View;
        activeJob = result.job?.status === "running" || result.job?.status === "accepted";
        const key = result.batch ? `${result.batch.id}:${result.batch.revision}` : "empty";
        if (dirtyRef.current && revisionRef.current !== key) {
          setError("This review changed in another session. Copy any unsaved reasoning, then reload this review.");
          return;
        }
        if (!dirtyRef.current && revisionRef.current !== key) {
          setFeedback(result.batch?.feedback ?? {});
          revisionRef.current = key;
        }
        failures = 0;
        setView(result);
        setJob(result.job ?? null);
        setError(null);
      } catch (cause) {
        if (!stopped && !requestController.signal.aborted) {
          failures++;
          setError(cause instanceof Error ? cause.message : "Connection interrupted.");
        }
      } finally {
        clearTimeout(timeout);
        if (!stopped && controller === requestController) {
          setLoading(false);
          scheduleNext();
        }
      }
    }

    const handleVisibility = () => {
      if (!document.hidden && !stopped) {
        clearTimeout(timer);
        void refresh();
      } else {
        clearTimeout(timer);
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    if (!document.hidden) {
      void refresh();
    }
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [base, reload]);

  useEffect(() => {
    const audioPlayers = Array.from(players.current?.querySelectorAll("audio") ?? []);
    return () => audioPlayers.forEach((audio) => audio.pause());
  }, [station, batch?.id, batch?.status]);

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  function switchStation(nextStation: string) {
    if (nextStation === station || busy || dirty) return;
    players.current?.querySelectorAll("audio").forEach((audio) => audio.pause());
    setStation(nextStation);
    setView(null);
    setFeedback({});
    setJob(null);
    setLoading(true);
    setNotice(null);
    setError(null);
    revisionRef.current = null;
  }

  function edit(id: string, value: Feedback) {
    setFeedback((current) => ({ ...current, [id]: value }));
    setDirty(true);
    dirtyRef.current = true;
    setNotice(null);
  }

  async function request(action: string, method: string, payload?: unknown) {
    const response = await fetch(`${base}/${action}`, {
      method,
      headers: payload ? { "Content-Type": "application/json" } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(20000)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(errorMessage(result));
    return result;
  }

  async function run(action: "save" | "process" | "generate") {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      let revision = batch?.revision ?? 0;
      if (action !== "generate" && batch?.status === "review") {
        const saved = await request("feedback", "PUT", { batch_id: batch.id, revision, feedback });
        revision = saved.batch.revision;
        revisionRef.current = `${batch.id}:${revision}`;
        setView((current) => (current ? { ...current, batch: saved.batch } : current));
        dirtyRef.current = false;
        setDirty(false);
      }
      if (action === "process" && batch) {
        const result = await request("process", "POST", { batch_id: batch.id, revision });
        if (result.job_id) setJob({ job_id: result.job_id, status: "running" });
        setNotice("Feedback submitted. Only accepted songs will be added; no new search will run.");
      } else if (action === "generate") {
        const result = await request("generate", "POST");
        setJob({ job_id: result.job_id, status: "running" });
        setNotice("Preparing five suggestions. You can leave and return later.");
      } else {
        setNotice("Feedback saved. You can finish reviewing later.");
      }
      setReload((current) => current + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Operation failed.");
    } finally {
      setBusy(false);
    }
  }

  const statusTone =
    error || batch?.error || job?.status === "failed"
      ? "error"
      : loading || running
        ? "running"
        : adminJobTone(batch?.status ?? "");

  const statusText =
    error || batch?.error || job?.status === "failed"
      ? "Needs attention"
      : loading
        ? "Loading"
        : running
          ? "Working"
          : batch?.status === "review"
            ? "Ready for review"
            : batch?.status === "processed"
              ? "Complete"
              : batch?.status === "submitted"
                ? "Feedback submitted"
                : batch?.status === "preparing"
                  ? "Preparing"
                  : "Not started";

  return (
    <section className={`${styles.workspace} ${themeClass}`} aria-label="Music discovery">
      <header className={styles.masthead}>
        <div className={styles.mastheadIntro}>
          <h1>Discover new music</h1>
          <p>Five suggestions for your station. Listen privately, choose Yes or No, and share what worked or missed.</p>
        </div>

        <div className={styles.stationSelector} role="radiogroup" aria-label="Station">
          {STATION_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={station === option.id}
              disabled={busy || dirty}
              className={`${styles.stationOption} ${option.id === "neuralforge" ? styles.stationForge : styles.stationCast} ${
                station === option.id ? styles.stationOptionActive : ""
              }`}
              onClick={() => switchStation(option.id)}
            >
              <img src={option.artwork} alt="" width={30} height={30} />
              <strong>{option.name}</strong>
            </button>
          ))}
        </div>
      </header>

      <div className={styles.overviewGrid}>
        <div className={styles.activityCard} aria-label="Discovery activity" aria-busy={loading || running}>
          <div className={styles.cardHeader}>
            <div className={styles.cardHeaderTitle}>
              <h2>Current proposal</h2>
              <AdminStatusBadge tone={statusTone}>{statusText}</AdminStatusBadge>
            </div>
            <button
              type="button"
              className={styles.primaryButton}
              disabled={busy || loading || running || dirty || batch?.status === "review" || batch?.status === "submitted"}
              onClick={() => void run("generate")}
            >
              {batch?.status === "preparing" ? "Retry preparation" : "Generate suggestions"}
            </button>
          </div>

          {batch?.created_at ? (
            <p className={styles.batchDate}>
              Started{" "}
              <time dateTime={batch.created_at}>
                {new Intl.DateTimeFormat("en-GB", {
                  dateStyle: "long",
                  timeStyle: "short",
                  timeZone: "Europe/Zurich"
                }).format(new Date(batch.created_at))}
              </time>{" "}
              · Europe/Zurich
            </p>
          ) : null}

          <div className={styles.activityMessages}>
            {loading ? <p>Loading your listening room…</p> : null}
            {notice ? <AdminStatusNotice tone="success">{notice}</AdminStatusNotice> : null}
            {job ? (
              <AdminStatusNotice tone={adminJobTone(job.status)}>
                {running ? "Working in the background. You can leave and return later." : `Latest job: ${job.status}`}
              </AdminStatusNotice>
            ) : null}
            {!loading && !batch ? <p>No suggestions yet. Generate your first five to start.</p> : null}
            {batch?.status === "preparing" ? <p>Preparing recordings. Feedback opens when all five are ready.</p> : null}
            {batch?.status === "review" ? (
              <p>Listen to the songs below, then save your feedback or process all five decisions.</p>
            ) : null}
            {batch?.status === "submitted" ? (
              <p>Feedback is frozen. If processing failed, retry below to resume without duplicates.</p>
            ) : null}
            {batch?.status === "processed" ? (
              <p>Review complete: {batch.promoted.length} accepted song(s) added. Audition copies have been removed.</p>
            ) : null}
          </div>

          {error ? <AdminStatusNotice tone="error">{error}</AdminStatusNotice> : null}
          {batch?.error ? <AdminStatusNotice tone="error">{batch.error}</AdminStatusNotice> : null}
        </div>

        <aside className={styles.scheduleCard}>
          <h2>Automatic discovery</h2>
          <p className={styles.scheduleTime}>
            Every Sunday at {station === "neuralforge" ? "11:00" : "12:00"}
            <span>Europe/Zurich (CET/CEST)</span>
          </p>
          <details className={styles.detailsBlock}>
            <summary>How new proposals work</summary>
            <p>
              Each Sunday brings a new batch once the previous batch has been reviewed and processed, even if it was
              generated earlier that week. If a review or processing is still pending, automatic discovery waits until
              the following Sunday. After processing, you can also use Generate suggestions at any time. Completed
              results remain visible until a new batch replaces them.
            </p>
          </details>
        </aside>
      </div>

      {batch && batch.status !== "preparing" ? (
        <div className={styles.reviewProgress}>
          <div className={styles.reviewProgressRow}>
            <div role="status" className={styles.reviewCount}>
              <strong>
                {reviewed} of {batch.candidates.length} reviewed
              </strong>
              <span> · {accepted} accepted</span>
            </div>
            {batch.status === "review" ? (
              <AdminStatusBadge tone={dirty ? "warning" : "neutral"}>
                {dirty ? "Unsaved changes" : "All changes saved"}
              </AdminStatusBadge>
            ) : null}
          </div>
          <progress value={reviewed} max={batch.candidates.length || 5} aria-label="Songs reviewed" />
        </div>
      ) : null}

      <div className={styles.cards} ref={players}>
        {batch?.candidates.map((candidate) => {
          const entry = feedback[candidate.id];
          const available = candidate.id in batch.auditions && batch.status !== "processed";
          const playlist =
            batch.editorial?.placements.find((p) => p.candidate_id === candidate.id)?.playlist ?? candidate.playlist;
          const researchUrls = candidate.research_urls.filter((url) => /^https?:\/\//i.test(url));

          return (
            <article className={styles.card} key={`${batch.id}:${candidate.id}`}>
              <div className={styles.coverBay}>
                <AlbumCover key={batch.status} src={`${base}/batches/${batch.id}/artwork/${candidate.id}`} album={candidate.album} />
              </div>

              <div className={styles.cardMain}>
                <div className={styles.song}>
                  <div className={styles.songHeader}>
                    <span className={styles.playlist}>{playlist}</span>
                    <h3>{candidate.title}</h3>
                    <p className={styles.songMeta}>
                      {candidate.artist} · {candidate.album} · {candidate.year}
                    </p>
                  </div>

                  <p className={styles.rationale}>{candidate.rationale}</p>
                  {candidate.artist_background ? <p className={styles.muted}>{candidate.artist_background}</p> : null}
                  {candidate.listening_note ? (
                    <p className={styles.listeningNote}>Recording note: {candidate.listening_note}</p>
                  ) : null}

                  {available ? (
                    <audio
                      controls
                      preload="none"
                      aria-label={`Audition ${candidate.artist} — ${candidate.title}`}
                      src={`${base}/batches/${batch.id}/audio/${candidate.id}`}
                      onPlay={(event) =>
                        players.current?.querySelectorAll("audio").forEach((audio) => {
                          if (audio !== event.currentTarget) audio.pause();
                        })
                      }
                    />
                  ) : null}

                  {researchUrls.length ? (
                    <details className={styles.detailsBlock}>
                      <summary>Research sources ({researchUrls.length})</summary>
                      <ul className={styles.sourceList}>
                        {researchUrls.map((url) => (
                          <li key={url}>
                            <a href={url} target="_blank" rel="noreferrer">
                              {url}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                </div>

                <fieldset className={styles.decisionFieldset} disabled={!editable}>
                  <div className={styles.decisionTop}>
                    <legend>Add this song?</legend>
                    <div className={styles.decisions}>
                      {[true, false].map((isAccepted) => {
                        const checked = entry?.accepted === isAccepted;
                        return (
                          <label
                            key={String(isAccepted)}
                            className={`${styles.decisionOption} ${
                              checked ? (isAccepted ? styles.decisionYes : styles.decisionNo) : ""
                            }`}
                          >
                            <input
                              type="radio"
                              name={`decision-${candidate.id}`}
                              checked={checked}
                              onChange={() => edit(candidate.id, { accepted: isAccepted, reasoning: entry?.reasoning ?? "" })}
                            />
                            <span>{isAccepted ? "Yes" : "No"}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <label className={styles.reasoningField}>
                    <span>Your reasoning</span>
                    <textarea
                      rows={3}
                      maxLength={4000}
                      value={entry?.reasoning ?? ""}
                      placeholder="What did you enjoy, or why did it miss? Optional."
                      disabled={!editable || !entry}
                      onChange={(event) => entry && edit(candidate.id, { ...entry, reasoning: event.target.value })}
                    />
                  </label>
                </fieldset>
              </div>
            </article>
          );
        })}
      </div>

      {batch && ["review", "submitted"].includes(batch.status) ? (
        <div className={styles.actions} role="region" aria-label="Review actions">
          <div className={styles.actionSummary}>
            <strong>
              {reviewed} of {batch.candidates.length} reviewed · {accepted} accepted
            </strong>
            <span id="discovery-action-hint">
              {busy
                ? "Saving your feedback…"
                : running
                  ? "Processing in the background. Actions will be available when it finishes."
                  : batch.status === "submitted"
                    ? "Retry processing to resume without duplicates."
                    : !complete
                      ? "Choose Yes or No for all five songs before processing."
                      : "Process feedback to add accepted songs to the station."}
            </span>
          </div>
          <div className={styles.actionButtons}>
            {batch.status === "review" ? (
              <AdminStatusBadge tone={dirty ? "warning" : "neutral"}>
                {dirty ? "Unsaved changes" : "All changes saved"}
              </AdminStatusBadge>
            ) : null}
            {batch.status === "review" ? (
              <button
                type="button"
                className={styles.secondaryButton}
                disabled={!editable || !dirty}
                aria-describedby="discovery-save-hint"
                onClick={() => void run("save")}
              >
                Save feedback
              </button>
            ) : null}
            <button
              type="button"
              className={styles.primaryButton}
              disabled={busy || running || (batch.status === "review" && !complete)}
              aria-describedby="discovery-action-hint"
              onClick={() => void run("process")}
            >
              {batch.status === "submitted" ? "Retry processing" : "Process feedback"}
            </button>
          </div>
          {batch.status === "review" ? (
            <span id="discovery-save-hint" className={styles.saveHint}>
              {dirty ? "Save your decisions to finish reviewing later." : "No unsaved changes to save."}
            </span>
          ) : null}
        </div>
      ) : null}

      {batch?.editorial ? (
        <details className={styles.editorialPanel} open={batch.status === "processed"}>
          <summary>What your feedback taught the station</summary>
          <ul className={styles.editorialList}>
            {batch.editorial.preference_updates.map((update, index) => (
              <li key={index}>
                {update.text} <small>({update.scope})</small>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {job?.status === "failed" && job.log_tail ? (
        <details className={styles.editorialPanel}>
          <summary>Job details</summary>
          <pre className={styles.logs}>{job.log_tail}</pre>
        </details>
      ) : null}
    </section>
  );
}
