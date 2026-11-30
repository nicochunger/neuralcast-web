"use client";

import { useEffect, useRef, useState } from "react";
import { EpisodeGuide } from "@/components/EpisodeGuide";
import { useI18n } from "@/lib/i18n";
import { getPersistentAudioElement } from "@/lib/persistentAudio";
import type { HostCompanion } from "@/types/hostCompanion";
import type { StationId } from "@/types/radio";
import styles from "./HostCompanionCard.module.css";

function safeLink(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function concertDate(value: string | undefined, locale: string): string | undefined {
  if (!value) return undefined;
  // Calendar dates must not shift a day in the listener's timezone.
  const date = new Date(`${value.slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC"
      }).format(date);
}

function formatSnippetTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function HostCompanionCard({
  stationId,
  card: active,
  currentTime,
  fallbackArtwork
}: {
  stationId?: StationId;
  card: HostCompanion;
  currentTime: number;
  fallbackArtwork: string;
}) {
  const { locale, t } = useI18n();
  const [showTranscript, setShowTranscript] = useState(false);
  const [isPlayingSnippet, setIsPlayingSnippet] = useState(false);
  const [snippetPosition, setSnippetPosition] = useState(0);
  const [snippetDuration, setSnippetDuration] = useState(
    Math.max(0, Math.round(active.expected_end - active.expected_start))
  );
  const [snippetError, setSnippetError] = useState(false);
  const snippetAudioRef = useRef<HTMLAudioElement | null>(null);
  const previousRadioVolumeRef = useRef<number | null>(null);
  const now = currentTime / 1000;

  const canReplayAudio = Boolean(stationId && active.audio_available && !active.episode);
  const snippetSrc = canReplayAudio
    ? `/api/host-companion/${encodeURIComponent(stationId!)}/audio?channel=${encodeURIComponent(active.channel)}&id=${encodeURIComponent(active.id)}`
    : undefined;

  function restoreRadioVolume() {
    if (previousRadioVolumeRef.current === null) return;
    const liveAudio = getPersistentAudioElement();
    if (liveAudio) {
      liveAudio.volume = previousRadioVolumeRef.current;
    }
    previousRadioVolumeRef.current = null;
  }

  function duckRadioVolume() {
    const liveAudio = getPersistentAudioElement();
    if (!liveAudio || liveAudio.paused || previousRadioVolumeRef.current !== null) return;
    previousRadioVolumeRef.current = liveAudio.volume;
    liveAudio.volume = Math.min(liveAudio.volume, 0.12);
  }

  useEffect(() => {
    setIsPlayingSnippet(false);
    setSnippetPosition(0);
    setSnippetDuration(Math.max(0, Math.round(active.expected_end - active.expected_start)));
    setSnippetError(false);
    return () => {
      snippetAudioRef.current?.pause();
      restoreRadioVolume();
    };
  }, [active.id, active.expected_start, active.expected_end]);

  async function toggleSnippetPlayback() {
    const element = snippetAudioRef.current;
    if (!element) return;
    setSnippetError(false);

    if (!element.paused) {
      element.pause();
      return;
    }

    duckRadioVolume();
    try {
      await element.play();
    } catch {
      restoreRadioVolume();
      setSnippetError(true);
    }
  }

  const labels = {
    episode: t("companion.episode"),
    news: t("companion.news"),
    concert_check: t("companion.concert"),
    short_story: t("companion.story"),
    album_spotlight: t("companion.album"),
    era_snapshot: t("companion.era"),
    deep_dive: t("companion.deepDive")
  };
  const minutes = Math.max(0, Math.floor((now - active.expected_start) / 60));
  const age = new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-minutes, "minute");
  const progressRatio = snippetDuration > 0 ? Math.min(100, (snippetPosition / snippetDuration) * 100) : 0;

  return (
    <aside className={styles.card} aria-label={t("companion.label")}>
      <div className={styles.topline}>
        <span>{labels[active.archetype]}</span>
        <time dateTime={new Date(active.expected_start * 1000).toISOString()}>{age}</time>
      </div>
      <h2>{active.content.title}</h2>
      {active.content.subject ? (
        <p className={styles.subject}>
          {active.content.subject.artist} · {active.content.subject.album || active.content.subject.title}
          {active.content.subject.year ? ` · ${active.content.subject.year}` : ""}
        </p>
      ) : null}

      {canReplayAudio && snippetSrc ? (
        <div className={styles.snippetPlayer}>
          <audio
            ref={snippetAudioRef}
            src={snippetSrc}
            preload="none"
            onPlay={() => {
              duckRadioVolume();
              setIsPlayingSnippet(true);
            }}
            onPause={() => {
              setIsPlayingSnippet(false);
              restoreRadioVolume();
            }}
            onEnded={() => {
              setIsPlayingSnippet(false);
              setSnippetPosition(0);
              restoreRadioVolume();
            }}
            onLoadedMetadata={(event) => {
              if (Number.isFinite(event.currentTarget.duration) && event.currentTarget.duration > 0) {
                setSnippetDuration(event.currentTarget.duration);
              }
            }}
            onTimeUpdate={(event) => setSnippetPosition(event.currentTarget.currentTime)}
            onError={() => {
              setIsPlayingSnippet(false);
              restoreRadioVolume();
              setSnippetError(true);
            }}
          />
          <button
            type="button"
            className={`${styles.snippetPlayButton} ${isPlayingSnippet ? styles.snippetPlayButtonActive : ""}`}
            aria-pressed={isPlayingSnippet}
            onClick={() => void toggleSnippetPlayback()}
          >
            {isPlayingSnippet ? (
              <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <rect x="3" y="2.5" width="3.5" height="11" rx="1" />
                <rect x="9.5" y="2.5" width="3.5" height="11" rx="1" />
              </svg>
            ) : (
              <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <path d="M4.2 2.6a.75.75 0 0 1 1.13-.65l8.2 5.4a.75.75 0 0 1 0 1.25l-8.2 5.4A.75.75 0 0 1 4.2 13.4V2.6Z" />
              </svg>
            )}
            <span>{isPlayingSnippet ? t("companion.pauseAudio") : t("companion.replayAudio")}</span>
          </button>
          <div className={styles.snippetScrub}>
            <input
              type="range"
              min={0}
              max={snippetDuration || 1}
              step={0.5}
              value={Math.min(snippetPosition, snippetDuration || 1)}
              aria-label={t("companion.replayAudio")}
              style={{ ["--snippet-progress" as string]: `${progressRatio}%` }}
              onChange={(event) => {
                const next = Number(event.target.value);
                setSnippetPosition(next);
                if (snippetAudioRef.current) {
                  snippetAudioRef.current.currentTime = next;
                }
              }}
            />
            <span className={styles.snippetTime}>
              {formatSnippetTime(snippetPosition)} / {formatSnippetTime(snippetDuration)}
            </span>
          </div>
          {snippetError ? <p className={styles.snippetError}>{t("companion.audioError")}</p> : null}
        </div>
      ) : null}

      {active.content.summary ? <p className={styles.summary}>{active.content.summary}</p> : null}
      {active.episode ? (
        <EpisodeGuide card={active} currentTime={currentTime} fallbackArtwork={fallbackArtwork} />
      ) : null}
      {active.content.key_points.length ? (
        <ul className={styles.points}>
          {active.content.key_points.map((point, index) => (
            <li key={index}>{point}</li>
          ))}
        </ul>
      ) : null}
      {active.content.items.length ? (
        <ul className={styles.items}>
          {active.content.items.map((item, index) => {
            const link = safeLink(item.source_url);
            return (
              <li key={index}>
                <strong>{item.headline || item.artist}</strong>
                {item.event_date ? (
                  <time dateTime={item.event_date}>{concertDate(item.event_date, locale)}</time>
                ) : null}
                {item.venue || item.city ? (
                  <span>{[item.venue, item.city, item.country].filter(Boolean).join(" · ")}</span>
                ) : null}
                {link ? (
                  <a href={link} target="_blank" rel="noopener noreferrer">
                    {active.archetype === "concert_check" ? t("companion.eventLink") : t("companion.source")}{" "}
                    <span aria-hidden="true">↗</span>
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      <button
        className={styles.transcriptButton}
        type="button"
        aria-expanded={showTranscript}
        onClick={() => setShowTranscript((open) => !open)}
      >
        {showTranscript ? t("companion.hideTranscript") : t("companion.readTranscript")}
      </button>
      {showTranscript ? <div className={styles.transcript}>{active.transcript}</div> : null}
    </aside>
  );
}
