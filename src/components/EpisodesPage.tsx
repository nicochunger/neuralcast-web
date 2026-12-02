"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { CloseIcon } from "@/components/CloseIcon";
import { PodcastRssActions } from "@/components/PodcastRssActions";
import { SiteHeader } from "@/components/SiteHeader";
import { matchEpisode, tokenizeSearchQuery } from "@/lib/episodeSearch";
import { formatEpisodeNumber } from "@/lib/episodes";
import { useI18n } from "@/lib/i18n";
import { STATIONS } from "@/lib/stations";
import { formatTrackTime } from "@/lib/trackProgress";
import type { PublishedEpisode } from "@/types/episode";
import type { StationId } from "@/types/radio";
import styles from "./Episodes.module.css";

export function EpisodesPage({
  episodes,
  stationId,
  rssUrl,
  initialQuery = "",
  unavailable = false,
}: {
  episodes: PublishedEpisode[];
  stationId: StationId;
  rssUrl?: string;
  initialQuery?: string;
  unavailable?: boolean;
}) {
  const { t, locale } = useI18n();
  const [query, setQuery] = useState(initialQuery);
  const station = STATIONS.find((item) => item.id === stationId)!;
  const otherStation = STATIONS.find((item) => item.id !== stationId);
  const stationThemeClass = stationId === "neuralforge" ? styles.themeForge : styles.themeCast;

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery, stationId]);

  const languageNames = useMemo(() => {
    try {
      return new Intl.DisplayNames([locale], { type: "language" });
    } catch {
      return null;
    }
  }, [locale]);

  const getLanguageName = (language: string): string | undefined => {
    const code = language.split("-")[0];
    if (!code || !languageNames) return undefined;
    try {
      return languageNames.of(code);
    } catch {
      return undefined;
    }
  };

  // Number each series chronologically, then list newest first. Adding a new
  // episode leaves the existing episodes' numbers unchanged.
  const numbered = useMemo(() => {
    const chronological = episodes
      .filter((episode) => episode.station === stationId)
      .sort((a, b) => a.published_at.localeCompare(b.published_at) || a.id.localeCompare(b.id));
    return chronological
      .map((episode, index) => ({ episode, number: episode.episode_number ?? index + 1 }))
      .reverse();
  }, [episodes, stationId]);

  const tokens = useMemo(() => tokenizeSearchQuery(query), [query]);
  const isSearching = tokens.length > 0;

  const filtered = useMemo(() => {
    return numbered.flatMap(({ episode, number }) => {
      const languageName = getLanguageName(episode.language);
      const { matched, matchedTracks } = matchEpisode(episode, number, tokens, languageName);
      if (!matched) return [];
      return [{ episode, number, languageName, matchedTracks }];
    });
  }, [numbered, tokens, languageNames]);

  const otherStationMatches = useMemo(() => {
    if (!isSearching || !otherStation) return 0;
    const otherChronological = episodes
      .filter((episode) => episode.station === otherStation.id)
      .sort((a, b) => a.published_at.localeCompare(b.published_at) || a.id.localeCompare(b.id));
    let count = 0;
    for (let index = 0; index < otherChronological.length; index += 1) {
      const episode = otherChronological[index];
      const number = episode.episode_number ?? index + 1;
      const languageName = getLanguageName(episode.language);
      if (matchEpisode(episode, number, tokens, languageName).matched) {
        count += 1;
      }
    }
    return count;
  }, [episodes, isSearching, otherStation, tokens, languageNames]);

  const trimmedQuery = query.trim();

  return (
    <div className="appShell">
      <SiteHeader podcastStation={stationId} />
      <main
        className={`${styles.page} ${stationThemeClass}`}
        style={{ "--station-accent": station.accentColor } as CSSProperties}
      >
        <header className={styles.podcastHeader}>
          <div className={styles.podcastIntro}>
            <h1>{t("nav.podcasts")}</h1>
            <p>{t("episodes.intro")}</p>
          </div>
          <nav className={styles.seriesSelector} aria-label={t("podcasts.selectSeries")}>
            {STATIONS.map((item) => (
              <Link
                key={item.id}
                href={`/episodes?station=${item.id}`}
                className={`${styles.seriesOption} ${item.id === "neuralforge" ? styles.seriesForge : styles.seriesCast}`}
                aria-label={`${item.name} ${t("nav.podcasts")}`}
                aria-current={stationId === item.id ? "page" : undefined}
              >
                <img src={item.podcastArtworkImage} alt="" width={34} height={34} />
                <strong>{item.name}</strong>
              </Link>
            ))}
          </nav>
        </header>

        <div className={styles.seriesHeading}>
          <div className={styles.seriesTitleRow}>
            <h2>{station.name}</h2>
            <span className={styles.seriesCount}>
              {isSearching
                ? t("podcasts.searchResultsCount", {
                    count: String(filtered.length),
                    total: String(numbered.length),
                  })
                : `${numbered.length} ${t("episodes.title").toLocaleLowerCase(locale)}`}
            </span>
          </div>
          <div className={styles.seriesMeta}>
            <PodcastRssActions rssUrl={rssUrl} stationName={station.name} />
          </div>
        </div>

        {!unavailable && numbered.length > 0 ? (
          <div className={styles.searchBar}>
            <div className={styles.searchWrap}>
              <svg
                className={styles.searchIcon}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                focusable="false"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
              <input
                type="search"
                className={styles.searchInput}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && query.length > 0) {
                    event.preventDefault();
                    setQuery("");
                  }
                }}
                aria-label={t("podcasts.searchLabel")}
                placeholder={t("podcasts.searchPlaceholder")}
                autoComplete="off"
                spellCheck={false}
              />
              {query.length > 0 ? (
                <button
                  type="button"
                  className={styles.searchClearButton}
                  onClick={() => setQuery("")}
                  aria-label={t("podcasts.clearSearch")}
                >
                  <CloseIcon size={14} />
                </button>
              ) : null}
            </div>
            {isSearching && filtered.length > 0 && otherStation && otherStationMatches > 0 ? (
              <Link
                className={styles.crossStationHint}
                href={`/episodes?station=${otherStation.id}&q=${encodeURIComponent(trimmedQuery)}`}
              >
                {t("podcasts.otherStationMatches", {
                  count: String(otherStationMatches),
                  station: otherStation.name,
                })}{" "}
                →
              </Link>
            ) : null}
          </div>
        ) : null}

        {unavailable ? (
          <p className={styles.unavailableMessage} role="alert">{t("episodes.unavailable")}</p>
        ) : numbered.length === 0 ? (
          <div className={styles.empty}>
            <p>{t("episodes.empty")}</p>
            <Link href="/">{t("episodes.live")} →</Link>
          </div>
        ) : isSearching && filtered.length === 0 ? (
          <div className={styles.empty}>
            <p>{t("podcasts.noSearchResults", { station: station.name, query: trimmedQuery })}</p>
            <div className={styles.emptyActions}>
              <button
                type="button"
                className={styles.clearSearchButton}
                onClick={() => setQuery("")}
              >
                {t("podcasts.clearSearch")}
              </button>
              {otherStation && otherStationMatches > 0 ? (
                <Link
                  className={styles.crossStationHint}
                  href={`/episodes?station=${otherStation.id}&q=${encodeURIComponent(trimmedQuery)}`}
                >
                  {t("podcasts.otherStationMatches", {
                    count: String(otherStationMatches),
                    station: otherStation.name,
                  })}{" "}
                  →
                </Link>
              ) : null}
            </div>
          </div>
        ) : (
          <ol className={styles.episodeGrid} aria-label={`${station.name} · ${t("episodes.title")}`}>
            {filtered.map(({ episode, number, languageName, matchedTracks }, index) => {
              const isFeatured = !isSearching && index === 0;
              const dateText = new Date(episode.published_at).toLocaleDateString(locale, {
                timeZone: "UTC",
                day: "numeric",
                month: "short",
                year: "numeric",
              });
              const musicChapters = (episode.chapters ?? []).filter((chapter) => chapter.kind === "music");
              const featuredArtists = isFeatured
                ? Array.from(
                    new Map(
                      musicChapters
                        .map((chapter) => chapter.artist?.trim())
                        .filter((artist): artist is string => Boolean(artist))
                        .map((artist) => [artist.toLocaleLowerCase(), artist])
                    ).values()
                  )
                : [];
              const previewText = isSearching
                ? matchedTracks
                    .slice(0, 4)
                    .map((chapter) => (chapter.artist ? `${chapter.artist} - ${chapter.title}` : chapter.title))
                    .join(" · ")
                : featuredArtists.join(" · ");

              return (
                <li
                  key={episode.id}
                  value={number}
                  className={isFeatured ? styles.featuredItem : styles.archiveItem}
                >
                  <Link
                    className={isFeatured ? styles.featuredCard : styles.archiveCard}
                    href={`/episodes/${episode.station}/${episode.id}`}
                  >
                    <div className={isFeatured ? styles.featuredArtwork : styles.archiveArtwork}>
                      <img
                        src={station.podcastArtworkImage}
                        alt=""
                        width={isFeatured ? 220 : 84}
                        height={isFeatured ? 220 : 84}
                        loading={isFeatured ? "eager" : "lazy"}
                      />
                    </div>
                    <div className={styles.cardBody}>
                      <div className={styles.cardMetaRow}>
                        <time dateTime={episode.published_at}>{dateText}</time>
                        <span aria-hidden="true">·</span>
                        <span>{formatTrackTime(episode.duration)}</span>
                        {languageName ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{languageName}</span>
                          </>
                        ) : null}
                      </div>
                      <h3 className={isFeatured ? styles.featuredTitle : styles.archiveTitle}>
                        <span
                          className={styles.episodeNumber}
                          aria-label={t("podcasts.episodeNumber", { number: String(number) })}
                        >
                          {formatEpisodeNumber(number)}
                          <span className={styles.numberSeparator} aria-hidden="true"> · </span>
                        </span>
                        {episode.title}
                      </h3>
                      <p className={isFeatured ? styles.featuredDescription : styles.archiveDescription}>
                        {episode.description}
                      </p>
                      {previewText ? (
                        <p className={isFeatured ? styles.featuredTrackPreview : styles.matchedTrackPreview}>
                          {previewText}
                        </p>
                      ) : null}
                      <span className={isFeatured ? styles.featuredCta : styles.archiveCta} aria-hidden="true">
                        {isFeatured ? t("episodes.listen") : t("episodes.open")} →
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </main>
    </div>
  );
}
