import { cachedFetch } from "@/lib/serverCache";
import { AZURACAST_BASE_URL, getDefaultHostChannel } from "@/lib/stations";
import type { PlayedTrack, Station, StationHostChannel, StationNowPlaying } from "@/types/radio";

type JsonObject = Record<string, unknown>;

const NOW_PLAYING_TTL_MS = 5_000;
const NOW_PLAYING_TIMEOUT_MS = 10_000;

export async function fetchNowPlaying(
  station: Station,
  hostChannel: StationHostChannel = getDefaultHostChannel(station)
): Promise<StationNowPlaying> {
  return cachedFetch(`nowplaying:${hostChannel.azuracastStationSlug}`, NOW_PLAYING_TTL_MS, async () => {
    const response = await fetch(`${AZURACAST_BASE_URL}/api/nowplaying/${hostChannel.azuracastStationSlug}`, {
      cache: "no-store",
      headers: {
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(NOW_PLAYING_TIMEOUT_MS)
    });

    if (!response.ok) {
      throw new Error(`Now-playing request failed with ${response.status}.`);
    }

    const payload = (await response.json()) as unknown;
    return normalizeNowPlaying(station, hostChannel, payload);
  });
}

function normalizeNowPlaying(
  station: Station,
  hostChannel: StationHostChannel,
  payload: unknown
): StationNowPlaying {
  const root = asObject(payload);
  const nowPlaying = asObject(root.now_playing);
  const song = asObject(nowPlaying.song);
  const stationPayload = asObject(root.station);
  const listeners = asObject(root.listeners);
  const history = parseSongHistory(root.song_history ?? nowPlaying.song_history);

  const artist = readString(song.artist);
  const title = readString(song.title);
  const album = readString(song.album);
  const text = readString(song.text) ?? formatTrack(artist, title);
  const stationName = readString(stationPayload.name) ?? station.name;
  const listenerCount = parseListenerCount(listeners);

  return {
    stationId: station.id,
    hostChannelId: hostChannel.id,
    stationName,
    text,
    artist,
    title,
    album,
    genre: readString(song.genre),
    art: readString(song.art),
    listeners: listenerCount,
    songId: readIdentifier(song.id),
    playedAt: parseNumber(nowPlaying.played_at),
    duration: parsePositiveNumber(nowPlaying.duration),
    history,
    fetchedAt: new Date().toISOString()
  };
}

function parseSongHistory(value: unknown): PlayedTrack[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((entry, index) => {
    const historyEntry = asObject(entry);
    const song = asObject(historyEntry.song);
    const artist = readString(song.artist);
    const title = readString(song.title);
    const album = readString(song.album);
    const text = readString(song.text) ?? formatTrack(artist, title);
    const playedAt = parseNumber(historyEntry.played_at);

    if (!text && !artist && !title) {
      return [];
    }

    return [
      {
        id:
          readIdentifier(historyEntry.sh_id) ??
          readIdentifier(historyEntry.id) ??
          `${playedAt ?? "unknown"}-${artist ?? ""}-${title ?? text ?? index}`,
        songId: readIdentifier(song.id),
        playedAt,
        text,
        artist,
        title,
        album,
        genre: readString(song.genre),
        art: readString(song.art)
      }
    ];
  });
}

function parseListenerCount(listeners: JsonObject): number | undefined {
  const current = parseNumber(listeners.current);
  const total = parseNumber(listeners.total);
  const value = current ?? total;
  return value === undefined ? undefined : Math.max(0, value);
}

function parsePositiveNumber(value: unknown): number | undefined {
  const parsed = parseNumber(value);
  return parsed !== undefined && parsed > 0 ? parsed : undefined;
}

function formatTrack(artist?: string, title?: string): string | undefined {
  if (artist && title) {
    return `${artist} - ${title}`;
  }

  return title ?? artist;
}

function parseNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.trunc(value);
  }

  if (typeof value === "string") {
    const parsed = Number.parseInt(value, 10);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  return undefined;
}

function readString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

function readIdentifier(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(Math.trunc(value));
  }

  return readString(value);
}

function asObject(value: unknown): JsonObject {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as JsonObject)
    : {};
}
