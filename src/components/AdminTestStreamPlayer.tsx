"use client";

import { useEffect, useRef, useState } from "react";
import { AdminStatusBadge, AdminStatusNotice } from "./AdminStatus";
import { adminText as t } from "@/lib/adminCopy";

const STREAM_URL =
  "https://neuralcast.duckdns.org/listen/neuralcast_shared_media_test/radio.mp3";
const PUBLIC_PAGE_URL =
  "https://neuralcast.duckdns.org/public/neuralcast_shared_media_test";

type TestPlayerState = "idle" | "loading" | "playing" | "error";

export function AdminTestStreamPlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playerState, setPlayerState] = useState<TestPlayerState>("idle");

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  async function togglePlayback() {
    if (playerState === "playing" || playerState === "loading") {
      audioRef.current?.pause();
      setPlayerState("idle");
      return;
    }

    const audio = audioRef.current ?? new Audio(STREAM_URL);
    audio.preload = "none";
    audioRef.current = audio;
    audio.onplaying = () => setPlayerState("playing");
    audio.onerror = () => setPlayerState("error");
    audio.onended = () => setPlayerState("idle");
    setPlayerState("loading");

    try {
      await audio.play();
    } catch {
      setPlayerState("error");
    }
  }

  const isActive = playerState === "playing" || playerState === "loading";

  return (
    <section
      className={`adminPreviewDeck ${playerState === "playing" ? "isPlaying" : ""}`}
      aria-label={t("admin.englishTestStream")}
    >
      <div className="adminPreviewBody">
        <div className="adminPreviewArtwork">
          <img src="/images/neuralcast-art.webp" alt="" width={144} height={144} />
        </div>

        <div className="adminPreviewContent">
          <div className="adminPreviewHeader">
            <h2>{t("admin.englishTestStream")}</h2>
            <div role="status">
              <AdminStatusBadge
                tone={
                  playerState === "error"
                    ? "error"
                    : playerState === "loading"
                      ? "running"
                      : playerState === "playing"
                        ? "success"
                        : "neutral"
                }
              >
                {playerState === "error"
                  ? "Playback failed"
                  : playerState === "loading"
                    ? "Connecting"
                    : playerState === "playing"
                      ? "Playing"
                      : "Ready to preview"}
              </AdminStatusBadge>
            </div>
          </div>

          <p className="adminPreviewDescription">{t("admin.englishTestStreamDescription")}</p>

          {playerState === "error" ? (
            <AdminStatusNotice tone="error">{t("admin.testStreamError")}</AdminStatusNotice>
          ) : null}

          <div className="adminPreviewActions">
            <button
              className={`adminPreviewPlayButton ${isActive ? "isActive" : ""}`}
              type="button"
              onClick={() => void togglePlayback()}
              aria-pressed={isActive}
            >
              {isActive ? (
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <rect x="3" y="3" width="10" height="10" rx="2" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                  <path d="M4.2 2.6a.75.75 0 0 1 1.13-.65l8.2 5.4a.75.75 0 0 1 0 1.25l-8.2 5.4A.75.75 0 0 1 4.2 13.4V2.6Z" />
                </svg>
              )}
              {isActive ? t("admin.stopEnglishTest") : t("admin.playEnglishTest")}
            </button>

            <a
              className="adminPreviewLink"
              href={PUBLIC_PAGE_URL}
              target="_blank"
              rel="noreferrer"
            >
              {t("admin.openPublicPage")}
            </a>
          </div>
        </div>
      </div>

      <div className="adminPreviewFooter">
        <span>Direct test mount</span>
        <span className="adminPreviewEndpoint">{STREAM_URL}</span>
      </div>
    </section>
  );
}
