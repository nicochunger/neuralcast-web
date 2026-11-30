"use client";

import { useEffect, useState } from "react";
import { AdminStatusNotice } from "./AdminStatus";

interface HealthPayload {
  status: "healthy" | "warning" | "degraded";
  checked_at: string;
  alerts: Array<{ level: string; source: string; message: string }>;
  system: {
    disk: { used_gb: number | null; total_gb: number | null; free_gb: number | null; percent: number | null };
    memory: { used_mb: number | null; total_mb: number | null; percent: number | null };
    load_average: number[];
    uptime_seconds: number | null;
  };
  services: Array<{ id: string; label: string; status: string; healthy: boolean }>;
  channels: Array<{
    channel: string;
    brand: string;
    locale: string;
    host_profile: string;
    last_spoken_age_minutes: number | null;
    songs_remaining: number | null;
  }>;
  maintenance: Array<{
    id: string;
    label: string;
    present: boolean;
    updated_at: string | null;
    age_hours: number | null;
  }>;
  jobs: {
    running_count: number;
    failed_24h_count: number;
  };
}

function formatAge(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${Math.round(minutes)}m ago`;
  const hours = Math.floor(minutes / 60);
  const rem = Math.round(minutes % 60);
  return rem ? `${hours}h ${rem}m ago` : `${hours}h ago`;
}

function formatUptime(seconds: number | null): string {
  if (seconds === null) return "—";
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  return days > 0 ? `${days}d ${hours}h` : `${hours}h`;
}

export function AdminHealthStrip() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load() {
      try {
        const response = await fetch("/api/admin/health", { cache: "no-store" });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Health check unavailable.");
        if (!stopped) {
          setHealth(payload as HealthPayload);
          setError(null);
        }
      } catch (cause) {
        if (!stopped) {
          setError(cause instanceof Error ? cause.message : "Health check unavailable.");
        }
      } finally {
        if (!stopped) {
          timer = setTimeout(() => void load(), 30_000);
        }
      }
    }

    const handleVisibility = () => {
      if (!document.hidden && !stopped) {
        clearTimeout(timer);
        void load();
      }
    };

    if (!document.hidden) void load();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  if (!health && !error) return null;

  const tone = error ? "error" : health?.status === "degraded" ? "error" : health?.status === "warning" ? "warning" : "success";
  const activeServices = health?.services.filter((svc) => svc.healthy).length ?? 0;
  const totalServices = health?.services.length ?? 0;

  return (
    <section className="adminHealthStrip" aria-label="Station and VPS health">
      <div className="adminHealthBar">
        <div className="adminHealthSummary">
          <span className="adminHealthDot" data-tone={tone} aria-hidden="true" />
          <strong className="adminHealthTitle">
            {error
              ? "Health check unreachable"
              : health?.status === "healthy"
                ? "All systems nominal"
                : `${health?.alerts.length ?? 1} active alert${(health?.alerts.length ?? 1) === 1 ? "" : "s"}`}
          </strong>
        </div>

        {health ? (
          <div className="adminHealthMetrics">
            <span>
              Services <strong>{activeServices}/{totalServices}</strong>
            </span>
            {health.system.disk.percent !== null ? (
              <span>
                Disk <strong>{health.system.disk.percent}%</strong>
              </span>
            ) : null}
            {health.system.memory.percent !== null ? (
              <span>
                RAM <strong>{health.system.memory.percent}%</strong>
              </span>
            ) : null}
            {health.jobs.running_count > 0 ? (
              <span>
                Jobs <strong>{health.jobs.running_count} running</strong>
              </span>
            ) : null}
          </div>
        ) : null}

        <button
          type="button"
          className="adminHealthToggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? "Hide details" : "Details"}
        </button>
      </div>

      {expanded ? (
        <div className="adminHealthDetails">
          {error ? <AdminStatusNotice tone="error">{error}</AdminStatusNotice> : null}
          {health?.alerts.map((alert, idx) => (
            <AdminStatusNotice key={idx} tone={alert.level === "error" ? "error" : "warning"}>
              {alert.message}
            </AdminStatusNotice>
          ))}

          {health ? (
            <div className="adminHealthGrid">
              <div className="adminHealthBlock">
                <h4>Services</h4>
                <ul className="adminHealthList">
                  {health.services.map((svc) => (
                    <li key={svc.id}>
                      <span>{svc.label}</span>
                      <strong data-healthy={svc.healthy ? "true" : "false"}>{svc.status}</strong>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="adminHealthBlock">
                <h4>Active host channels</h4>
                <ul className="adminHealthList">
                  {health.channels.map((ch) => (
                    <li key={ch.channel}>
                      <span>
                        {ch.channel} ({ch.host_profile})
                      </span>
                      <strong>
                        {formatAge(ch.last_spoken_age_minutes)}
                        {ch.songs_remaining !== null ? ` · ${ch.songs_remaining} songs left` : ""}
                      </strong>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="adminHealthBlock">
                <h4>VPS & maintenance</h4>
                <ul className="adminHealthList">
                  <li>
                    <span>Disk free</span>
                    <strong>
                      {health.system.disk.free_gb ?? "—"} / {health.system.disk.total_gb ?? "—"} GB
                    </strong>
                  </li>
                  <li>
                    <span>Memory</span>
                    <strong>
                      {health.system.memory.used_mb ?? "—"} / {health.system.memory.total_mb ?? "—"} MB
                    </strong>
                  </li>
                  <li>
                    <span>Uptime</span>
                    <strong>{formatUptime(health.system.uptime_seconds)}</strong>
                  </li>
                  {health.maintenance.map((item) => (
                    <li key={item.id}>
                      <span>{item.label}</span>
                      <strong>{item.age_hours !== null ? `${item.age_hours}h ago` : "No log"}</strong>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
