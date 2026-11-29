"use client";

import { useEffect, useState } from "react";
import { AdminStatusNotice } from "./AdminStatus";
import { STATIONS } from "@/lib/stations";

type Listener = {
  ip?: string;
  connected_on?: number;
  connected_time?: number;
  device?: { client?: string; browser_family?: string; os_family?: string };
  location?: { country?: string; city?: string; description?: string };
};

type Report = { listeners: Listener[]; fetchedAt: string };

const channels = STATIONS.flatMap((station) =>
  station.hostChannels.map((channel) => ({
    ...channel,
    stationId: station.id,
    stationName: station.name,
    artwork: station.artworkImage,
    label: `${station.name} · ${channel.locale}`
  }))
);

const RANGE_OPTIONS = [
  { value: "live", label: "Live now" },
  { value: "1", label: "24 hours" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" }
] as const;

export function AdminListeners() {
  const [channel, setChannel] = useState(channels[0].id);
  const [range, setRange] = useState("live");
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState(0);

  const activeChannel = channels.find((item) => item.id === channel) ?? channels[0];
  const themeClass = activeChannel.stationId === "neuralforge" ? "adminTheme-neuralforge" : "adminTheme-neuralcast";

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    setReport(null);
    setPage(0);
    setError(null);

    function scheduleNext() {
      clearTimeout(timer);
      if (stopped || document.hidden) return;
      timer = setTimeout(() => {
        if (!stopped && !document.hidden) void refresh();
      }, range === "live" ? 15000 : 60000);
    }

    async function refresh() {
      clearTimeout(timer);
      controller?.abort();
      setLoading(true);
      const requestController = new AbortController();
      controller = requestController;
      const timeout = setTimeout(() => requestController.abort(), 20000);
      try {
        const response = await fetch(`/api/admin/listeners?channel=${encodeURIComponent(channel)}&range=${range}`, {
          cache: "no-store",
          signal: requestController.signal
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to load listeners.");
        if (!stopped && !requestController.signal.aborted) {
          setReport(data);
          setPage((value) => Math.min(value, Math.max(0, Math.ceil(data.listeners.length / 25) - 1)));
          setError(null);
        }
      } catch (cause) {
        if (!stopped && !requestController.signal.aborted) {
          setError(cause instanceof Error ? cause.message : "Unable to load listeners.");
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
  }, [channel, range, revision]);

  const listeners = report?.listeners || [];
  const countries = new Map<string, number>();
  listeners.forEach((listener) => {
    const name = listener.location?.country || "Unknown";
    countries.set(name, (countries.get(name) || 0) + 1);
  });
  const locations = [...countries].sort((a, b) => b[1] - a[1]);
  const duration = listeners.reduce((sum, listener) => sum + (listener.connected_time || 0), 0);

  return (
    <div className={`adminAudience ${themeClass}`}>
      <section className="adminAudienceFilters" aria-label="Listener filters">
        <div className="adminAudienceFilterGroup">
          <div className="adminRangeGroup">
            <span className="adminRangeLabel">Channel</span>
            <div className="adminSegmented" role="radiogroup" aria-label="Channel">
              {channels.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={channel === item.id}
                  className={`adminSegmentedItem ${channel === item.id ? "isActive" : ""}`}
                  onClick={() => setChannel(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="adminRangeGroup">
            <span className="adminRangeLabel">Time range</span>
            <div className="adminSegmented" role="radiogroup" aria-label="Time range">
              {RANGE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={range === option.value}
                  className={`adminSegmentedItem ${range === option.value ? "isActive" : ""}`}
                  onClick={() => setRange(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          className="adminGhostButton"
          disabled={loading}
          onClick={() => setRevision((value) => value + 1)}
        >
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </section>

      <AdminStatusNotice tone={error ? "error" : loading ? "running" : "neutral"}>
        {error ||
          (report
            ? `${
                range === "live"
                  ? "Live report · Refreshes every 15 seconds"
                  : "Historical report · Unique listeners within the selected period"
              } · Updated ${new Date(report.fetchedAt).toLocaleTimeString("en-GB")}`
            : "Connecting to AzuraCast…")}
        {error && report ? " Showing the last successful report; retrying automatically." : ""}
      </AdminStatusNotice>

      {report ? (
        <>
          <div className="adminMetricGrid">
            <Metric
              primary
              label={range === "live" ? "Listening now" : "Unique listeners"}
              value={String(listeners.length)}
              detail={range === "live" ? "Connected to this channel" : "As grouped by AzuraCast"}
            />
            <Metric
              label="Countries"
              value={String(locations.filter(([name]) => name !== "Unknown").length)}
              detail="From available location data"
            />
            <Metric
              label="Average listening time"
              value={`${Math.round(duration / Math.max(1, listeners.length) / 60)} min`}
              detail="Per listener in this report"
            />
          </div>

          <section className="adminPanel">
            <div className="adminPanelHeader">
              <h3>Where people tune in</h3>
              <span className="adminPanelHeaderMeta">Location may be unavailable or approximate.</span>
            </div>
            {locations.length ? (
              <div className="adminCountryGrid">
                {locations.slice(0, 10).map(([name, count]) => (
                  <div className="adminCountry" key={name}>
                    <div>
                      <strong>{name}</strong>
                      <span>
                        {count} · {Math.round((count / listeners.length) * 100)}%
                      </span>
                    </div>
                    <div className="adminCountryTrack">
                      <span style={{ width: `${(count / listeners.length) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p>No listeners recorded for this selection.</p>
            )}
          </section>

          <section className="adminPanel">
            <div className="adminPanelHeader">
              <h3>{range === "live" ? "Who’s tuned in" : "Listener history"}</h3>
              <span className="adminPanelHeaderMeta">
                {listeners.length} {listeners.length === 1 ? "listener" : "listeners"}
              </span>
            </div>

            {listeners.length ? (
              <div className="adminTableScroll">
                <table className="adminListenerTable">
                  <thead>
                    <tr>
                      <th>Listener</th>
                      <th>Location</th>
                      <th>Device / player</th>
                      <th>Connected</th>
                      <th>Listening time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {listeners.slice(page * 25, (page + 1) * 25).map((listener, index) => (
                      <tr key={`${listener.ip}-${index}`}>
                        <td>{listener.ip || "Unknown"}</td>
                        <td>
                          {[listener.location?.city, listener.location?.country].filter(Boolean).join(", ") || "Unknown"}
                        </td>
                        <td>
                          {listener.device?.client || listener.device?.browser_family || "Unknown"}
                          {listener.device?.os_family ? <small>{listener.device.os_family}</small> : null}
                        </td>
                        <td>
                          {listener.connected_on ? new Date(listener.connected_on * 1000).toLocaleString("en-GB") : "—"}
                        </td>
                        <td>{Math.round((listener.connected_time || 0) / 60)} min</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>
                No connections to show. Try another channel or a longer time range. History depends on AzuraCast’s
                analytics retention settings.
              </p>
            )}

            {listeners.length > 25 ? (
              <div className="adminPagination">
                <button
                  type="button"
                  className="adminGhostButton"
                  disabled={page === 0}
                  onClick={() => setPage((value) => value - 1)}
                >
                  Previous
                </button>
                <span>
                  Page {page + 1} of {Math.ceil(listeners.length / 25)}
                </span>
                <button
                  type="button"
                  className="adminGhostButton"
                  disabled={(page + 1) * 25 >= listeners.length}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Next
                </button>
              </div>
            ) : null}
          </section>
        </>
      ) : null}
    </div>
  );
}

function Metric({
  label,
  value,
  detail,
  primary = false
}: {
  label: string;
  value: string;
  detail: string;
  primary?: boolean;
}) {
  return (
    <section className={`adminPanel adminMetric ${primary ? "adminMetricPrimary" : ""}`}>
      <p className="adminMetricLabel">{label}</p>
      <strong>{value}</strong>
      <small>{detail}</small>
    </section>
  );
}
