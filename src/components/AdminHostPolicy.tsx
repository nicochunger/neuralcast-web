"use client";

import { useEffect, useState } from "react";
import { AdminStatusBadge, AdminStatusNotice } from "./AdminStatus";

interface ProfileSummary {
  id: string;
  cadence: {
    wait_range_songs: [number, number];
    speak_deadline_minutes: number;
    cooldown_multiplier: number;
  };
  enabled_automatic_archetypes: string[];
  disabled_archetypes: string[];
}

interface ChannelPolicy {
  channel: string;
  brand: string;
  locale: string;
  enabled: boolean;
  azuracast_station: string;
  host_profile: string;
  cadence: {
    wait_range_songs: [number, number];
    speak_deadline_minutes: number;
    cooldown_multiplier: number;
  };
  runtime: {
    songs_since_last_spoken: number | null;
    songs_until_next_speak: number | null;
    songs_remaining: number | null;
    last_spoken_ts: number | null;
    next_speak_deadline_ts: number | null;
    seconds_until_deadline: number | null;
    recent_archetypes: string[];
  };
  archetypes: Array<{
    archetype: string;
    enabled: boolean;
    automatic: boolean;
    weight: number;
    cooldown_seconds: number;
    cooldown_until: number | null;
    remaining_seconds: number;
  }>;
}

interface PolicyResponse {
  profiles: ProfileSummary[];
  channels: ChannelPolicy[];
}

function humanize(value: string): string {
  return value
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatDuration(seconds: number | null): string {
  if (seconds === null) return "—";
  if (seconds <= 0) return "Due now";
  const mins = Math.ceil(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem ? `${hours}h ${rem}m` : `${hours}h`;
}

export function AdminHostPolicy({ selectedChannelId }: { selectedChannelId: string | null }) {
  const [data, setData] = useState<PolicyResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load() {
      try {
        const response = await fetch("/api/admin/host/policy", { cache: "no-store" });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Unable to load host policy.");
        if (!stopped) {
          setData(payload as PolicyResponse);
          setError(null);
        }
      } catch (cause) {
        if (!stopped) {
          setError(cause instanceof Error ? cause.message : "Unable to load host policy.");
        }
      } finally {
        if (!stopped) {
          setLoading(false);
          timer = setTimeout(() => void load(), 20_000);
        }
      }
    }

    void load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  const enabledChannels = data?.channels.filter((ch) => ch.enabled) ?? [];
  const activeChannel =
    data?.channels.find((ch) => ch.channel === selectedChannelId) ??
    enabledChannels[0] ??
    data?.channels[0] ??
    null;

  async function selectProfile(profileId: string) {
    if (!activeChannel || saving || activeChannel.host_profile === profileId) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/host/policy", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: activeChannel.channel, host_profile: profileId })
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.detail || payload.error || "Unable to update host profile.");
      }
      const updated = payload.channel as ChannelPolicy;
      setData((current) =>
        current
          ? {
              ...current,
              channels: current.channels.map((ch) => (ch.channel === updated.channel ? updated : ch))
            }
          : current
      );
      setNotice(`Switched ${updated.channel} to "${updated.host_profile}". Applies automatically on the next 1-minute cycle.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update host profile.");
    } finally {
      setSaving(false);
    }
  }

  const automaticArchetypes = activeChannel?.archetypes.filter((item) => item.automatic) ?? [];

  return (
    <section className="adminPanel adminOperationPanel" aria-label="Host cadence and profile">
      <div className="adminOperationHeader">
        <div>
          <h2>Host cadence &amp; profile</h2>
          <p>
            {activeChannel
              ? `Live spacing, cooldowns, and profile for ${activeChannel.channel}.`
              : "Inspect live host spacing and switch cadence profiles."}
          </p>
        </div>
        {activeChannel ? (
          <AdminStatusBadge tone="running">{activeChannel.host_profile}</AdminStatusBadge>
        ) : null}
      </div>

      <div className="adminOperationBody">
        {loading && !data ? <p>Loading host cadence policy…</p> : null}
        {error ? <AdminStatusNotice tone="error">{error}</AdminStatusNotice> : null}
        {notice ? <AdminStatusNotice tone="success">{notice}</AdminStatusNotice> : null}

        {activeChannel && data ? (
          <>
            <div className="adminSubsection">
              <div className="adminSectionHeading">
                <h5>Active profile</h5>
                <p>
                  Wait {activeChannel.cadence.wait_range_songs[0]}–{activeChannel.cadence.wait_range_songs[1]} songs ·{" "}
                  {activeChannel.cadence.speak_deadline_minutes} min max silence ·{" "}
                  {activeChannel.cadence.cooldown_multiplier}× cooldowns
                </p>
              </div>
              <div className="adminSegmented" role="radiogroup" aria-label="Host profile">
                {data.profiles.map((profile) => {
                  const isActive = activeChannel.host_profile === profile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      role="radio"
                      aria-checked={isActive}
                      disabled={saving}
                      className={`adminSegmentedItem ${isActive ? "isActive" : ""}`}
                      onClick={() => void selectProfile(profile.id)}
                    >
                      {humanize(profile.id)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="adminCadenceStats">
              <div className="adminCadenceStat">
                <span>Songs until next break</span>
                <strong>
                  {activeChannel.runtime.songs_remaining !== null
                    ? `${activeChannel.runtime.songs_remaining}`
                    : "—"}
                </strong>
                <small>
                  {activeChannel.runtime.songs_since_last_spoken ?? 0} of{" "}
                  {activeChannel.runtime.songs_until_next_speak ?? "—"} played
                </small>
              </div>
              <div className="adminCadenceStat">
                <span>Silence deadline</span>
                <strong>{formatDuration(activeChannel.runtime.seconds_until_deadline)}</strong>
                <small>
                  {activeChannel.runtime.last_spoken_ts
                    ? `Last spoke ${new Date(activeChannel.runtime.last_spoken_ts * 1000).toLocaleTimeString("en-GB", {
                        hour: "2-digit",
                        minute: "2-digit"
                      })}`
                    : "No recent break recorded"}
                </small>
              </div>
            </div>

            <div className="adminSubsection">
              <div className="adminSectionHeading">
                <h5>Archetype cooldowns</h5>
                <p>Current automatic eligibility under the selected profile.</p>
              </div>
              <div className="adminCooldownGrid">
                {automaticArchetypes.map((item) => {
                  const statusText = !item.enabled
                    ? "Disabled"
                    : item.remaining_seconds > 0
                      ? `${formatDuration(item.remaining_seconds)} left`
                      : "Ready";
                  const state = !item.enabled ? "disabled" : item.remaining_seconds > 0 ? "cooling" : "ready";
                  return (
                    <div key={item.archetype} className="adminCooldownItem" data-state={state}>
                      <div>
                        <strong>{humanize(item.archetype)}</strong>
                        <small>{Math.round(item.weight * 100)}% weight</small>
                      </div>
                      <span className="adminCooldownState">{statusText}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
