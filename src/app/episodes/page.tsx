import type { Metadata } from "next";
import { getEpisodes, podcastFeedUrl } from "@/lib/episodes";
import { isStationId } from "@/lib/stations";
import { EpisodesPage } from "@/components/EpisodesPage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Podcasts · NeuralCast", description: "Independent podcasts from NeuralCast and NeuralForge: musical journeys with AI hosts." };

type Props = { searchParams: Promise<{ station?: string; q?: string }> };
export default async function Page({ searchParams }: Props) {
  const { station, q } = await searchParams;
  const requested = station && isStationId(station) ? station : undefined;
  const initialQuery = typeof q === "string" ? q : "";
  try {
    const episodes = await getEpisodes();
    const stationId = requested ?? episodes[0]?.station ?? "neuralforge";
    return (
      <EpisodesPage
        episodes={episodes}
        stationId={stationId}
        rssUrl={podcastFeedUrl(stationId)}
        initialQuery={initialQuery}
      />
    );
  } catch {
    const stationId = requested ?? "neuralforge";
    return (
      <EpisodesPage
        episodes={[]}
        stationId={stationId}
        rssUrl={podcastFeedUrl(stationId)}
        initialQuery={initialQuery}
        unavailable
      />
    );
  }
}
