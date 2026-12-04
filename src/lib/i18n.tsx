"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import {
  LOCALE_COOKIE_KEY,
  LOCALE_STORAGE_KEY,
  isLocale,
  resolvePreferredLocale,
  type Locale,
} from "@/lib/locale";
import type { ScheduleSegment, StationId } from "@/types/radio";

export type TranslationKey =
  | "nav.listen"
  | "nav.liveRadio"
  | "nav.podcasts"
  | "nav.explore"
  | "podcasts.selectSeries"
  | "podcasts.series"
  | "podcasts.episodeNumber"
  | "podcasts.copyRss"
  | "podcasts.rssCopied"
  | "podcasts.copyRssAria"
  | "podcasts.searchLabel"
  | "podcasts.searchPlaceholder"
  | "podcasts.clearSearch"
  | "podcasts.searchResultsCount"
  | "podcasts.noSearchResults"
  | "podcasts.otherStationMatches"
  | "episodes.currentChapter"
  | "episodes.liveInvite"
  | "episodes.retry"
  | "episodes.title"
  | "episodes.intro"
  | "episodes.empty"
  | "episodes.unavailable"
  | "episodes.open"
  | "episodes.listen"
  | "episodes.transcript"
  | "episodes.guide"
  | "episodes.closeGuide"
  | "episodes.jumpTo"
  | "episodes.rewind"
  | "episodes.forward"
  | "episodes.buffering"
  | "episodes.pause"
  | "episodes.resume"
  | "episodes.restart"
  | "episodes.seek"
  | "episodes.live"
  | "episodes.playbackError"
  | "episodes.back"
  | "episodes.language"
  | "episodes.segmentHost"
  | "episodes.segmentMusic"
  | "app.tagline"
  | "stations.introTitle"
  | "stations.introDescription"
  | "common.install"
  | "common.language"
  | "host.language"
  | "companion.label"
  | "companion.episode"
  | "companion.episodeProgress"
  | "companion.episodeEnded"
  | "companion.playingChapter"
  | "companion.button"
  | "companion.available"
  | "companion.unavailable"
  | "companion.close"
  | "companion.news"
  | "companion.concert"
  | "companion.story"
  | "companion.album"
  | "companion.era"
  | "companion.deepDive"
  | "companion.eventLink"
  | "companion.sources"
  | "companion.source"
  | "companion.readTranscript"
  | "companion.hideTranscript"
  | "companion.replayAudio"
  | "companion.pauseAudio"
  | "companion.audioError"
  | "host.auto"
  | "host.followAppLanguage"
  | "host.spanishArgentinian"
  | "host.frenchSwiss"
  | "host.english"
  | "common.play"
  | "common.stop"
  | "common.loading"
  | "common.unavailable"
  | "common.liveStream"
  | "common.listeners"
  | "common.listenersUnknown"
  | "common.refreshing"
  | "common.submitting"
  | "artwork.view"
  | "artwork.close"
  | "nav.label"
  | "nav.live"
  | "nav.about"
  | "nav.backToRadio"
  | "nav.admin"
  | "favorites.kicker"
  | "favorites.title"
  | "favorites.description"
  | "favorites.close"
  | "favorites.empty"
  | "favorites.stationEmpty"
  | "favorites.count"
  | "favorites.like"
  | "favorites.unlike"
  | "favorites.remove"
  | "favorites.likedAt"
  | "favorites.timeUnknown"
  | "favorites.syncError"
  | "auth.eyebrow"
  | "auth.title"
  | "auth.lead"
  | "auth.notConfigured"
  | "auth.configureEnv"
  | "auth.email"
  | "auth.password"
  | "auth.signIn"
  | "auth.signingIn"
  | "auth.error"
  | "auth.signOut"
  | "player.playbackBlocked"
  | "player.streamLoadError"
  | "player.reconnecting"
  | "player.reconnectFailed"
  | "player.reconnect"
  | "player.installFallbackAndroid"
  | "player.volume"
  | "player.volumeValue"
  | "player.mute"
  | "player.unmute"
  | "player.trackProgress"
  | "player.trackProgressValue"
  | "schedule.title"
  | "schedule.description"
  | "schedule.error"
  | "schedule.blocks"
  | "schedule.summary.liveNow"
  | "schedule.summary.upNext"
  | "schedule.weeklyNote"
  | "schedule.empty"
  | "schedule.toolbar"
  | "schedule.now"
  | "schedule.ariaLabel"
  | "schedule.close"
  | "stations.ariaLabel"
  | "station.nowPlaying"
  | "station.liveNow"
  | "station.activeBlock"
  | "station.recentlyPlayed"
  | "station.schedule"
  | "station.requestSong"
  | "station.skipSong"
  | "station.skippingSong"
  | "station.skippedSong"
  | "station.skipError"
  | "station.scheduleWaiting"
  | "station.description.neuralcast"
  | "station.description.neuralforge"
  | "request.title"
  | "request.description"
  | "request.close"
  | "request.searchLabel"
  | "request.searchPlaceholder"
  | "request.loading"
  | "request.empty"
  | "request.noMatches"
  | "request.submit"
  | "request.submitting"
  | "request.requested"
  | "request.success"
  | "request.loadError"
  | "request.submitError"
  | "history.title"
  | "history.description"
  | "history.close"
  | "history.empty"
  | "history.unavailable"
  | "history.playedAt"
  | "history.timeUnknown"
  | "track.waiting"
  | "track.unavailable"
  | "status.ready"
  | "status.buffering"
  | "status.onAir"
  | "status.paused"
  | "status.streamError"
  | "theme.light"
  | "theme.dark"
  | "theme.system"
  | "theme.switchToLight"
  | "theme.switchToDark"
  | "theme.title"
  | "about.eyebrow"
  | "about.title"
  | "about.lead"
  | "about.cta.listen"
  | "about.cta.how"
  | "about.philosophy.eyebrow"
  | "about.philosophy.title"
  | "about.philosophy.card1.kicker"
  | "about.philosophy.card1.title"
  | "about.philosophy.card1.body"
  | "about.philosophy.card2.kicker"
  | "about.philosophy.card2.title"
  | "about.philosophy.card2.body"
  | "about.philosophy.card3.kicker"
  | "about.philosophy.card3.title"
  | "about.philosophy.card3.body"
  | "about.why.eyebrow"
  | "about.why.title"
  | "about.why.body1"
  | "about.why.body2"
  | "about.why.stat1.label"
  | "about.why.stat1.value"
  | "about.why.stat2.label"
  | "about.why.stat2.value"
  | "about.why.stat3.label"
  | "about.why.stat3.value"
  | "about.how.eyebrow"
  | "about.how.title"
  | "about.how.step1.title"
  | "about.how.step1.body"
  | "about.how.step2.title"
  | "about.how.step2.body"
  | "about.how.step3.title"
  | "about.how.step3.body"
  | "about.closing.eyebrow"
  | "about.closing.title"
  | "about.closing.body"
  | "atlas.eyebrow"
  | "atlas.title"
  | "atlas.subtitle"
  | "atlas.stationSwitcherAria"
  | "atlas.switchToStation"
  | "atlas.loading"
  | "atlas.retry"
  | "atlas.errorTitle"
  | "atlas.errorUnavailable"
  | "atlas.errorUnconfigured"
  | "atlas.listenLive"
  | "atlas.stats.tracks"
  | "atlas.stats.artists"
  | "atlas.stats.playlists"
  | "atlas.stats.eraSpan"
  | "atlas.stats.bridges"
  | "atlas.stats.episodes"
  | "atlas.map.title"
  | "atlas.map.subtitle"
  | "atlas.map.showAllBridges"
  | "atlas.map.strongestBridges"
  | "atlas.map.zoomIn"
  | "atlas.map.zoomOut"
  | "atlas.map.resetView"
  | "atlas.map.clearSelection"
  | "atlas.map.listView"
  | "atlas.map.mapView"
  | "atlas.map.bridgeTooltip"
  | "atlas.map.sharedTracks"
  | "atlas.map.noMatches"
  | "atlas.map.keyboardHint"
  | "atlas.map.ariaLabel"
  | "atlas.map.matchingCount"
  | "atlas.role.themed"
  | "atlas.role.open_only"
  | "atlas.role.reserved_window"
  | "atlas.timeline.title"
  | "atlas.timeline.subtitle"
  | "atlas.timeline.clearDecades"
  | "atlas.timeline.activeFilter"
  | "atlas.timeline.tracksLabel"
  | "atlas.timeline.allEras"
  | "atlas.inspector.title"
  | "atlas.inspector.emptyTitle"
  | "atlas.inspector.emptyBody"
  | "atlas.inspector.manifesto"
  | "atlas.inspector.placementNotes"
  | "atlas.inspector.decadeSpread"
  | "atlas.inspector.connectedPlaylists"
  | "atlas.inspector.featuredEpisodes"
  | "atlas.inspector.upcomingBlocks"
  | "atlas.inspector.noUpcomingBlocks"
  | "atlas.inspector.tracksHeading"
  | "atlas.inspector.filterTracks"
  | "atlas.inspector.sortArtist"
  | "atlas.inspector.sortTitle"
  | "atlas.inspector.sortYear"
  | "atlas.inspector.colArtist"
  | "atlas.inspector.colTitle"
  | "atlas.inspector.colAlbum"
  | "atlas.inspector.colYear"
  | "atlas.inspector.loadingTracks"
  | "atlas.inspector.errorTracks"
  | "atlas.inspector.close"
  | "atlas.inspector.alsoIn"
  | "atlas.vault.title"
  | "atlas.vault.subtitle"
  | "atlas.vault.searchPlaceholder"
  | "atlas.vault.clearSearch"
  | "atlas.vault.resultsCount"
  | "atlas.vault.noResults"
  | "atlas.vault.playlistsSpanned"
  | "atlas.vault.eraSpan"
  | "atlas.vault.tracksOnStation"
  | "atlas.vault.linkedEpisodes"
  | "atlas.vault.hostStories"
  | "atlas.vault.backToResults"
  | "atlas.vault.tabArtists"
  | "atlas.vault.tabPlaylists"
  | "atlas.vault.tabTracks"
  | "atlas.vault.showingTop"
  | "atlas.search.placeholder"
  | "atlas.search.shortcutHint"
  | "atlas.search.clear"
  | "atlas.search.loadingVault"
  | "atlas.search.noMatches"
  | "atlas.search.groupPlaylists"
  | "atlas.search.groupArtists"
  | "atlas.search.groupTracks"
  | "atlas.search.groupEpisodes"
  | "atlas.search.matchesOnMap"
  | "atlas.lens.all"
  | "atlas.lens.themed"
  | "atlas.lens.open_only"
  | "atlas.lens.has_episodes"
  | "atlas.lens.most_connected"
  | "atlas.timeline.pre1950"
  | "atlas.drawer.back"
  | "atlas.drawer.playlistNotes"
  | "atlas.drawer.artistDossier"
  | "atlas.drawer.steppingStones"
  | "atlas.drawer.sharedTracksInline"
  | "atlas.drawer.onAirNow"
  | "atlas.drawer.loadingArtist"
  | "atlas.drawer.errorArtist"
  | "atlas.drawer.viewAllTracks"
  | "atlas.map.onAir"
  | "atlas.map.smartLabels"
  | "atlas.map.allLabels"
  | "atlas.map.clustersOn"
  | "atlas.map.clustersOff";

type TranslationParams = Record<string, string | number>;

const englishMessages: Record<TranslationKey, string> = {
    "nav.listen": "Listen",
    "nav.liveRadio": "Live radio",
    "nav.podcasts": "Podcasts",
    "nav.explore": "Explore",
    "podcasts.selectSeries": "Choose your podcast",
    "podcasts.series": "Podcast series",
    "podcasts.episodeNumber": "Episode {number}",
    "podcasts.copyRss": "Copy RSS",
    "podcasts.rssCopied": "RSS copied",
    "podcasts.copyRssAria": "Copy {station} RSS feed URL",
    "podcasts.searchLabel": "Search episodes",
    "podcasts.searchPlaceholder": "Search by band, artist, genre, topic, or song…",
    "podcasts.clearSearch": "Clear search",
    "podcasts.searchResultsCount": "{count} of {total} episodes",
    "podcasts.noSearchResults": "No {station} episodes matched “{query}”.",
    "podcasts.otherStationMatches": "Also found {count} in {station}",
    "episodes.currentChapter": "Current chapter",
    "episodes.liveInvite": "Keep exploring with our live radio and its AI host.",
    "episodes.retry": "Try again",
    "episodes.title": "Episodes",
    "episodes.intro": "Musical journeys with an AI host. Choose an episode and start with the story.",
    "episodes.empty": "New episodes are on their way. Listen live in the meantime.",
    "episodes.unavailable": "Episodes are temporarily unavailable. Please try again shortly.",
    "episodes.open": "View episode",
    "episodes.listen": "Listen to episode",
    "episodes.guide": "Episode guide",
    "episodes.transcript": "Transcript",
    "episodes.closeGuide": "Close episode guide",
    "episodes.jumpTo": "Jump to",
    "episodes.pause": "Pause",
    "episodes.rewind": "Rewind 15 seconds",
    "episodes.forward": "Forward 15 seconds",
    "episodes.buffering": "Buffering audio…",
    "episodes.resume": "Play / resume",
    "episodes.restart": "Start over",
    "episodes.seek": "Playback position",
    "episodes.live": "Listen live",
    "episodes.playbackError": "Playback could not start. Press play to try again.",
    "episodes.back": "All episodes",
    "episodes.language": "Host language",
    "episodes.segmentHost": "Host",
    "episodes.segmentMusic": "Music",
    "app.tagline": "AI-hosted radio and podcasts from Estavayer, Switzerland.",
    "common.install": "Install",
    "common.language": "Language",
    "host.language": "Host language",
    "companion.label": "From the host",
    "companion.episode": "Radio episode",
    "companion.episodeProgress": "Episode progress",
    "companion.episodeEnded": "Episode finished",
    "companion.playingChapter": "Playing now",
    "companion.button": "Host recap",
    "companion.available": "Open recent host recap",
    "companion.unavailable": "No recent host recap",
    "companion.close": "Close host recap",
    "companion.news": "News",
    "companion.concert": "Concerts",
    "companion.story": "Music story",
    "companion.album": "Album spotlight",
    "companion.era": "Era snapshot",
    "companion.deepDive": "Deep dive",
    "companion.eventLink": "Event details",
    "companion.source": "Read source",
    "companion.sources": "Sources",
    "companion.readTranscript": "Read full transcript",
    "companion.hideTranscript": "Hide transcript",
    "companion.replayAudio": "Replay",
    "companion.pauseAudio": "Pause",
    "companion.audioError": "Could not play host voice clip.",
    "host.auto": "Station default",
    "host.followAppLanguage": "Follow app language",
    "host.spanishArgentinian": "Spanish · Argentina",
    "host.frenchSwiss": "French · Suisse romande",
    "host.english": "English",
    "common.play": "Play",
    "common.stop": "Stop",
    "common.loading": "Loading",
    "common.unavailable": "Unavailable",
    "common.liveStream": "Live stream",
    "common.listeners": "Listeners: {count}",
    "common.listenersUnknown": "Listeners: --",
    "common.refreshing": "Refreshing...",
    "common.submitting": "Submitting...",
    "artwork.view": "View album cover",
    "artwork.close": "Close album cover",
    "nav.label": "Primary navigation",
    "nav.live": "Listen",
    "nav.about": "About",
    "nav.backToRadio": "Back to radio",
    "nav.admin": "Admin Console",
    "favorites.kicker": "Your listening shelf",
    "favorites.title": "Favorites",
    "favorites.description": "Songs you saved from the live stations.",
    "favorites.close": "Close favorites",
    "favorites.empty": "Your favorites will appear here when you save a song.",
    "favorites.stationEmpty": "No songs saved from this station yet.",
    "favorites.count": "{count} songs",
    "favorites.like": "Add current song to favorites",
    "favorites.unlike": "Remove current song from favorites",
    "favorites.remove": "Remove {title} from favorites",
    "favorites.likedAt": "Saved {time}",
    "favorites.timeUnknown": "Saved time unavailable",
    "favorites.syncError": "Favorites could not be synced; they are still saved on this device.",
    "auth.eyebrow": "Admin access",
    "auth.title": "Sign in to manage NeuralCast",
    "auth.lead": "This private area is used for live controls like skipping songs and triggering host snippets.",
    "auth.notConfigured": "Admin login is not configured yet.",
    "auth.configureEnv": "Add `NEXTAUTH_SECRET`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD_HASH` in your server environment or local env file.",
    "auth.email": "Email",
    "auth.password": "Password",
    "auth.signIn": "Sign in",
    "auth.signingIn": "Signing in...",
    "auth.error": "We couldn't sign you in with those credentials.",
    "auth.signOut": "Sign out",
    "player.playbackBlocked":
      "Playback was blocked or the stream could not be reached. Tap Play again after checking the network.",
    "player.streamLoadError": "The stream could not be loaded.",
    "player.reconnecting": "Connection lost. Reconnecting...",
    "player.reconnectFailed": "The stream could not be reconnected.",
    "player.reconnect": "Reconnect",
    "player.installFallbackAndroid":
      "To install on Android, open your browser menu and tap Install app or Add to Home screen.",
    "player.volume": "Volume",
    "player.volumeValue": "Volume: {value}%",
    "player.mute": "Mute",
    "player.unmute": "Unmute",
    "player.trackProgress": "Track progress",
    "player.trackProgressValue": "{elapsed} of {duration}",
    "schedule.title": "{station} schedule",
    "schedule.description": "See what is playing now and what is coming up through the day.",
    "schedule.error": "Schedule unavailable.",
    "schedule.blocks": "{count} blocks",
    "schedule.summary.liveNow": "Live now",
    "schedule.summary.upNext": "Up next",
    "schedule.weeklyNote": "The current weekly schedule repeats each day. A new schedule is generated overnight between Sunday and Monday.",
    "schedule.empty": "Schedule unavailable.",
    "schedule.toolbar": "{timeZone}",
    "schedule.now": "Now {time}",
    "schedule.ariaLabel": "{station} 24 hour schedule for {date}",
    "schedule.close": "Close schedule",
    "stations.ariaLabel": "Stations",
    "station.nowPlaying": "Now playing",
    "station.liveNow": "Live now",
    "station.activeBlock": "Active block",
    "station.recentlyPlayed": "Recently played",
    "station.schedule": "Schedule",
    "station.requestSong": "Request song",
    "station.skipSong": "Skip song",
    "station.skippingSong": "Skipping...",
    "station.skippedSong": "Skipped",
    "station.skipError": "Unable to skip the current track.",
    "station.scheduleWaiting": "Waiting for schedule.",
    "stations.introTitle": "Real music. A voice of its own.",
    "stations.introDescription": "100% human-made music, with AI hosts to keep you company",
    "station.description.neuralcast": "A wide mix of genres, eras, and discoveries.",
    "station.description.neuralforge": "Pure metal. From melodic to heavy.",
    "request.title": "Request a song",
    "request.description": "Choose a track from the station library. It will be added to the request queue when available.",
    "request.close": "Close song requests",
    "request.searchLabel": "Search the catalog",
    "request.searchPlaceholder": "Artist, title, album, or genre",
    "request.loading": "Loading available songs...",
    "request.empty": "No songs are currently available for request.",
    "request.noMatches": "No songs matched your search.",
    "request.submit": "Request",
    "request.submitting": "Sending...",
    "request.requested": "Requested",
    "request.success": "Your request has been submitted.",
    "request.loadError": "Unable to load requestable songs.",
    "request.submitError": "Unable to submit song request.",
    "history.title": "Recently played",
    "history.description": "Tracks recently played on {station}.",
    "history.close": "Close recently played",
    "history.empty": "No recent tracks are available yet.",
    "history.unavailable": "Recent history is unavailable.",
    "history.playedAt": "Played at {time}",
    "history.timeUnknown": "Time unavailable",
    "track.waiting": "Waiting for live metadata.",
    "track.unavailable": "Metadata unavailable.",
    "status.ready": "Ready",
    "status.buffering": "Buffering",
    "status.onAir": "On air",
    "status.paused": "Paused",
    "status.streamError": "Stream error",
    "theme.light": "light",
    "theme.dark": "dark",
    "theme.system": "system",
    "theme.switchToLight": "Switch to light theme",
    "theme.switchToDark": "Switch to dark theme",
    "theme.title": "Theme: {theme}. {action}",
    "about.eyebrow": "About NeuralCast",
    "about.title": "This started at home, with a radio and a simple problem: choosing what to listen to.",
    "about.lead":
      "My wife and I wanted to listen to more music at home, but choosing what to play always got in the way. We kept coming back to the same things. What we missed was the ease of radio: you turn it on, and something is already playing.",
    "about.cta.listen": "Listen live",
    "about.cta.how": "How it works",
    "about.philosophy.eyebrow": "Philosophy",
    "about.philosophy.title": "How it really began",
    "about.philosophy.card1.kicker": "At home",
    "about.philosophy.card1.title": "I was looking for a better everyday listening experience.",
    "about.philosophy.card1.body":
      "We bought a radio for the house and started exploring internet radio. I loved the idea that we could listen to stations from anywhere in the world, including online-only ones.",
    "about.philosophy.card2.kicker": "Search",
    "about.philosophy.card2.title": "I found good stations, but not the one I actually wanted.",
    "about.philosophy.card2.body":
      "What I wanted was varied, well-known music across different genres. A lot of what I found was interesting, but often too niche or simply not something we wanted on all day at home.",
    "about.philosophy.card3.kicker": "Spark",
    "about.philosophy.card3.title": "That was when building my own station started to feel possible.",
    "about.philosophy.card3.body":
      "I started small with a few old MP3s I still had, just to see if the idea worked. It quickly became obvious that it would not scale, but by then I was already deep in the rabbit hole.",
    "about.why.eyebrow": "The why",
    "about.why.title": "What made this project click was that it solved a real problem and an AI curiosity at the same time.",
    "about.why.body1":
      "At that time I was very interested in building something meaningful with AI. I was actively looking for problems that could be approached with it, and this one fit perfectly because it was already part of our daily life.",
    "about.why.body2":
      "So the project grew into a fully automated system where playlists are generated by AI with my guidance, constraints, and taste steering the outcome. I wanted to build something ambitious, but also something we would actually use every day.",
    "about.why.stat1.label": "Origin",
    "about.why.stat1.value": "A home listening problem",
    "about.why.stat2.label": "Second engine",
    "about.why.stat2.value": "A real desire to build with AI",
    "about.why.stat3.label": "Result",
    "about.why.stat3.value": "A station we actually live with",
    "about.how.eyebrow": "How it works",
    "about.how.title": "What the stations are",
    "about.how.step1.title": "NeuralCast is the shared home mix.",
    "about.how.step1.body":
      "This is the main station we built for daily life at home. It draws from more than 30 playlists across different genres, but all of it is curated around what my wife and I actually enjoy. We are both from Argentina, so there is plenty of music from there alongside classics, famous pop songs, older material, and newer discoveries.",
    "about.how.step2.title": "NeuralForge is where my heavier side goes.",
    "about.how.step2.body":
      "I also really love metal and hard rock, but my wife definitely does not want that as part of the all-day household soundtrack. So I made a separate stream for that side of my taste.",
    "about.how.step3.title": "The AI host gives both stations a voice of their own.",
    "about.how.step3.body":
      "The AI host is a key part of NeuralCast and NeuralForge. Between songs, it introduces the music, shares stories about artists and albums, and gives a taste of what is coming next. It brings personality and context to the listening experience, with a style that fits each station.",
    "about.closing.eyebrow": "Looking ahead",
    "about.closing.title": "This is still a living project, and it is not finished.",
    "about.closing.body":
      "I keep refining the music selection and the AI host as we listen every day. Both stations continue to take shape through new discoveries, ideas, and the small details that make radio worth coming back to.",
    "atlas.eyebrow": "Sonic Atlas & Station Vault",
    "atlas.title": "Explore the musical DNA",
    "atlas.subtitle": "Map how playlists connect, trace decades across the catalog, and search every artist and track on air.",
    "atlas.stationSwitcherAria": "Choose a station catalog to explore",
    "atlas.switchToStation": "Explore {station}",
    "atlas.loading": "Mapping station archive…",
    "atlas.retry": "Try again",
    "atlas.errorTitle": "Station atlas unavailable",
    "atlas.errorUnavailable": "The station archive is temporarily unavailable. Please try again shortly.",
    "atlas.errorUnconfigured": "The Sonic Atlas service is not configured for this environment yet.",
    "atlas.listenLive": "Listen live",
    "atlas.stats.tracks": "Unique tracks",
    "atlas.stats.artists": "Artists",
    "atlas.stats.playlists": "Playlists",
    "atlas.stats.eraSpan": "Era span",
    "atlas.stats.bridges": "Playlist bridges",
    "atlas.stats.episodes": "Episodes",
    "atlas.map.title": "Playlist constellation",
    "atlas.map.subtitle": "Each node is a curated playlist; connecting lines mark shared recordings.",
    "atlas.map.showAllBridges": "All bridges",
    "atlas.map.strongestBridges": "Strongest bridges",
    "atlas.map.zoomIn": "Zoom in",
    "atlas.map.zoomOut": "Zoom out",
    "atlas.map.resetView": "Reset view",
    "atlas.map.clearSelection": "Clear selection",
    "atlas.map.listView": "List view",
    "atlas.map.mapView": "Map view",
    "atlas.map.bridgeTooltip": "{source} ↔ {target}",
    "atlas.map.sharedTracks": "{count} shared tracks",
    "atlas.map.noMatches": "No playlists match the selected decades.",
    "atlas.map.keyboardHint": "Use Tab to move between playlists and Enter to inspect liner notes.",
    "atlas.map.ariaLabel": "{station} playlist constellation map",
    "atlas.map.matchingCount": "{count} of {total} playlists",
    "atlas.role.themed": "Themed block",
    "atlas.role.open_only": "Open rotation",
    "atlas.role.reserved_window": "Reserved window",
    "atlas.timeline.title": "Decade timeline",
    "atlas.timeline.subtitle": "Select one or more decades to highlight matching playlists and filter the vault.",
    "atlas.timeline.clearDecades": "Clear era filter",
    "atlas.timeline.activeFilter": "Filtering: {decades}",
    "atlas.timeline.tracksLabel": "{count} tracks",
    "atlas.timeline.allEras": "All eras",
    "atlas.inspector.title": "Liner notes",
    "atlas.inspector.emptyTitle": "Select a playlist",
    "atlas.inspector.emptyBody": "Pick any node on the constellation or row in the list to read its manifesto, bridges, schedule, and full tracklist.",
    "atlas.inspector.manifesto": "Editorial notes",
    "atlas.inspector.placementNotes": "Scheduling & placement",
    "atlas.inspector.decadeSpread": "Decade spread",
    "atlas.inspector.connectedPlaylists": "Connected playlists",
    "atlas.inspector.featuredEpisodes": "Featured podcast episodes",
    "atlas.inspector.upcomingBlocks": "On today’s schedule",
    "atlas.inspector.noUpcomingBlocks": "Not scheduled in a dedicated block today.",
    "atlas.inspector.tracksHeading": "Tracklist",
    "atlas.inspector.filterTracks": "Filter tracks, artists, or albums…",
    "atlas.inspector.sortArtist": "Artist",
    "atlas.inspector.sortTitle": "Title",
    "atlas.inspector.sortYear": "Year",
    "atlas.inspector.colArtist": "Artist",
    "atlas.inspector.colTitle": "Title",
    "atlas.inspector.colAlbum": "Album",
    "atlas.inspector.colYear": "Year",
    "atlas.inspector.loadingTracks": "Loading playlist tracklist…",
    "atlas.inspector.errorTracks": "Unable to load this playlist’s tracklist right now.",
    "atlas.inspector.close": "Close liner notes",
    "atlas.inspector.alsoIn": "Also in",
    "atlas.vault.title": "Station vault",
    "atlas.vault.subtitle": "Instant search across every artist, song, album, and playlist in rotation.",
    "atlas.vault.searchPlaceholder": "Search artists, tracks, albums, or playlists…",
    "atlas.vault.clearSearch": "Clear search",
    "atlas.vault.resultsCount": "{count} results",
    "atlas.vault.noResults": "No entries matched your search.",
    "atlas.vault.playlistsSpanned": "Playlists",
    "atlas.vault.eraSpan": "Era span",
    "atlas.vault.tracksOnStation": "Tracks on this station",
    "atlas.vault.linkedEpisodes": "Featured in podcasts",
    "atlas.vault.hostStories": "Recent host notes",
    "atlas.vault.backToResults": "Back to vault",
    "atlas.vault.tabArtists": "Artists",
    "atlas.vault.tabPlaylists": "Playlists",
    "atlas.vault.tabTracks": "Tracks",
    "atlas.vault.showingTop": "Showing {shown} of {total}",
    "atlas.search.placeholder": "Jump to any playlist, artist, track, or episode…",
    "atlas.search.shortcutHint": "Press / to search",
    "atlas.search.clear": "Clear search",
    "atlas.search.loadingVault": "Loading full station archive…",
    "atlas.search.noMatches": "No playlists, artists, tracks, or episodes matched.",
    "atlas.search.groupPlaylists": "Playlists",
    "atlas.search.groupArtists": "Artists",
    "atlas.search.groupTracks": "Tracks",
    "atlas.search.groupEpisodes": "Podcast episodes",
    "atlas.search.matchesOnMap": "{count} playlists highlighted on map",
    "atlas.lens.all": "All",
    "atlas.lens.themed": "Themed blocks",
    "atlas.lens.open_only": "Open rotation",
    "atlas.lens.has_episodes": "Has episode",
    "atlas.lens.most_connected": "Most connected",
    "atlas.timeline.pre1950": "Pre-1950s",
    "atlas.drawer.back": "Back",
    "atlas.drawer.playlistNotes": "Playlist notes",
    "atlas.drawer.artistDossier": "Artist dossier",
    "atlas.drawer.steppingStones": "Bridge stepping stones",
    "atlas.drawer.sharedTracksInline": "Shared tracks",
    "atlas.drawer.onAirNow": "On air now",
    "atlas.drawer.loadingArtist": "Loading artist dossier…",
    "atlas.drawer.errorArtist": "Unable to load this artist’s dossier right now.",
    "atlas.drawer.viewAllTracks": "View all tracks",
    "atlas.map.onAir": "On air",
    "atlas.map.smartLabels": "Smart labels",
    "atlas.map.allLabels": "All labels",
    "atlas.map.clustersOn": "Territories on",
    "atlas.map.clustersOff": "Territories off",
};

const messages: Record<Locale, Record<TranslationKey, string>> = {
  en: englishMessages,
  es: {
    "nav.listen": "Escuchar",
    "nav.liveRadio": "Radio en vivo",
    "nav.podcasts": "Podcasts",
    "nav.explore": "Explorar",
    "podcasts.selectSeries": "Elegí tu podcast",
    "podcasts.series": "Serie de podcast",
    "podcasts.episodeNumber": "Episodio {number}",
    "podcasts.copyRss": "Copiar RSS",
    "podcasts.rssCopied": "RSS copiado",
    "podcasts.copyRssAria": "Copiar URL del feed RSS de {station}",
    "podcasts.searchLabel": "Buscar episodios",
    "podcasts.searchPlaceholder": "Buscá por banda, artista, género, tema o canción…",
    "podcasts.clearSearch": "Limpiar búsqueda",
    "podcasts.searchResultsCount": "{count} de {total} episodios",
    "podcasts.noSearchResults": "Ningún episodio de {station} coincide con «{query}».",
    "podcasts.otherStationMatches": "También hay {count} en {station}",
    "episodes.currentChapter": "Capítulo actual",
    "episodes.liveInvite": "Seguí explorando con nuestra radio en vivo y su locutor de IA.",
    "episodes.retry": "Volver a intentar",
    "episodes.title": "Episodios",
    "episodes.intro": "Viajes musicales con un locutor de IA. Elegí un episodio y empezá por la historia.",
    "episodes.empty": "Pronto habrá nuevos episodios. Mientras tanto, escuchá la radio en vivo.",
    "episodes.unavailable": "Los episodios no están disponibles por el momento. Volvé a intentarlo en unos minutos.",
    "episodes.open": "Ver episodio",
    "episodes.listen": "Escuchar episodio",
    "episodes.guide": "Guía del episodio",
    "episodes.transcript": "Transcripción",
    "episodes.closeGuide": "Cerrar guía del episodio",
    "episodes.jumpTo": "Ir a",
    "episodes.pause": "Pausar",
    "episodes.rewind": "Retroceder 15 segundos",
    "episodes.forward": "Avanzar 15 segundos",
    "episodes.buffering": "Cargando audio…",
    "episodes.resume": "Reproducir / continuar",
    "episodes.restart": "Desde el principio",
    "episodes.seek": "Posición de reproducción",
    "episodes.live": "Escuchar en vivo",
    "episodes.playbackError": "No se pudo iniciar la reproducción. Tocá Reproducir para volver a intentarlo.",
    "episodes.back": "Todos los episodios",
    "episodes.language": "Idioma del locutor",
    "episodes.segmentHost": "Locución",
    "episodes.segmentMusic": "Música",
    "app.tagline": "Radio y podcasts con locutores de IA desde Estavayer, Suiza.",
    "common.install": "Instalar",
    "common.language": "Idioma",
    "host.language": "Idioma del locutor",
    "companion.label": "Lo que contó el locutor",
    "companion.episode": "Episodio de radio",
    "companion.episodeProgress": "Progreso del episodio",
    "companion.episodeEnded": "Episodio finalizado",
    "companion.playingChapter": "Sonando ahora",
    "companion.button": "Resumen del locutor",
    "companion.available": "Abrir resumen reciente del locutor",
    "companion.unavailable": "No hay un resumen reciente del locutor",
    "companion.close": "Cerrar resumen del locutor",
    "companion.news": "Noticias",
    "companion.concert": "Conciertos",
    "companion.story": "Historia musical",
    "companion.album": "Álbum destacado",
    "companion.era": "Una época musical",
    "companion.deepDive": "En profundidad",
    "companion.eventLink": "Ver evento",
    "companion.source": "Leer fuente",
    "companion.sources": "Fuentes",
    "companion.readTranscript": "Leer transcripción completa",
    "companion.hideTranscript": "Ocultar transcripción",
    "companion.replayAudio": "Repetir",
    "companion.pauseAudio": "Pausar",
    "companion.audioError": "No se pudo reproducir el audio del locutor.",
    "host.auto": "Predeterminado de la emisora",
    "host.followAppLanguage": "Seguir el idioma de la app",
    "host.spanishArgentinian": "Español · Argentina",
    "host.frenchSwiss": "Francés · Suiza romanda",
    "host.english": "Inglés",
    "common.play": "Reproducir",
    "common.stop": "Detener",
    "common.loading": "Cargando",
    "common.unavailable": "No disponible",
    "common.liveStream": "Transmisión en vivo",
    "common.listeners": "Oyentes: {count}",
    "common.listenersUnknown": "Oyentes: --",
    "common.refreshing": "Actualizando...",
    "common.submitting": "Enviando...",
    "artwork.view": "Ver portada del álbum",
    "artwork.close": "Cerrar portada del álbum",
    "nav.label": "Navegación principal",
    "nav.live": "Escuchar",
    "nav.about": "Acerca de",
    "nav.backToRadio": "Volver a la radio",
    "nav.admin": "Consola de administración",
    "favorites.kicker": "Tu selección",
    "favorites.title": "Favoritos",
    "favorites.description": "Las canciones que guardaste de las emisoras en vivo.",
    "favorites.close": "Cerrar favoritos",
    "favorites.empty": "Tus favoritos van a aparecer acá cuando guardes una canción.",
    "favorites.stationEmpty": "Todavía no guardaste canciones de esta emisora.",
    "favorites.count": "{count} canciones",
    "favorites.like": "Agregar la canción actual a favoritos",
    "favorites.unlike": "Quitar la canción actual de favoritos",
    "favorites.remove": "Quitar {title} de favoritos",
    "favorites.likedAt": "Guardada {time}",
    "favorites.timeUnknown": "Sin fecha disponible",
    "favorites.syncError": "No se pudieron sincronizar los favoritos; igual quedaron guardados en este dispositivo.",
    "auth.eyebrow": "Acceso de administración",
    "auth.title": "Iniciá sesión para administrar NeuralCast",
    "auth.lead": "Esta zona privada se usa para controles en vivo, como saltar canciones y activar intervenciones del locutor.",
    "auth.notConfigured": "El inicio de sesión de administración todavía no está configurado.",
    "auth.configureEnv": "Agregá `NEXTAUTH_SECRET`, `ADMIN_EMAIL` y `ADMIN_PASSWORD_HASH` en la configuración del servidor o en tu archivo de entorno local.",
    "auth.email": "Email",
    "auth.password": "Contraseña",
    "auth.signIn": "Iniciar sesión",
    "auth.signingIn": "Iniciando sesión...",
    "auth.error": "No pudimos iniciar sesión con esas credenciales.",
    "auth.signOut": "Cerrar sesión",
    "player.playbackBlocked":
      "La reproducción se bloqueó o no se pudo acceder a la transmisión. Tocá Reproducir de nuevo después de comprobar la red.",
    "player.streamLoadError": "No se pudo cargar la transmisión.",
    "player.reconnecting": "Se perdió la conexión. Reconectando...",
    "player.reconnectFailed": "No se pudo reconectar a la transmisión.",
    "player.reconnect": "Reconectar",
    "player.installFallbackAndroid":
      "Para instalar en Android, abrí el menú del navegador y tocá Instalar aplicación o Agregar a la pantalla de inicio.",
    "player.volume": "Volumen",
    "player.volumeValue": "Volumen: {value}%",
    "player.mute": "Silenciar",
    "player.unmute": "Activar sonido",
    "player.trackProgress": "Progreso de la canción",
    "player.trackProgressValue": "{elapsed} de {duration}",
    "schedule.title": "Programación de {station}",
    "schedule.description": "Mirá lo que suena ahora y lo que viene después durante el día.",
    "schedule.error": "Programación no disponible.",
    "schedule.blocks": "{count} bloques",
    "schedule.summary.liveNow": "En vivo",
    "schedule.summary.upNext": "Sigue",
    "schedule.weeklyNote": "La programación semanal actual se repite todos los días. Se genera una nueva durante la noche entre el domingo y el lunes.",
    "schedule.empty": "Programación no disponible.",
    "schedule.toolbar": "{timeZone}",
    "schedule.now": "Ahora {time}",
    "schedule.ariaLabel": "Programación de 24 horas de {station} para {date}",
    "schedule.close": "Cerrar programación",
    "stations.ariaLabel": "Emisoras",
    "station.nowPlaying": "Sonando ahora",
    "station.liveNow": "En vivo",
    "station.activeBlock": "Bloque activo",
    "station.recentlyPlayed": "Sonaron antes",
    "station.schedule": "Programación",
    "station.requestSong": "Pedir canción",
    "station.skipSong": "Saltar canción",
    "station.skippingSong": "Saltando...",
    "station.skippedSong": "Saltada",
    "station.skipError": "No se pudo saltar la canción actual.",
    "station.scheduleWaiting": "Esperando la programación.",
    "stations.introTitle": "Música real. Una voz propia.",
    "stations.introDescription": "Música 100 % hecha por humanos, con locutores de IA para hacerte compañía",
    "station.description.neuralcast": "Una mezcla de géneros, épocas y descubrimientos.",
    "station.description.neuralforge": "Puro metal. De lo melódico a lo pesado.",
    "request.title": "Pedir una canción",
    "request.description": "Elegí una canción de la biblioteca de la emisora. Se sumará a la cola de pedidos cuando esté disponible.",
    "request.close": "Cerrar pedidos de canciones",
    "request.searchLabel": "Buscar en el catálogo",
    "request.searchPlaceholder": "Artista, canción, álbum o género",
    "request.loading": "Cargando canciones disponibles...",
    "request.empty": "No hay canciones disponibles para pedir en este momento.",
    "request.noMatches": "No hay canciones que coincidan con tu búsqueda.",
    "request.submit": "Pedir",
    "request.submitting": "Enviando...",
    "request.requested": "Pedida",
    "request.success": "Tu pedido fue enviado.",
    "request.loadError": "No se pudieron cargar las canciones disponibles.",
    "request.submitError": "No se pudo enviar el pedido.",
    "history.title": "Sonaron antes",
    "history.description": "Canciones que sonaron recientemente en {station}.",
    "history.close": "Cerrar canciones anteriores",
    "history.empty": "Todavía no hay canciones recientes disponibles.",
    "history.unavailable": "No se puede consultar el historial reciente.",
    "history.playedAt": "Sonó a las {time}",
    "history.timeUnknown": "Hora no disponible",
    "track.waiting": "Esperando los metadatos en vivo.",
    "track.unavailable": "Metadatos no disponibles.",
    "status.ready": "Listo",
    "status.buffering": "Cargando",
    "status.onAir": "Al aire",
    "status.paused": "Pausado",
    "status.streamError": "Error de transmisión",
    "theme.light": "modo claro",
    "theme.dark": "modo oscuro",
    "theme.system": "sistema",
    "theme.switchToLight": "Cambiar a modo claro",
    "theme.switchToDark": "Cambiar a modo oscuro",
    "theme.title": "Modo: {theme}. {action}",
    "about.eyebrow": "Sobre NeuralCast",
    "about.title": "Esto empezó en casa, con una radio y un problema muy simple: elegir qué escuchar.",
    "about.lead":
      "Mi esposa y yo queríamos escuchar más música en casa, pero elegir qué poner siempre terminaba metiendo fricción. Muchas veces volvíamos a lo mismo de siempre. Lo que extrañábamos era la facilidad de la radio: la prendés y ya hay algo sonando.",
    "about.cta.listen": "Escuchar en vivo",
    "about.cta.how": "Cómo funciona",
    "about.philosophy.eyebrow": "Filosofía",
    "about.philosophy.title": "Cómo empezó de verdad",
    "about.philosophy.card1.kicker": "En casa",
    "about.philosophy.card1.title": "Yo estaba buscando una mejor experiencia para escuchar música todos los días.",
    "about.philosophy.card1.body":
      "Compramos una radio para la casa y empezamos a explorar radios por internet. Me encantaba la idea de poder escuchar emisoras de cualquier parte del mundo, incluso las que existen solo online.",
    "about.philosophy.card2.kicker": "Búsqueda",
    "about.philosophy.card2.title": "Encontré radios buenas, pero no la que realmente quería.",
    "about.philosophy.card2.body":
      "Lo que yo quería era música conocida, variada y de distintos géneros. Muchas de las radios que encontré estaban buenas, pero eran demasiado de nicho o simplemente no eran algo que quisiéramos tener sonando todo el día en casa.",
    "about.philosophy.card3.kicker": "Chispa",
    "about.philosophy.card3.title": "Ahí fue cuando hacer mi propia radio empezó a parecer posible.",
    "about.philosophy.card3.body":
      "Empecé de a poco, con algunos MP3 viejos que todavía tenía, solo para ver si la idea funcionaba. Muy rápido quedó claro que así no podía escalar, pero para ese momento yo ya estaba completamente metido en el asunto.",
    "about.why.eyebrow": "El porqué",
    "about.why.title": "Lo que hizo encajar este proyecto fue que resolvía un problema real y una inquietud con IA al mismo tiempo.",
    "about.why.body1":
      "En ese momento yo tenía muchas ganas de construir algo significativo con IA. Estaba buscando activamente problemas que se pudieran abordar con ella, y este encajó especialmente bien porque ya formaba parte de nuestra vida cotidiana.",
    "about.why.body2":
      "Así fue como el proyecto terminó convirtiéndose en un sistema totalmente automatizado donde las playlists se generan con IA, pero guiadas por mi criterio, mis límites y mi gusto. Quería construir algo ambicioso, pero también algo que usáramos de verdad todos los días.",
    "about.why.stat1.label": "Origen",
    "about.why.stat1.value": "Un problema real en casa",
    "about.why.stat2.label": "Segundo motor",
    "about.why.stat2.value": "Ganas reales de construir con IA",
    "about.why.stat3.label": "Resultado",
    "about.why.stat3.value": "Una radio con la que convivimos",
    "about.how.eyebrow": "Cómo funciona",
    "about.how.title": "Qué son las emisoras",
    "about.how.step1.title": "NeuralCast es la mezcla compartida de la casa.",
    "about.how.step1.body":
      "Esta es la emisora principal que armamos para la vida de todos los días en casa. Se alimenta de más de 30 playlists de géneros distintos, pero todo está curado alrededor de lo que realmente nos gusta escuchar a mi esposa y a mí. Los dos somos de Argentina, así que hay bastante música de allá junto a clásicos, canciones pop muy conocidas, cosas más viejas y también material más nuevo.",
    "about.how.step2.title": "NeuralForge es donde va mi costado más pesado.",
    "about.how.step2.body":
      "A mí también me gusta mucho el metal y el hard rock, pero mi esposa definitivamente no quiere eso como parte del paisaje sonoro de la casa durante todo el día. Por eso armé una emisora separada para ese lado de mi gusto.",
    "about.how.step3.title": "El locutor de IA les da una voz propia a las dos emisoras.",
    "about.how.step3.body":
      "El locutor de IA es una parte central de NeuralCast y NeuralForge. Entre canciones, presenta la música, cuenta historias de artistas y discos, y adelanta algo de lo que viene. Le suma personalidad y contexto a lo que escuchás, con un estilo acorde a cada emisora.",
    "about.closing.eyebrow": "Lo que viene",
    "about.closing.title": "Esto sigue siendo un proyecto vivo y todavía no está terminado.",
    "about.closing.body":
      "Sigo ajustando la selección musical y el locutor de IA a partir de lo que escuchamos todos los días. Las dos emisoras siguen tomando forma con nuevos descubrimientos, ideas y esos pequeños detalles que dan ganas de volver a escuchar.",
    "atlas.eyebrow": "Atlas Sonoro y Archivo",
    "atlas.title": "Explorá el ADN musical",
    "atlas.subtitle": "Recorré cómo se conectan las playlists, seguí cada década del catálogo y buscá cualquier artista o canción al aire.",
    "atlas.stationSwitcherAria": "Elegí qué catálogo de emisora explorar",
    "atlas.switchToStation": "Explorar {station}",
    "atlas.loading": "Mapeando el archivo de la emisora…",
    "atlas.retry": "Volver a intentar",
    "atlas.errorTitle": "Atlas de la emisora no disponible",
    "atlas.errorUnavailable": "El archivo de la emisora no está disponible en este momento. Volvé a intentarlo en unos minutos.",
    "atlas.errorUnconfigured": "El servicio del Atlas Sonoro todavía no está configurado en este entorno.",
    "atlas.listenLive": "Escuchar en vivo",
    "atlas.stats.tracks": "Canciones únicas",
    "atlas.stats.artists": "Artistas",
    "atlas.stats.playlists": "Playlists",
    "atlas.stats.eraSpan": "Recorrido",
    "atlas.stats.bridges": "Puentes entre playlists",
    "atlas.stats.episodes": "Episodios",
    "atlas.map.title": "Constelación de playlists",
    "atlas.map.subtitle": "Cada nodo es una playlist curada; las líneas conectan las que comparten grabaciones.",
    "atlas.map.showAllBridges": "Todos los puentes",
    "atlas.map.strongestBridges": "Puentes más fuertes",
    "atlas.map.zoomIn": "Acercar",
    "atlas.map.zoomOut": "Alejar",
    "atlas.map.resetView": "Restablecer vista",
    "atlas.map.clearSelection": "Quitar selección",
    "atlas.map.listView": "Vista lista",
    "atlas.map.mapView": "Vista mapa",
    "atlas.map.bridgeTooltip": "{source} ↔ {target}",
    "atlas.map.sharedTracks": "{count} canciones compartidas",
    "atlas.map.noMatches": "Ninguna playlist coincide con las décadas seleccionadas.",
    "atlas.map.keyboardHint": "Usá Tab para moverte entre playlists y Enter para abrir sus notas.",
    "atlas.map.ariaLabel": "Mapa de constelación de playlists de {station}",
    "atlas.map.matchingCount": "{count} de {total} playlists",
    "atlas.role.themed": "Bloque temático",
    "atlas.role.open_only": "Rotación abierta",
    "atlas.role.reserved_window": "Franja reservada",
    "atlas.timeline.title": "Línea de décadas",
    "atlas.timeline.subtitle": "Elegí una o más décadas para resaltar las playlists y filtrar el archivo.",
    "atlas.timeline.clearDecades": "Limpiar filtro de épocas",
    "atlas.timeline.activeFilter": "Filtrando: {decades}",
    "atlas.timeline.tracksLabel": "{count} canciones",
    "atlas.timeline.allEras": "Todas las épocas",
    "atlas.inspector.title": "Notas de edición",
    "atlas.inspector.emptyTitle": "Elegí una playlist",
    "atlas.inspector.emptyBody": "Tocá cualquier nodo de la constelación o fila de la lista para ver su manifiesto, conexiones, programación y listado completo.",
    "atlas.inspector.manifesto": "Criterio editorial",
    "atlas.inspector.placementNotes": "Programación y ubicación",
    "atlas.inspector.decadeSpread": "Distribución por décadas",
    "atlas.inspector.connectedPlaylists": "Playlists conectadas",
    "atlas.inspector.featuredEpisodes": "Episodios de podcast relacionados",
    "atlas.inspector.upcomingBlocks": "En la programación de hoy",
    "atlas.inspector.noUpcomingBlocks": "Hoy no tiene un bloque dedicado en la programación.",
    "atlas.inspector.tracksHeading": "Lista de canciones",
    "atlas.inspector.filterTracks": "Filtrar canciones, artistas o discos…",
    "atlas.inspector.sortArtist": "Artista",
    "atlas.inspector.sortTitle": "Título",
    "atlas.inspector.sortYear": "Año",
    "atlas.inspector.colArtist": "Artista",
    "atlas.inspector.colTitle": "Título",
    "atlas.inspector.colAlbum": "Álbum",
    "atlas.inspector.colYear": "Año",
    "atlas.inspector.loadingTracks": "Cargando canciones de la playlist…",
    "atlas.inspector.errorTracks": "No pudimos cargar las canciones de esta playlist en este momento.",
    "atlas.inspector.close": "Cerrar notas de edición",
    "atlas.inspector.alsoIn": "También en",
    "atlas.vault.title": "Archivo de la emisora",
    "atlas.vault.subtitle": "Búsqueda instantánea entre cada artista, canción, disco y playlist en rotación.",
    "atlas.vault.searchPlaceholder": "Buscar artistas, canciones, discos o playlists…",
    "atlas.vault.clearSearch": "Limpiar búsqueda",
    "atlas.vault.resultsCount": "{count} resultados",
    "atlas.vault.noResults": "No encontramos resultados para tu búsqueda.",
    "atlas.vault.playlistsSpanned": "Playlists",
    "atlas.vault.eraSpan": "Recorrido",
    "atlas.vault.tracksOnStation": "Canciones en esta emisora",
    "atlas.vault.linkedEpisodes": "Presente en podcasts",
    "atlas.vault.hostStories": "Notas recientes del locutor",
    "atlas.vault.backToResults": "Volver al archivo",
    "atlas.vault.tabArtists": "Artistas",
    "atlas.vault.tabPlaylists": "Playlists",
    "atlas.vault.tabTracks": "Canciones",
    "atlas.vault.showingTop": "Mostrando {shown} de {total}",
    "atlas.search.placeholder": "Buscá cualquier playlist, artista, canción o episodio…",
    "atlas.search.shortcutHint": "Presioná / para buscar",
    "atlas.search.clear": "Limpiar búsqueda",
    "atlas.search.loadingVault": "Cargando el archivo completo de la emisora…",
    "atlas.search.noMatches": "No encontramos playlists, artistas, canciones ni episodios.",
    "atlas.search.groupPlaylists": "Playlists",
    "atlas.search.groupArtists": "Artistas",
    "atlas.search.groupTracks": "Canciones",
    "atlas.search.groupEpisodes": "Episodios de podcast",
    "atlas.search.matchesOnMap": "{count} playlists resaltadas en el mapa",
    "atlas.lens.all": "Todas",
    "atlas.lens.themed": "Bloques temáticos",
    "atlas.lens.open_only": "Rotación abierta",
    "atlas.lens.has_episodes": "Con episodio",
    "atlas.lens.most_connected": "Más conectadas",
    "atlas.timeline.pre1950": "Pre-1950",
    "atlas.drawer.back": "Volver",
    "atlas.drawer.playlistNotes": "Notas de playlist",
    "atlas.drawer.artistDossier": "Perfil de artista",
    "atlas.drawer.steppingStones": "Puentes cercanos",
    "atlas.drawer.sharedTracksInline": "Canciones compartidas",
    "atlas.drawer.onAirNow": "Sonando ahora",
    "atlas.drawer.loadingArtist": "Cargando perfil del artista…",
    "atlas.drawer.errorArtist": "No pudimos cargar el perfil de este artista en este momento.",
    "atlas.drawer.viewAllTracks": "Ver todas las canciones",
    "atlas.map.onAir": "Al aire",
    "atlas.map.smartLabels": "Etiquetas clave",
    "atlas.map.allLabels": "Todas las etiquetas",
    "atlas.map.clustersOn": "Regiones activas",
    "atlas.map.clustersOff": "Regiones ocultas",
  },
  fr: {
    ...englishMessages,
    "nav.listen": "Écouter",
    "nav.liveRadio": "Radio en direct",
    "nav.podcasts": "Podcasts",
    "nav.explore": "Explorer",
    "podcasts.selectSeries": "Choisissez votre podcast",
    "podcasts.series": "Série de podcasts",
    "podcasts.episodeNumber": "Épisode {number}",
    "podcasts.copyRss": "Copier le RSS",
    "podcasts.rssCopied": "RSS copié",
    "podcasts.copyRssAria": "Copier l’URL du flux RSS de {station}",
    "podcasts.searchLabel": "Rechercher des épisodes",
    "podcasts.searchPlaceholder": "Rechercher par groupe, artiste, genre, thème ou titre…",
    "podcasts.clearSearch": "Effacer la recherche",
    "podcasts.searchResultsCount": "{count} sur {total} épisodes",
    "podcasts.noSearchResults": "Aucun épisode de {station} ne correspond à « {query} ».",
    "podcasts.otherStationMatches": "{count} résultat(s) aussi sur {station}",
    "episodes.currentChapter": "Chapitre actuel",
    "episodes.liveInvite": "Poursuivez la découverte avec notre radio en direct et son animateur IA.",
    "episodes.retry": "Réessayer",
    "episodes.title": "Épisodes",
    "episodes.intro": "Des voyages musicaux avec un animateur IA. Choisissez un épisode et entrez dans le récit.",
    "episodes.empty": "De nouveaux épisodes arrivent. En attendant, écoutez la radio en direct.",
    "episodes.unavailable": "Les épisodes sont temporairement indisponibles. Réessayez dans quelques instants.",
    "episodes.open": "Voir l’épisode",
    "episodes.listen": "Écouter l’épisode",
    "episodes.guide": "Guide de l’épisode",
    "episodes.transcript": "Transcription",
    "episodes.closeGuide": "Fermer le guide",
    "episodes.jumpTo": "Aller à",
    "episodes.pause": "Pause",
    "episodes.rewind": "Reculer de 15 secondes",
    "episodes.forward": "Avancer de 15 secondes",
    "episodes.buffering": "Chargement audio…",
    "episodes.resume": "Lire / reprendre",
    "episodes.restart": "Recommencer",
    "episodes.seek": "Position de lecture",
    "episodes.live": "Écouter en direct",
    "episodes.playbackError": "La lecture a échoué. Appuyez sur lecture pour réessayer.",
    "episodes.back": "Tous les épisodes",
    "episodes.language": "Langue de l’animateur",
    "episodes.segmentHost": "Animation",
    "episodes.segmentMusic": "Musique",
    "app.tagline": "Radio et podcasts avec des animateurs IA depuis Estavayer, en Suisse.",
    "common.install": "Installer",
    "common.language": "Langue",
    "host.language": "Langue de l’animateur",
    "companion.label": "À propos de ce passage",
    "companion.episode": "Émission",
    "companion.episodeProgress": "Progression de l’émission",
    "companion.episodeEnded": "Émission terminée",
    "companion.playingChapter": "En cours",
    "companion.button": "Résumé du passage",
    "companion.available": "Ouvrir le résumé récent",
    "companion.unavailable": "Aucun résumé récent",
    "companion.close": "Fermer le résumé",
    "companion.news": "Actualités",
    "companion.concert": "Concerts",
    "companion.story": "Histoire musicale",
    "companion.album": "Album à découvrir",
    "companion.era": "Une époque musicale",
    "companion.deepDive": "En profondeur",
    "companion.eventLink": "Voir l’événement",
    "companion.source": "Lire la source",
    "companion.sources": "Sources",
    "companion.readTranscript": "Lire la transcription complète",
    "companion.hideTranscript": "Masquer la transcription",
    "companion.replayAudio": "Réécouter",
    "companion.pauseAudio": "Pause",
    "companion.audioError": "Impossible de lire l’extrait vocal.",
    "host.auto": "Par défaut de la station",
    "host.followAppLanguage": "Suivre la langue de l’application",
    "host.spanishArgentinian": "Espagnol · Argentine",
    "host.frenchSwiss": "Français · Suisse romande",
    "host.english": "Anglais",
    "common.play": "Lire",
    "common.stop": "Arrêter",
    "common.loading": "Chargement",
    "common.unavailable": "Indisponible",
    "common.liveStream": "Diffusion en direct",
    "common.listeners": "Auditeurs : {count}",
    "common.listenersUnknown": "Auditeurs : --",
    "common.refreshing": "Actualisation...",
    "common.submitting": "Envoi...",
    "artwork.view": "Voir la pochette de l’album",
    "artwork.close": "Fermer la pochette de l’album",
    "nav.label": "Navigation principale",
    "nav.live": "Écouter",
    "nav.about": "À propos",
    "nav.backToRadio": "Retour à la radio",
    "nav.admin": "Console d’administration",
    "favorites.kicker": "Votre sélection musicale",
    "favorites.title": "Favoris",
    "favorites.description": "Les morceaux que vous avez enregistrés depuis les stations en direct.",
    "favorites.close": "Fermer les favoris",
    "favorites.empty": "Vos favoris apparaîtront ici lorsque vous enregistrerez un morceau.",
    "favorites.stationEmpty": "Aucun morceau de cette station n’a encore été enregistré.",
    "favorites.count": "{count} morceaux",
    "favorites.like": "Ajouter le morceau actuel aux favoris",
    "favorites.unlike": "Retirer le morceau actuel des favoris",
    "favorites.remove": "Retirer {title} des favoris",
    "favorites.likedAt": "Enregistré à {time}",
    "favorites.timeUnknown": "Heure d’enregistrement indisponible",
    "favorites.syncError": "Les favoris n’ont pas pu être synchronisés ; ils restent enregistrés sur cet appareil.",
    "auth.eyebrow": "Accès administrateur",
    "auth.title": "Connectez-vous pour gérer NeuralCast",
    "auth.lead": "Cet espace privé permet d’utiliser les commandes en direct, comme passer des morceaux et déclencher des interventions de l’animateur.",
    "auth.notConfigured": "La connexion administrateur n’est pas encore configurée.",
    "auth.configureEnv": "Ajoutez `NEXTAUTH_SECRET`, `ADMIN_EMAIL` et `ADMIN_PASSWORD_HASH` dans l’environnement du serveur ou dans votre fichier d’environnement local.",
    "auth.email": "E-mail",
    "auth.password": "Mot de passe",
    "auth.signIn": "Se connecter",
    "auth.signingIn": "Connexion...",
    "auth.error": "Impossible de vous connecter avec ces identifiants.",
    "auth.signOut": "Se déconnecter",
    "player.playbackBlocked": "La lecture a été bloquée ou le flux est inaccessible. Vérifiez votre connexion, puis appuyez de nouveau sur Lire.",
    "player.streamLoadError": "Impossible de charger le flux.",
    "player.reconnecting": "Connexion perdue. Reconnexion...",
    "player.reconnectFailed": "Impossible de rétablir la connexion au flux.",
    "player.reconnect": "Reconnecter",
    "player.installFallbackAndroid": "Pour installer l’application sur Android, ouvrez le menu du navigateur et appuyez sur Installer l’application ou Ajouter à l’écran d’accueil.",
    "player.volume": "Volume",
    "player.volumeValue": "Volume : {value} %",
    "player.mute": "Couper le son",
    "player.unmute": "Réactiver le son",
    "player.trackProgress": "Progression du morceau",
    "player.trackProgressValue": "{elapsed} sur {duration}",
    "schedule.title": "Programme de {station}",
    "schedule.description": "Découvrez ce qui passe maintenant et ce qui est prévu au fil de la journée.",
    "schedule.error": "Programme indisponible.",
    "schedule.blocks": "{count} blocs",
    "schedule.summary.liveNow": "En direct",
    "schedule.summary.upNext": "À suivre",
    "schedule.weeklyNote": "Le programme hebdomadaire actuel se répète chaque jour. Un nouveau programme est généré dans la nuit du dimanche au lundi.",
    "schedule.empty": "Programme indisponible.",
    "schedule.toolbar": "{timeZone}",
    "schedule.now": "Maintenant {time}",
    "schedule.ariaLabel": "Programme de {station} sur 24 heures pour le {date}",
    "schedule.close": "Fermer le programme",
    "stations.ariaLabel": "Stations",
    "station.nowPlaying": "À l’écoute",
    "station.liveNow": "En direct",
    "station.activeBlock": "Bloc actif",
    "station.recentlyPlayed": "Diffusés récemment",
    "station.schedule": "Programme",
    "station.requestSong": "Demander un morceau",
    "station.skipSong": "Passer le morceau",
    "station.skippingSong": "Passage...",
    "station.skippedSong": "Morceau passé",
    "station.skipError": "Impossible de passer le morceau actuel.",
    "station.scheduleWaiting": "En attente du programme.",
    "stations.introTitle": "De la vraie musique. Une voix bien à elle.",
    "stations.introDescription": "De la musique 100 % créée par des humains, avec des animateurs IA pour vous tenir compagnie",
    "station.description.neuralcast": "Un mélange de genres, d’époques et de découvertes.",
    "station.description.neuralforge": "Du pur metal. Du mélodique au plus intense.",
    "request.title": "Demander un morceau",
    "request.description": "Choisissez un morceau dans la bibliothèque de la station. Il sera ajouté à la file des demandes lorsqu’il sera disponible.",
    "request.close": "Fermer les demandes de morceaux",
    "request.searchLabel": "Rechercher dans le catalogue",
    "request.searchPlaceholder": "Artiste, titre, album ou genre",
    "request.loading": "Chargement des morceaux disponibles...",
    "request.empty": "Aucun morceau ne peut être demandé pour le moment.",
    "request.noMatches": "Aucun morceau ne correspond à votre recherche.",
    "request.submit": "Demander",
    "request.submitting": "Envoi...",
    "request.requested": "Demandé",
    "request.success": "Votre demande a été envoyée.",
    "request.loadError": "Impossible de charger les morceaux disponibles.",
    "request.submitError": "Impossible d’envoyer la demande.",
    "history.title": "Diffusés récemment",
    "history.description": "Morceaux diffusés récemment sur {station}.",
    "history.close": "Fermer les morceaux récents",
    "history.empty": "Aucun morceau récent n’est encore disponible.",
    "history.unavailable": "L’historique récent est indisponible.",
    "history.playedAt": "Diffusé à {time}",
    "history.timeUnknown": "Heure indisponible",
    "track.waiting": "En attente des métadonnées en direct.",
    "track.unavailable": "Métadonnées indisponibles.",
    "status.ready": "Prêt",
    "status.buffering": "Chargement",
    "status.onAir": "À l’antenne",
    "status.paused": "En pause",
    "status.streamError": "Erreur de diffusion",
    "theme.light": "clair",
    "theme.dark": "sombre",
    "theme.system": "système",
    "theme.switchToLight": "Passer au thème clair",
    "theme.switchToDark": "Passer au thème sombre",
    "theme.title": "Thème : {theme}. {action}",
    "about.eyebrow": "À propos de NeuralCast",
    "about.title": "Tout a commencé à la maison, avec une radio et un problème tout simple : choisir quoi écouter.",
    "about.lead": "Ma femme et moi voulions écouter davantage de musique à la maison, mais choisir quoi mettre nous freinait toujours. Nous finissions souvent par revenir aux mêmes choses. Ce qui nous manquait, c’était la simplicité de la radio : on l’allume et quelque chose passe déjà.",
    "about.cta.listen": "Écouter en direct",
    "about.cta.how": "Comment ça marche",
    "about.philosophy.eyebrow": "Philosophie",
    "about.philosophy.title": "Comment tout a vraiment commencé",
    "about.philosophy.card1.kicker": "À la maison",
    "about.philosophy.card1.title": "Je cherchais une meilleure expérience d’écoute au quotidien.",
    "about.philosophy.card1.body": "Nous avons acheté une radio pour la maison et commencé à explorer les radios sur Internet. J’adorais l’idée de pouvoir écouter des stations du monde entier, y compris celles qui n’existent qu’en ligne.",
    "about.philosophy.card2.kicker": "Recherche",
    "about.philosophy.card2.title": "J’ai trouvé de bonnes stations, mais pas celle que je voulais vraiment.",
    "about.philosophy.card2.body": "Je voulais de la musique variée et connue, dans différents genres. Une grande partie de ce que je trouvais était intéressante, mais souvent trop spécialisée ou simplement pas adaptée à une écoute toute la journée à la maison.",
    "about.philosophy.card3.kicker": "Déclic",
    "about.philosophy.card3.title": "C’est alors que créer ma propre station a commencé à sembler possible.",
    "about.philosophy.card3.body": "J’ai commencé modestement avec quelques vieux MP3 que j’avais encore, juste pour voir si l’idée fonctionnait. Il est vite devenu évident que cela ne passerait pas à l’échelle, mais j’étais déjà complètement absorbé par le projet.",
    "about.why.eyebrow": "Pourquoi",
    "about.why.title": "Ce projet a pris tout son sens parce qu’il résolvait à la fois un vrai problème et une curiosité liée à l’IA.",
    "about.why.body1": "À cette époque, je souhaitais vraiment construire quelque chose d’utile avec l’IA. Je cherchais activement des problèmes auxquels elle pouvait s’appliquer, et celui-ci convenait parfaitement puisqu’il faisait déjà partie de notre quotidien.",
    "about.why.body2": "Le projet est ainsi devenu un système entièrement automatisé où les playlists sont générées par l’IA, tout en étant guidées par mes choix, mes contraintes et mes goûts. Je voulais créer quelque chose d’ambitieux, mais aussi quelque chose que nous utiliserions vraiment tous les jours.",
    "about.why.stat1.label": "Origine",
    "about.why.stat1.value": "Un problème d’écoute à la maison",
    "about.why.stat2.label": "Deuxième moteur",
    "about.why.stat2.value": "Une réelle envie de créer avec l’IA",
    "about.why.stat3.label": "Résultat",
    "about.why.stat3.value": "Une radio qui fait partie de notre quotidien",
    "about.how.eyebrow": "Comment ça marche",
    "about.how.title": "Les différentes stations",
    "about.how.step1.title": "NeuralCast est le mix partagé de la maison.",
    "about.how.step1.body": "C’est la station principale que nous avons créée pour le quotidien à la maison. Elle puise dans plus de 30 playlists de genres différents, toutes sélectionnées autour de ce que ma femme et moi aimons vraiment. Nous sommes tous les deux Argentins ; on y trouve donc beaucoup de musique de là-bas, aux côtés de classiques, de grands titres pop, de morceaux plus anciens et de découvertes récentes.",
    "about.how.step2.title": "NeuralForge accueille mon côté plus heavy.",
    "about.how.step2.body": "J’aime aussi beaucoup le metal et le hard rock, mais ma femme ne veut vraiment pas en entendre dans l’ambiance musicale de la maison toute la journée. J’ai donc créé un flux séparé pour cette facette de mes goûts.",
    "about.how.step3.title": "L’animateur IA donne une voix à chacune des deux stations.",
    "about.how.step3.body": "L’animateur IA fait partie intégrante de NeuralCast et de NeuralForge. Entre les morceaux, il présente la musique, raconte des histoires autour des artistes et des albums, et donne un aperçu de la suite. Il apporte de la personnalité à l’écoute et des repères sur la musique, dans un style adapté à chaque station.",
    "about.closing.eyebrow": "Et ensuite",
    "about.closing.title": "Ce projet continue d’évoluer et il n’est pas terminé.",
    "about.closing.body": "Je continue d’affiner la sélection musicale et l’animateur IA au fil de nos écoutes quotidiennes. Les deux stations évoluent avec les découvertes, les idées et ces petits détails qui donnent envie de retrouver une radio.",
    "atlas.eyebrow": "Atlas Sonore & Archives",
    "atlas.title": "Explorer l’ADN musical",
    "atlas.subtitle": "Découvrez comment les playlists se relient, parcourez les décennies du catalogue et recherchez chaque artiste et morceau à l’antenne.",
    "atlas.stationSwitcherAria": "Choisir le catalogue d’une station à explorer",
    "atlas.switchToStation": "Explorer {station}",
    "atlas.loading": "Cartographie des archives de la station…",
    "atlas.retry": "Réessayer",
    "atlas.errorTitle": "Atlas de la station indisponible",
    "atlas.errorUnavailable": "Les archives de la station sont temporairement indisponibles. Réessayez dans quelques instants.",
    "atlas.errorUnconfigured": "Le service Atlas Sonore n’est pas encore configuré dans cet environnement.",
    "atlas.listenLive": "Écouter en direct",
    "atlas.stats.tracks": "Morceaux uniques",
    "atlas.stats.artists": "Artistes",
    "atlas.stats.playlists": "Playlists",
    "atlas.stats.eraSpan": "Période",
    "atlas.stats.bridges": "Passerelles",
    "atlas.stats.episodes": "Épisodes",
    "atlas.map.title": "Constellation des playlists",
    "atlas.map.subtitle": "Chaque point représente une playlist ; les lignes relient celles qui partagent des morceaux.",
    "atlas.map.showAllBridges": "Toutes les passerelles",
    "atlas.map.strongestBridges": "Passerelles majeures",
    "atlas.map.zoomIn": "Zoomer",
    "atlas.map.zoomOut": "Dézoomer",
    "atlas.map.resetView": "Réinitialiser la vue",
    "atlas.map.clearSelection": "Effacer la sélection",
    "atlas.map.listView": "Vue liste",
    "atlas.map.mapView": "Vue carte",
    "atlas.map.bridgeTooltip": "{source} ↔ {target}",
    "atlas.map.sharedTracks": "{count} morceaux communs",
    "atlas.map.noMatches": "Aucune playlist ne correspond aux décennies sélectionnées.",
    "atlas.map.keyboardHint": "Utilisez Tab pour parcourir les playlists et Entrée pour ouvrir les notes de pochette.",
    "atlas.map.ariaLabel": "Carte de constellation des playlists de {station}",
    "atlas.map.matchingCount": "{count} sur {total} playlists",
    "atlas.role.themed": "Bloc thématique",
    "atlas.role.open_only": "Rotation ouverte",
    "atlas.role.reserved_window": "Créneau réservé",
    "atlas.timeline.title": "Frise des décennies",
    "atlas.timeline.subtitle": "Sélectionnez une ou plusieurs décennies pour mettre en évidence les playlists et filtrer les archives.",
    "atlas.timeline.clearDecades": "Effacer le filtre d’époque",
    "atlas.timeline.activeFilter": "Filtre : {decades}",
    "atlas.timeline.tracksLabel": "{count} morceaux",
    "atlas.timeline.allEras": "Toutes les époques",
    "atlas.inspector.title": "Notes de pochette",
    "atlas.inspector.emptyTitle": "Sélectionnez une playlist",
    "atlas.inspector.emptyBody": "Choisissez un point sur la constellation ou une ligne dans la liste pour lire son manifeste, ses passerelles, sa diffusion et sa liste de morceaux complète.",
    "atlas.inspector.manifesto": "Ligne éditoriale",
    "atlas.inspector.placementNotes": "Programmation & placement",
    "atlas.inspector.decadeSpread": "Répartition par décennie",
    "atlas.inspector.connectedPlaylists": "Playlists reliées",
    "atlas.inspector.featuredEpisodes": "Épisodes de podcast liés",
    "atlas.inspector.upcomingBlocks": "Au programme aujourd’hui",
    "atlas.inspector.noUpcomingBlocks": "Aucun bloc dédié n’est programmé aujourd’hui.",
    "atlas.inspector.tracksHeading": "Liste des morceaux",
    "atlas.inspector.filterTracks": "Filtrer par morceau, artiste ou album…",
    "atlas.inspector.sortArtist": "Artiste",
    "atlas.inspector.sortTitle": "Titre",
    "atlas.inspector.sortYear": "Année",
    "atlas.inspector.colArtist": "Artiste",
    "atlas.inspector.colTitle": "Titre",
    "atlas.inspector.colAlbum": "Album",
    "atlas.inspector.colYear": "Année",
    "atlas.inspector.loadingTracks": "Chargement de la liste des morceaux…",
    "atlas.inspector.errorTracks": "Impossible de charger la liste des morceaux de cette playlist pour le moment.",
    "atlas.inspector.close": "Fermer les notes de pochette",
    "atlas.inspector.alsoIn": "Aussi dans",
    "atlas.vault.title": "Archives de la station",
    "atlas.vault.subtitle": "Recherche instantanée parmi tous les artistes, morceaux, albums et playlists en rotation.",
    "atlas.vault.searchPlaceholder": "Rechercher des artistes, morceaux, albums ou playlists…",
    "atlas.vault.clearSearch": "Effacer la recherche",
    "atlas.vault.resultsCount": "{count} résultats",
    "atlas.vault.noResults": "Aucun résultat ne correspond à votre recherche.",
    "atlas.vault.playlistsSpanned": "Playlists",
    "atlas.vault.eraSpan": "Période",
    "atlas.vault.tracksOnStation": "Morceaux sur cette station",
    "atlas.vault.linkedEpisodes": "Présent dans les podcasts",
    "atlas.vault.hostStories": "Notes récentes de l’animateur",
    "atlas.vault.backToResults": "Retour aux archives",
    "atlas.vault.tabArtists": "Artistes",
    "atlas.vault.tabPlaylists": "Playlists",
    "atlas.vault.tabTracks": "Morceaux",
    "atlas.vault.showingTop": "Affichage de {shown} sur {total}",
    "atlas.search.placeholder": "Accéder à une playlist, un artiste, un morceau ou un épisode…",
    "atlas.search.shortcutHint": "Appuyez sur / pour rechercher",
    "atlas.search.clear": "Effacer la recherche",
    "atlas.search.loadingVault": "Chargement complet des archives de la station…",
    "atlas.search.noMatches": "Aucune playlist, aucun artiste, morceau ou épisode trouvé.",
    "atlas.search.groupPlaylists": "Playlists",
    "atlas.search.groupArtists": "Artistes",
    "atlas.search.groupTracks": "Morceaux",
    "atlas.search.groupEpisodes": "Épisodes de podcast",
    "atlas.search.matchesOnMap": "{count} playlists mises en avant sur la carte",
    "atlas.lens.all": "Toutes",
    "atlas.lens.themed": "Blocs thématiques",
    "atlas.lens.open_only": "Rotation ouverte",
    "atlas.lens.has_episodes": "Avec épisode",
    "atlas.lens.most_connected": "Plus reliées",
    "atlas.timeline.pre1950": "Avant 1950",
    "atlas.drawer.back": "Retour",
    "atlas.drawer.playlistNotes": "Notes de playlist",
    "atlas.drawer.artistDossier": "Fiche artiste",
    "atlas.drawer.steppingStones": "Passerelles directes",
    "atlas.drawer.sharedTracksInline": "Morceaux communs",
    "atlas.drawer.onAirNow": "À l’antenne",
    "atlas.drawer.loadingArtist": "Chargement de la fiche artiste…",
    "atlas.drawer.errorArtist": "Impossible de charger la fiche de cet artiste pour le moment.",
    "atlas.drawer.viewAllTracks": "Voir tous les morceaux",
    "atlas.map.onAir": "En direct",
    "atlas.map.smartLabels": "Étiquettes clés",
    "atlas.map.allLabels": "Toutes les étiquettes",
    "atlas.map.clustersOn": "Territoires visibles",
    "atlas.map.clustersOff": "Territoires masqués"
  }
};

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey, params?: TranslationParams) => string;
}

const I18nContext = createContext<I18nContextValue | undefined>(undefined);
const COOKIE_MAX_AGE_SECONDS = 31536000;

export function LanguageProvider({
  children,
  initialLocale
}: {
  children: ReactNode;
  initialLocale: Locale;
}) {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [hasRestoredLocale, setHasRestoredLocale] = useState(false);

  useEffect(() => {
    const storedLocale = window.localStorage.getItem(LOCALE_STORAGE_KEY) ?? readLocaleCookie();
    const preferredLocale = resolvePreferredLocale({
      storedLocale,
      browserLanguage: window.navigator.language
    });

    setLocale(preferredLocale);
    setHasRestoredLocale(true);
  }, []);

  useEffect(() => {
    if (!hasRestoredLocale) {
      return;
    }

    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    document.cookie = `${LOCALE_COOKIE_KEY}=${locale}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; samesite=lax`;
    document.documentElement.lang = locale;
  }, [hasRestoredLocale, locale]);

  return (
    <I18nContext.Provider
      value={{
        locale,
        setLocale,
        t: (key, params) => interpolate(messages[locale][key], params)
      }}
    >
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);

  if (!context) {
    throw new Error("useI18n must be used within LanguageProvider.");
  }

  return context;
}

export function getSegmentTitle(
  segment: ScheduleSegment | undefined,
  locale: Locale
): string {
  if (!segment) {
    return locale === "es"
      ? "Esperando la programación."
      : locale === "fr"
        ? "En attente du programme."
        : "Waiting for schedule.";
  }

  if (segment.kind === "open-slot") {
    return locale === "es" ? "Espacio libre" : locale === "fr" ? "Créneau libre" : "Open slot";
  }

  if (segment.kind === "open-rotation") {
    return locale === "es" ? "Rotación abierta" : locale === "fr" ? "Rotation ouverte" : "Open rotation";
  }

  const presentation = segment.presentation?.[locale];
  if (presentation?.title) {
    return presentation.title;
  }

  if (segment.playlistNames.length === 1) {
    return segment.playlistNames[0];
  }

  return locale === "es"
    ? `${segment.playlistNames.length} playlists activas`
    : locale === "fr"
      ? `${segment.playlistNames.length} playlists actives`
      : `${segment.playlistNames.length} active playlists`;
}

export function getSegmentDetail(
  segment: ScheduleSegment | undefined,
  locale: Locale
): string {
  if (!segment) {
    return locale === "es"
      ? "Se están cargando los metadatos de la programación."
      : locale === "fr"
        ? "Chargement des métadonnées du programme."
        : "Schedule metadata is loading.";
  }

  if (segment.kind === "open-slot") {
    return locale === "es"
      ? "No hay nada programado en esta franja."
      : locale === "fr"
        ? "Rien n’est programmé sur ce créneau."
        : "Nothing scheduled in this window.";
  }

  if (segment.kind === "open-rotation") {
    return locale === "es"
      ? "Mezcla amplia de la rotación activa."
      : locale === "fr"
        ? "Sélection variée issue de la rotation active."
        : "Broad mix from the active rotation.";
  }

  const presentation = segment.presentation?.[locale];
  if (presentation?.description) {
    return presentation.description;
  }

  return segment.playlistNames.join(", ");
}

export function getStationDescription(stationId: StationId, t: I18nContextValue["t"]): string {
  return t(`station.description.${stationId}`);
}

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) {
    return template;
  }

  return Object.entries(params).reduce(
    (message, [key, value]) => message.replaceAll(`{${key}}`, String(value)),
    template
  );
}

function readLocaleCookie(): Locale | undefined {
  const localeCookie = document.cookie
    .split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${LOCALE_COOKIE_KEY}=`));

  const value = localeCookie?.slice(LOCALE_COOKIE_KEY.length + 1);
  return isLocale(value) ? value : undefined;
}
