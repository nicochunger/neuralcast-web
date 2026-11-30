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

function formatCooldown(seconds: number): string {
  if (seconds <= 0) return "None";
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem ? `${hours}h ${rem}m` : `${hours}h`;
}

export function AdminHostPolicy({ selectedChannelId }: { selectedChannelId: string | null }) {
  const [data, setData] = useState<PolicyResponse | null>(null);
  const [previewProfileId, setPreviewProfileId] = useState<string | null>(null);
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

  const activeChannelKey = activeChannel?.channel ?? null;
  useEffect(() => {
    setPreviewProfileId(null);
    setNotice(null);
  }, [activeChannelKey]);

  const selectedProfileId = previewProfileId ?? activeChannel?.host_profile ?? null;
  const previewProfile = data?.profiles.find((p) => p.id === selectedProfileId) ?? null;
  const isPreviewing = Boolean(
    activeChannel && previewProfile && previewProfile.id !== activeChannel.host_profile
  );
  const displayedCadence = previewProfile?.cadence ?? activeChannel?.cadence ?? null;

  async function applyProfile(profileId: string) {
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
      setPreviewProfileId(null);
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
                <h5>
                  {isPreviewing && previewProfile
                    ? `Previewing ${humanize(previewProfile.id)}`
                    : "Active profile"}
                </h5>
                {displayedCadence ? (
                  <p>
                    Wait {displayedCadence.wait_range_songs[0]}–{displayedCadence.wait_range_songs[1]} songs ·{" "}
                    {displayedCadence.speak_deadline_minutes} min max silence ·{" "}
                    {displayedCadence.cooldown_multiplier}× cooldowns
                  </p>
                ) : null}
              </div>
              <div className="adminSegmented" role="radiogroup" aria-label="Host profile">
                {data.profiles.map((profile) => {
                  const isSelected = selectedProfileId === profile.id;
                  const isLive = activeChannel.host_profile === profile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      disabled={saving}
                      title={isLive ? "Currently active" : undefined}
                      className={`adminSegmentedItem ${isSelected ? "isActive" : ""}`}
                      onClick={() => {
                        setPreviewProfileId(
                          profile.id === activeChannel.host_profile ? null : profile.id
                        );
                        setError(null);
                        setNotice(null);
                      }}
                    >
                      {humanize(profile.id)}
                      {isLive && isPreviewing ? (
                        <span className="adminSegmentedLiveDot" aria-hidden="true" />
                      ) : null}
                    </button>
                  );
                })}
              </div>
              {isPreviewing && previewProfile ? (
                <div className="adminProfilePreviewBar" role="region" aria-label="Confirm profile switch">
                  <p>
                    Previewing &ldquo;{humanize(previewProfile.id)}&rdquo;. Live profile is still &ldquo;
                    {humanize(activeChannel.host_profile)}&rdquo;.
                  </p>
                  <div className="adminProfilePreviewActions">
                    <button
                      type="button"
                      className="adminGhostButton"
                      disabled={saving}
                      onClick={() => setPreviewProfileId(null)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="adminPrimaryButton adminProfileSwitchButton"
                      disabled={saving}
                      onClick={() => void applyProfile(previewProfile.id)}
                    >
                      {saving ? "Switching…" : `Switch to ${humanize(previewProfile.id)}`}
                    </button>
                  </div>
                </div>
              ) : null}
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
                <p>
                  {isPreviewing && previewProfile
                    ? `Previewing automatic eligibility under "${humanize(previewProfile.id)}".`
                    : "Current automatic eligibility under the active profile."}
                </p>
              </div>
              <div className="adminArchetypeTableWrap">
                <table className="adminArchetypeTable">
                  <thead>
                    <tr>
                      <th scope="col">Archetype</th>
                      <th scope="col">Weight</th>
                      <th scope="col">Cooldown</th>
                      <th scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {automaticArchetypes.map((item) => {
                      const isEnabled =
                        isPreviewing && previewProfile
                          ? previewProfile.enabled_automatic_archetypes.includes(item.archetype) &&
                            !previewProfile.disabled_archetypes.includes(item.archetype)
                          : item.enabled;
                      const effectiveCooldownSeconds =
                        isPreviewing && previewProfile && activeChannel.cadence.cooldown_multiplier > 0
                          ? Math.round(
                              (item.cooldown_seconds / activeChannel.cadence.cooldown_multiplier) *
                                previewProfile.cadence.cooldown_multiplier
                            )
                          : item.cooldown_seconds;
                      const statusText = !isEnabled
                        ? "Disabled"
                        : item.remaining_seconds > 0
                          ? `${formatDuration(item.remaining_seconds)} left`
                          : "Ready";
                      const state = !isEnabled ? "disabled" : item.remaining_seconds > 0 ? "cooling" : "ready";
                      return (
                        <tr key={item.archetype} data-state={state}>
                          <td>
                            <strong>{humanize(item.archetype)}</strong>
                          </td>
                          <td className="adminArchetypeMetric">{Math.round(item.weight * 100)}%</td>
                          <td className="adminArchetypeMetric">{formatCooldown(effectiveCooldownSeconds)}</td>
                          <td>
                            <span className="adminCooldownState">{statusText}</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </section>
  );
}
