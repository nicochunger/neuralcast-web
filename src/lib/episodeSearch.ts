import { formatEpisodeNumber } from "@/lib/episodes";
import type { PublishedEpisode } from "@/types/episode";
import type { EpisodeChapter } from "@/types/hostCompanion";

export interface EpisodeMatchResult {
  matched: boolean;
  matchedTracks: EpisodeChapter[];
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenizeSearchQuery(query: string): string[] {
  const normalized = normalizeSearchText(query);
  if (!normalized) return [];
  return normalized.split(" ").filter(Boolean);
}

export function buildEpisodeSearchCorpus(
  episode: PublishedEpisode,
  number: number,
  languageName?: string
): string {
  const parts: Array<string | undefined | null> = [
    episode.title,
    episode.description,
    formatEpisodeNumber(number),
    String(number),
    episode.language,
    languageName,
    episode.published_at.slice(0, 4),
  ];

  for (const chapter of episode.chapters ?? []) {
    parts.push(
      chapter.title,
      chapter.artist,
      chapter.album,
      chapter.year,
      chapter.rationale,
      chapter.summary,
      ...(chapter.key_points ?? [])
    );
  }

  return normalizeSearchText(parts.filter(Boolean).join(" "));
}

export function matchEpisode(
  episode: PublishedEpisode,
  number: number,
  tokens: string[],
  languageName?: string
): EpisodeMatchResult {
  if (tokens.length === 0) {
    return { matched: true, matchedTracks: [] };
  }

  const corpus = buildEpisodeSearchCorpus(episode, number, languageName);
  if (!tokens.every((token) => corpus.includes(token))) {
    return { matched: false, matchedTracks: [] };
  }

  const matchedTracks = (episode.chapters ?? []).filter((chapter) => {
    if (chapter.kind !== "music") return false;
    const trackText = normalizeSearchText(
      [chapter.artist, chapter.title, chapter.album, chapter.year, chapter.rationale]
        .filter(Boolean)
        .join(" ")
    );
    return tokens.some((token) => trackText.includes(token));
  });

  return { matched: true, matchedTracks };
}
