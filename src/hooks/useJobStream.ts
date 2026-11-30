"use client";

import { useEffect, useState } from "react";
import type { HostAdminJob } from "@/types/hostAdmin";

function normalizeJobPayload(payload: Record<string, unknown>, fallbackJobId: string): HostAdminJob {
  const scheduleRaw = payload.schedule_options;
  const scheduleObj =
    scheduleRaw && typeof scheduleRaw === "object" && !Array.isArray(scheduleRaw)
      ? (scheduleRaw as Record<string, unknown>)
      : undefined;

  return {
    jobId: typeof payload.job_id === "string" ? payload.job_id : fallbackJobId,
    operation: typeof payload.operation === "string" ? payload.operation : "force_archetype",
    station: typeof payload.station === "string" ? payload.station : "",
    archetype: typeof payload.archetype === "string" ? payload.archetype : undefined,
    trackFocus: typeof payload.track_focus === "string" ? payload.track_focus : undefined,
    dryRun: payload.dry_run === true,
    scheduleOptions: scheduleObj
      ? {
          forceApply: scheduleObj.force_apply === true,
          seedMode: typeof scheduleObj.seed_mode === "string" ? scheduleObj.seed_mode : undefined,
          seedSalt: typeof scheduleObj.seed_salt === "string" ? scheduleObj.seed_salt : undefined,
          weekStartDate: typeof scheduleObj.week_start_date === "string" ? scheduleObj.week_start_date : undefined,
          openRatioMin: typeof scheduleObj.open_ratio_min === "number" ? scheduleObj.open_ratio_min : undefined,
          openRatioMax: typeof scheduleObj.open_ratio_max === "number" ? scheduleObj.open_ratio_max : undefined,
          minOpenSlots: typeof scheduleObj.min_open_slots === "number" ? scheduleObj.min_open_slots : undefined,
          maxOpenSlots: typeof scheduleObj.max_open_slots === "number" ? scheduleObj.max_open_slots : undefined,
          minBlockMinutes: typeof scheduleObj.min_block_minutes === "number" ? scheduleObj.min_block_minutes : undefined,
          maxBlockMinutes: typeof scheduleObj.max_block_minutes === "number" ? scheduleObj.max_block_minutes : undefined
        }
      : undefined,
    status: typeof payload.status === "string" ? payload.status : "unknown",
    acceptedAt: typeof payload.accepted_at === "string" ? payload.accepted_at : undefined,
    startedAt: typeof payload.started_at === "string" ? payload.started_at : undefined,
    finishedAt: typeof payload.finished_at === "string" ? payload.finished_at : undefined,
    exitCode: typeof payload.exit_code === "number" ? payload.exit_code : undefined,
    logTail: typeof payload.log_tail === "string" ? payload.log_tail : undefined
  };
}

export function isTerminalJob(status: string | undefined): boolean {
  const normalized = (status || "").toLowerCase();
  return normalized === "succeeded" || normalized === "failed";
}

export function useJobStream({
  jobId,
  active,
  revision,
  onUpdate,
  onTerminal
}: {
  jobId: string | undefined;
  active: boolean;
  revision: number;
  onUpdate: (job: HostAdminJob) => void;
  onTerminal: (job: HostAdminJob) => void;
}) {
  const [transport, setTransport] = useState<"idle" | "sse" | "poll">("idle");
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  useEffect(() => {
    if (!active || !jobId) {
      setTransport("idle");
      return;
    }

    let stopped = false;
    let source: EventSource | null = null;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    let failures = 0;

    function handleJob(job: HostAdminJob) {
      if (stopped) return;
      failures = 0;
      setError(null);
      setLastUpdated(new Date().toLocaleTimeString("en-GB"));
      onUpdate(job);
      if (isTerminalJob(job.status)) {
        stopped = true;
        source?.close();
        clearTimeout(pollTimer);
        setTransport("idle");
        onTerminal(job);
      }
    }

    async function pollOnce() {
      if (stopped) return;
      clearTimeout(pollTimer);
      setTransport("poll");
      controller?.abort();
      controller = new AbortController();
      const timeout = setTimeout(() => controller?.abort(), 20_000);
      try {
        const response = await fetch(`/api/admin/host/jobs/${encodeURIComponent(jobId!)}`, {
          cache: "no-store",
          signal: controller.signal
        });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Unable to refresh job.");
        handleJob(payload as HostAdminJob);
      } catch (cause) {
        if (!stopped) {
          failures++;
          setError(`${cause instanceof Error ? cause.message : "Connection interrupted."} Retrying automatically…`);
        }
      } finally {
        clearTimeout(timeout);
        if (!stopped) {
          pollTimer = setTimeout(() => void pollOnce(), Math.min(3000 * 2 ** failures, 25000));
        }
      }
    }

    if (typeof EventSource !== "undefined") {
      setTransport("sse");
      source = new EventSource(`/api/admin/host/jobs/${encodeURIComponent(jobId)}/stream`);
      source.addEventListener("status", (event) => {
        try {
          const parsed = JSON.parse((event as MessageEvent).data) as Record<string, unknown>;
          handleJob(normalizeJobPayload(parsed, jobId));
        } catch {
          // Ignore malformed frame and let next update recover.
        }
      });
      source.onerror = () => {
        if (stopped) return;
        source?.close();
        source = null;
        void pollOnce();
      };
    } else {
      void pollOnce();
    }

    return () => {
      stopped = true;
      source?.close();
      clearTimeout(pollTimer);
      controller?.abort();
    };
  }, [active, jobId, revision]);

  return { transport, error, lastUpdated };
}
