// Offline full-stack browser verification for Sonic Atlas & Station Vault (/explore) — Direction B.
// Spins up an ephemeral read-only FastAPI instance (reading real local station files with
// isolated temp dirs and dummy offline env) and a local Next.js server, verifies slim core
// payload + GZip + lazy /vault & /artist endpoints, Spotlight search (/ shortcut), Quick-Lens
// filters, collapsed Pre-1950s decade ribbon, progressive labels + cluster territories,
// unified sticky Detail Drawer with breadcrumbs (Playlist <-> Artist), persistent audio
// identity, en/es/fr locales, mobile/desktop layout, and 503 graceful degradation.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createServer } = require("node:http");
const { spawn } = require("node:child_process");
const { once } = require("node:events");

function loadPlaywright() {
  const candidates = [
    process.env.ATLAS_PLAYWRIGHT_MODULE,
    process.env.EPISODE_PLAYWRIGHT_MODULE,
    "playwright",
    "/root/.npm/_npx/7d835fc058142333/node_modules/playwright",
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch {
      // Try next candidate
    }
  }
  throw new Error(
    "Unable to resolve Playwright. Set ATLAS_PLAYWRIGHT_MODULE or install playwright."
  );
}

const { chromium } = loadPlaywright();

async function reservePort() {
  const srv = createServer();
  srv.listen(0, "127.0.0.1");
  await once(srv, "listening");
  const { port } = srv.address();
  await new Promise((resolve) => srv.close(resolve));
  return port;
}

async function waitForHttp(url, label, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
      lastError = new Error(`HTTP ${res.status} from ${url}`);
    } catch (err) {
      lastError = err;
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out waiting for ${label} at ${url}: ${lastError}`);
}

async function stopChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  child.kill("SIGTERM");
  await Promise.race([
    once(child, "exit"),
    new Promise((resolve) =>
      setTimeout(() => {
        if (child.exitCode === null) child.kill("SIGKILL");
        resolve();
      }, 5000)
    ),
  ]);
}

function makeSyntheticSchedule(stationId) {
  const today = new Date().toISOString().slice(0, 10);
  const playlistName = stationId === "neuralforge" ? "Classic Metal" : "Classic Rock";
  return {
    stationId,
    timeZone: "Europe/Zurich",
    date: today,
    segments: [
      {
        startTime: `${today}T18:00:00Z`,
        endTime: `${today}T20:00:00Z`,
        title: `${playlistName} Spotlight`,
        playlistNames: [playlistName],
      },
    ],
  };
}

function makeSyntheticNowPlaying(stationId) {
  if (stationId === "neuralforge") {
    return {
      stationId: "neuralforge",
      artist: "Iron Maiden",
      title: "Hallowed Be Thy Name",
      nowPlaying: { artist: "Iron Maiden", title: "Hallowed Be Thy Name" },
    };
  }
  return {
    stationId: "neuralcast",
    artist: "Pink Floyd",
    title: "Time",
    nowPlaying: { artist: "Pink Floyd", title: "Time" },
  };
}

async function installOfflineRoutes(page) {
  await page.route("**/api/nowplaying/**", (route) => {
    const url = route.request().url();
    const stationId = url.includes("neuralforge") ? "neuralforge" : "neuralcast";
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(makeSyntheticNowPlaying(stationId)),
    });
  });
  await page.route("**/api/host-companion/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "{}" })
  );
  await page.route("**/api/schedule/**", (route) => {
    const url = route.request().url();
    const stationId = url.includes("neuralforge") ? "neuralforge" : "neuralcast";
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(makeSyntheticSchedule(stationId)),
    });
  });
  await page.route("**/api/time**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ timestamp: Math.floor(Date.now() / 1000) }),
    })
  );
  await page.route("**/_vercel/insights/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/javascript", body: "" })
  );
  await page.route("**/listen/**", (route) =>
    route.fulfill({ status: 204, body: "" })
  );
}

async function assertNoOverflow(page, label) {
  const metrics = await page.evaluate(() => {
    const hero = document.querySelector("section[aria-labelledby='atlas-page-heading']");
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      heroScrollWidth: hero ? hero.scrollWidth : 0,
      heroClientWidth: hero ? hero.clientWidth : 0,
    };
  });
  assert.ok(
    metrics.scrollWidth <= metrics.innerWidth,
    `Horizontal overflow detected (${label}): scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`
  );
  assert.ok(
    metrics.heroScrollWidth <= metrics.heroClientWidth + 1,
    `Hero internal clipping detected (${label}): hero.scrollWidth=${metrics.heroScrollWidth} > hero.clientWidth=${metrics.heroClientWidth}`
  );
}

async function assertNoMissingAtlasKeys(page, label) {
  const leaked = await page.evaluate(() => {
    const text = document.body.innerText || "";
    const matches = text.match(/\batlas\.[a-zA-Z0-9_.]+\b/g) || [];
    return [...new Set(matches)];
  });
  assert.deepEqual(
    leaked,
    [],
    `Missing i18n keys rendered (${label}): ${leaked.join(", ")}`
  );
}

(async () => {
  const backendRoot = path.resolve(
    process.env.ATLAS_BACKEND_ROOT || path.join(process.cwd(), "..", "NeuralCast")
  );
  const venvPython = path.join(backendRoot, ".venv", "bin", "python");
  const pythonBin =
    process.env.ATLAS_PYTHON_BIN ||
    (fs.existsSync(venvPython) ? venvPython : "python3");
  const screenshotDir = process.env.ATLAS_SCREENSHOT_DIR || "";
  if (screenshotDir) {
    fs.mkdirSync(screenshotDir, { recursive: true });
  }

  const apiPort = await reservePort();
  const webPort = await reservePort();
  const apiBase = `http://127.0.0.1:${apiPort}`;
  const webBase = `http://127.0.0.1:${webPort}`;

  const inlineServerPy = `
import tempfile
from pathlib import Path
import uvicorn
from neuralcast.admin_api.app import create_app
from neuralcast.admin_api.favorites import FavoriteStore
from neuralcast.admin_api.jobs import JobManager

with tempfile.TemporaryDirectory(prefix="sonic-atlas-e2e-") as td_str:
    td = Path(td_str)
    app = create_app(
        job_manager=JobManager(base_dir=td / "admin_http"),
        favorite_store=FavoriteStore(
            path=td / "favorites.json",
            lock_path=td / "favorites.lock",
        ),
    )
    uvicorn.run(app, host="127.0.0.1", port=${apiPort}, log_level="warning")
`;

  const backendEnv = {
    PATH: process.env.PATH || "/usr/local/bin:/usr/bin:/bin",
    HOME: process.env.HOME || "/root",
    PYTHONPATH: path.join(backendRoot, "src"),
    NEURALCAST_ADMIN_HTTP_TOKEN: "offline-e2e-token",
    AZURACAST_BASE_URL: "http://127.0.0.1:9",
    AZURACAST_API_KEY: "offline-dummy-key",
    PYTHONUNBUFFERED: "1",
  };

  let backendStderr = "";
  const apiProc = spawn(pythonBin, ["-c", inlineServerPy], {
    cwd: backendRoot,
    env: backendEnv,
    stdio: ["ignore", "pipe", "pipe"],
  });
  apiProc.stderr.on("data", (chunk) => {
    backendStderr += chunk.toString();
  });

  let webStderr = "";
  let webProc = null;
  let browser = null;

  try {
    await waitForHttp(`${apiBase}/healthz`, "FastAPI backend", 45000);

    // --- 0. DIRECT FASTAPI DIRECTION B CONTRACT & PAYLOAD SIZE CHECKS ---
    const ncRes = await fetch(`${apiBase}/public/atlas/neuralcast`, {
      headers: { "Accept-Encoding": "gzip" },
    });
    assert.equal(ncRes.status, 200, "FastAPI /public/atlas/neuralcast must return 200");
    assert.equal(
      ncRes.headers.get("content-encoding"),
      "gzip",
      "FastAPI atlas endpoint must support GZip compression"
    );
    const ncEtag = ncRes.headers.get("etag");
    assert.ok(ncEtag, "FastAPI atlas endpoint must emit ETag");
    const nc304 = await fetch(`${apiBase}/public/atlas/neuralcast`, {
      headers: { "If-None-Match": ncEtag },
    });
    assert.equal(nc304.status, 304, "FastAPI atlas endpoint must honor If-None-Match 304");

    const ncRawText = await ncRes.text();
    const ncBytes = Buffer.byteLength(ncRawText, "utf8");
    const ncAtlas = JSON.parse(ncRawText);
    assert.ok(
      ncBytes < 95_000,
      `Slim /public/atlas/neuralcast payload must stay compact, got ${ncBytes} B`
    );
    assert.equal("artists" in ncAtlas, false, "Slim atlas payload must omit bloated inline artists");
    assert.ok(
      Array.isArray(ncAtlas.top_artists) && ncAtlas.top_artists.length > 0 && ncAtlas.top_artists.length <= 24,
      "Slim atlas payload must expose up to 24 top_artists summaries"
    );
    assert.ok(
      Array.isArray(ncAtlas.clusters) && ncAtlas.clusters.length >= 4,
      "NeuralCast slim atlas must include semantic cluster regions"
    );

    const nfRes = await fetch(`${apiBase}/public/atlas/neuralforge`);
    assert.equal(nfRes.status, 200, "FastAPI /public/atlas/neuralforge must return 200");
    const nfRawText = await nfRes.text();
    const nfBytes = Buffer.byteLength(nfRawText, "utf8");
    const nfAtlas = JSON.parse(nfRawText);
    assert.ok(
      nfBytes < 55_000,
      `Slim /public/atlas/neuralforge payload must stay compact, got ${nfBytes} B`
    );
    assert.ok(
      Array.isArray(nfAtlas.clusters) && nfAtlas.clusters.length >= 3,
      "NeuralForge slim atlas must include semantic cluster regions"
    );

    // Verify lazy /vault and /artist/{slug} endpoints
    const ncVaultRes = await fetch(`${apiBase}/public/atlas/neuralcast/vault`);
    assert.equal(ncVaultRes.status, 200, "/public/atlas/neuralcast/vault must return 200");
    const ncVault = await ncVaultRes.json();
    assert.ok(
      Array.isArray(ncVault.artists) && ncVault.artists.length >= 1000,
      "NeuralCast vault must return full artist catalog"
    );

    const sampleArtist =
      ncVault.artists.find((a) => a.slug === "pink-floyd") ||
      ncVault.artists.find((a) => a.playlists.length >= 2) ||
      ncVault.artists[0];
    const artistRes = await fetch(
      `${apiBase}/public/atlas/neuralcast/artist/${encodeURIComponent(sampleArtist.slug)}`
    );
    assert.equal(artistRes.status, 200, "/public/atlas/neuralcast/artist/{slug} must return 200");
    const artistDetailPayload = await artistRes.json();
    assert.equal(artistDetailPayload.artist.slug, sampleArtist.slug);
    assert.ok(Array.isArray(artistDetailPayload.related_playlists));
    assert.equal(
      (await fetch(`${apiBase}/public/atlas/neuralcast/artist/nonexistent-artist-xyz`)).status,
      404,
      "Unknown artist slug must return 404"
    );

    webProc = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        String(webPort),
      ],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          NODE_OPTIONS: "--max-old-space-size=256",
          HOST_ADMIN_BASE_URL: apiBase,
          HOST_ADMIN_TOKEN: "offline-e2e-token",
          NEXTAUTH_SECRET: "offline-e2e-nextauth-secret",
          NEXTAUTH_URL: webBase,
          ADMIN_EMAIL: "admin@example.test",
          ADMIN_PASSWORD_HASH: "offline-fixture",
        },
        stdio: ["ignore", "pipe", "pipe"],
      }
    );
    webProc.stderr.on("data", (chunk) => {
      webStderr += chunk.toString();
    });

    await waitForHttp(`${webBase}/explore`, "Next.js server", 45000);

    browser = await chromium.launch({
      args: [
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--disable-gpu",
        "--disable-extensions",
        "--disable-background-networking",
        "--no-first-run",
        "--js-flags=--max-old-space-size=192",
      ],
    });

    // --- 1. DESKTOP (1440x900) DIRECTION B E2E & PERSISTENT AUDIO JOURNEY ---
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    page.setDefaultTimeout(60000);
    const pageErrors = [];
    const consoleErrors = [];
    let allowExpected503ConsoleError = false;

    page.on("pageerror", (err) => pageErrors.push(String(err)));
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        const text = msg.text();
        if (allowExpected503ConsoleError && text.includes("503")) return;
        consoleErrors.push(text);
      }
    });

    await installOfflineRoutes(page);

    // Start at Live Radio (/) and capture persistent audio DOM node identity
    await page.goto(`${webBase}/`, { waitUntil: "domcontentloaded" });
    await page.locator("#neuralcast-persistent-audio").waitFor({ state: "attached" });
    const hasAudio = await page.evaluate(() => {
      const el = document.getElementById("neuralcast-persistent-audio");
      window.__audioEl = el;
      return Boolean(el);
    });
    assert.equal(hasAudio, true, "#neuralcast-persistent-audio must exist on /");

    // Navigate via SiteHeader Explore tab -> /explore
    const exploreLink = page.locator(".primaryNavigation a", { hasText: "Explore" });
    await exploreLink.click();
    await page.waitForURL((u) => u.pathname === "/explore");
    await page.getByRole("heading", { name: "Explore the musical DNA", exact: true }).waitFor();
    assert.equal(
      await exploreLink.getAttribute("aria-current"),
      "page",
      "Explore tab must carry aria-current=page on /explore"
    );
    assert.equal(
      await page.evaluate(
        () => window.__audioEl === document.getElementById("neuralcast-persistent-audio")
      ),
      true,
      "#neuralcast-persistent-audio identity must survive / -> /explore"
    );

    // Wait for lazy /api/atlas/neuralcast/vault to populate full artist count in Vault tab
    await page.waitForFunction(
      (expectedArtists) => {
        const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
        return tabs.some((t) => (t.textContent || "").includes(String(expectedArtists)));
      },
      ncVault.artists.length
    );

    // Instant 0ms station switch to NeuralForge (shallow replaceState URL sync) preserving audio identity
    const nfButton = page.getByRole("button", { name: /Explore NeuralForge/i });
    await nfButton.click();
    await page.waitForFunction(
      () => new URL(window.location.href).searchParams.get("station") === "neuralforge"
    );
    await page.waitForFunction(
      (expected) => document.querySelectorAll("[data-playlist-slug]").length === expected,
      nfAtlas.playlists.length
    );
    assert.equal(
      await page.evaluate(
        () => window.__audioEl === document.getElementById("neuralcast-persistent-audio")
      ),
      true,
      "#neuralcast-persistent-audio identity must survive instant station switch"
    );

    // Navigate to Podcasts (/episodes) and back to Live Radio (/) preserving audio identity
    await page.locator(".primaryNavigation a", { hasText: "Podcasts" }).click();
    await page.waitForURL((u) => u.pathname === "/episodes");
    assert.equal(
      await page.evaluate(
        () => window.__audioEl === document.getElementById("neuralcast-persistent-audio")
      ),
      true,
      "#neuralcast-persistent-audio identity must survive /explore -> /episodes"
    );

    await page.locator(".primaryNavigation a", { hasText: "Live radio" }).click();
    await page.waitForURL((u) => u.pathname === "/");
    assert.equal(
      await page.evaluate(
        () => window.__audioEl === document.getElementById("neuralcast-persistent-audio")
      ),
      true,
      "#neuralcast-persistent-audio identity must survive /episodes -> /"
    );

    // Return to Explore -> NeuralCast for full Direction B desktop checks & screenshots
    await page.locator(".primaryNavigation a", { hasText: "Explore" }).click();
    await page.waitForURL((u) => u.pathname === "/explore");
    const ncButton = page.getByRole("button", { name: /Explore NeuralCast/i });
    if ((await ncButton.getAttribute("aria-pressed")) !== "true") {
      await ncButton.click();
    }
    await page.waitForFunction(
      (expected) => document.querySelectorAll("[data-playlist-slug]").length === expected,
      ncAtlas.playlists.length
    );
    // Ensure lazy vault loaded on NeuralCast too
    await page.waitForFunction(
      (expectedArtists) => {
        const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
        return tabs.some((t) => (t.textContent || "").includes(String(expectedArtists)));
      },
      ncVault.artists.length
    );

    // Verify On Air Now live badge matches synthetic Pink Floyd track
    await page.getByText(/On air now: Pink Floyd/i).waitFor({ state: "visible" });

    // Verify NeuralCast collapsed Pre-1950s decade ribbon has exactly 9 bars!
    const ncDecadeCount = await page.locator("[data-decade]").count();
    assert.equal(
      ncDecadeCount,
      9,
      `NeuralCast collapsed decade ribbon must have 9 bars (Pre-1950s + 1950s..2020s), got ${ncDecadeCount}`
    );
    await page.locator('[data-decade="pre-1950"]').waitFor({ state: "visible" });

    // Verify progressive label toggle & cluster territories toggle exist on NeuralCast
    const clustersToggle = page.locator('[data-clusters-toggle="true"]');
    const labelsToggle = page.locator('[data-labels-toggle="true"]');
    await clustersToggle.waitFor({ state: "visible" });
    await labelsToggle.waitFor({ state: "visible" });
    assert.equal(await clustersToggle.getAttribute("aria-pressed"), "true");
    assert.equal(await labelsToggle.getAttribute("aria-pressed"), "false");

    await assertNoOverflow(page, "NeuralCast desktop overview");
    await assertNoMissingAtlasKeys(page, "NeuralCast desktop EN");

    // Capture Desktop NeuralCast above-the-fold (1440x900) AND full-page overview screenshots
    await page.evaluate(() => window.scrollTo(0, 0));
    if (screenshotDir) {
      await page.screenshot({
        path: path.join(screenshotDir, "sonic-atlas-neuralcast-abovefold-desktop.png"),
        fullPage: false,
      });
      await page.screenshot({
        path: path.join(screenshotDir, "sonic-atlas-neuralcast-desktop.png"),
        fullPage: true,
      });
    }

    // Exercise cluster & progressive label toggles
    await clustersToggle.click();
    assert.equal(await clustersToggle.getAttribute("aria-pressed"), "false");
    await clustersToggle.click();
    assert.equal(await clustersToggle.getAttribute("aria-pressed"), "true");

    await labelsToggle.click();
    assert.equal(await labelsToggle.getAttribute("aria-pressed"), "true");
    await labelsToggle.click();
    assert.equal(await labelsToggle.getAttribute("aria-pressed"), "false");

    // Exercise Quick-Lens filter pills
    const hasEpisodesLens = page.locator('[data-lens="has_episodes"]');
    await hasEpisodesLens.click();
    assert.equal(await hasEpisodesLens.getAttribute("aria-pressed"), "true");
    await page.locator('[data-lens="most_connected"]').click();
    await page.locator('[data-lens="all"]').click();
    assert.equal(await page.locator('[data-lens="all"]').getAttribute("aria-pressed"), "true");

    // Exercise Pre-1950s decade filtering & clear
    const pre1950Btn = page.locator('[data-decade="pre-1950"]');
    await pre1950Btn.click();
    assert.equal(await pre1950Btn.getAttribute("aria-pressed"), "true");
    const clearDecadesBtn = page.getByRole("button", { name: /Clear era filter/i });
    await clearDecadesBtn.waitFor({ state: "visible" });
    await clearDecadesBtn.click();
    assert.equal(await pre1950Btn.getAttribute("aria-pressed"), "false");

    // Exercise Spotlight Search: "/" keyboard shortcut -> dropdown jump results -> live map highlight
    await page.locator("#atlas-page-heading").click();
    await page.keyboard.press("/");
    const spotlightInput = page.locator('[data-spotlight-input="true"]');
    assert.equal(
      await spotlightInput.evaluate((el) => el === document.activeElement),
      true,
      "Pressing '/' must focus Spotlight search input"
    );
    await spotlightInput.fill("Pink Floyd");
    const spotlightDropdown = page.locator('[data-spotlight-dropdown="true"]');
    await spotlightDropdown.waitFor({ state: "visible" });
    await spotlightDropdown.getByText(/playlists highlighted on map/i).waitFor({ state: "visible" });
    await spotlightDropdown.getByRole("button", { name: /Pink Floyd/i }).first().waitFor({ state: "visible" });
    // Escape clears Spotlight query cleanly
    await spotlightInput.press("Escape");
    assert.equal(await spotlightInput.inputValue(), "");
    await spotlightDropdown.waitFor({ state: "hidden" });

    // Exercise Unified Sticky Detail Drawer: Playlist Liner Notes -> Artist Dossier -> Breadcrumb Back
    const targetNcPlaylist =
      ncAtlas.playlists.find((p) => p.slug === "classic-rock") ||
      ncAtlas.playlists.slice().sort((a, b) => b.bridge_count - a.bridge_count)[0];
    const targetNode = page.locator(`[data-playlist-slug="${targetNcPlaylist.slug}"]`);
    const targetOrb = targetNode.locator("circle").first();
    await page.locator("svg[role='img']").scrollIntoViewIfNeeded();
    const orbBox = await targetOrb.boundingBox();
    assert.ok(orbBox && orbBox.width > 0, "Target playlist orb must have visible geometry");
    await page.mouse.move(orbBox.x + orbBox.width / 2, orbBox.y + orbBox.height / 2);
    await page.mouse.click(orbBox.x + orbBox.width / 2, orbBox.y + orbBox.height / 2);

    const playlistDrawer = page.locator(
      `[data-drawer-kind="playlist"][data-inspector-slug="${targetNcPlaylist.slug}"]`
    );
    await playlistDrawer.waitFor({ state: "visible" });
    // Wait for on-demand tracklist to load
    await playlistDrawer.locator('input[type="search"]').waitFor({ state: "visible" });
    await assertNoOverflow(page, "NeuralCast desktop with playlist drawer");

    // Capture Desktop NeuralCast with sticky Classic Rock Liner Notes Drawer open
    await page.evaluate(() => window.scrollTo(0, 0));
    if (screenshotDir) {
      await page.screenshot({
        path: path.join(screenshotDir, "sonic-atlas-neuralcast-inspector-desktop.png"),
        fullPage: false,
      });
    }

    // Click an artist inside the tracklist -> transitions unified drawer to Artist Dossier!
    const trackSearch = playlistDrawer.locator('input[type="search"]');
    await trackSearch.fill("Pink Floyd");
    const pfArtistBtn = playlistDrawer.getByRole("button", { name: "Pink Floyd", exact: true }).first();
    await pfArtistBtn.waitFor({ state: "visible" });
    await pfArtistBtn.click();

    const artistDrawer = page.locator('[data-drawer-kind="artist"][data-artist-dossier="pink-floyd"]');
    await artistDrawer.waitFor({ state: "visible" });
    await artistDrawer.getByRole("heading", { name: "Pink Floyd", exact: true }).waitFor();
    const drawerBackBtn = artistDrawer.locator('[data-drawer-back="true"]');
    await drawerBackBtn.waitFor({ state: "visible" });
    assert.ok(
      (await artistDrawer.locator("ul li").count()) >= 1,
      "Artist dossier inside unified drawer must show station tracks"
    );

    // Capture Desktop NeuralCast with Artist Dossier open inside unified drawer (showing breadcrumbs)
    await page.evaluate(() => window.scrollTo(0, 0));
    if (screenshotDir) {
      await page.screenshot({
        path: path.join(screenshotDir, "sonic-atlas-neuralcast-artist-drawer-desktop.png"),
        fullPage: false,
      });
    }

    // Click Breadcrumb Back -> returns smoothly to Classic Rock Playlist Liner Notes!
    await drawerBackBtn.click();
    await playlistDrawer.waitFor({ state: "visible" });

    // Escape closes the unified drawer
    await page.keyboard.press("Escape");
    await playlistDrawer.waitFor({ state: "hidden" });

    // Exercise Locale switching: EN -> ES -> FR -> EN with zero missing Direction B keys
    const langTrigger = page.locator(".languageMenuTrigger");
    await langTrigger.scrollIntoViewIfNeeded();
    await langTrigger.click();
    await page.getByRole("menuitemradio", { name: "Español" }).click();
    await page.getByRole("heading", { name: "Explorá el ADN musical", exact: true }).waitFor();
    await page.locator('[data-decade="pre-1950"]').getByText("Pre-1950", { exact: true }).waitFor();
    await assertNoMissingAtlasKeys(page, "NeuralCast desktop ES");

    await langTrigger.click();
    await page.getByRole("menuitemradio", { name: "Français" }).click();
    await page.getByRole("heading", { name: "Explorer l’ADN musical", exact: true }).waitFor();
    await page.locator('[data-decade="pre-1950"]').getByText("Avant 1950", { exact: true }).waitFor();
    await assertNoMissingAtlasKeys(page, "NeuralCast desktop FR");

    await langTrigger.click();
    await page.getByRole("menuitemradio", { name: "English" }).click();
    await page.getByRole("heading", { name: "Explore the musical DNA", exact: true }).waitFor();

    // Switch to NeuralForge on Desktop & capture screenshots
    await page.getByRole("button", { name: /Explore NeuralForge/i }).click();
    await page.waitForFunction(
      (expected) => document.querySelectorAll("[data-playlist-slug]").length === expected,
      nfAtlas.playlists.length
    );
    await page.getByText(/On air now: Iron Maiden/i).waitFor({ state: "visible" });
    assert.equal(
      await page.locator('[data-labels-toggle="true"]').count(),
      0,
      "NeuralForge (<= 20 playlists) should show all labels cleanly without smart-labels toggle"
    );
    await assertNoOverflow(page, "NeuralForge desktop overview");
    await assertNoMissingAtlasKeys(page, "NeuralForge desktop EN");

    await page.evaluate(() => window.scrollTo(0, 0));
    if (screenshotDir) {
      await page.screenshot({
        path: path.join(screenshotDir, "sonic-atlas-neuralforge-desktop.png"),
        fullPage: false,
      });
    }
    await page.close();

    // --- 2. MOBILE (390x844) NEURALCAST & NEURALFORGE + SCREENSHOTS ---
    const mPage = await context.newPage();
    mPage.setDefaultTimeout(60000);
    await mPage.setViewportSize({ width: 390, height: 844 });
    mPage.on("pageerror", (err) => pageErrors.push(`mobile: ${err}`));
    mPage.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(`mobile: ${msg.text()}`);
    });
    await installOfflineRoutes(mPage);
    await mPage.goto(`${webBase}/explore?station=neuralcast`, { waitUntil: "domcontentloaded" });
    await mPage.getByRole("heading", { name: "Explore the musical DNA", exact: true }).waitFor();

    // On < 640px, list view becomes active after hydration matchMedia effect
    await mPage.locator('button[aria-pressed="true"]', { hasText: "List view" }).waitFor({
      state: "visible",
    });
    assert.equal(await mPage.locator("[data-decade]").count(), 9);
    await assertNoOverflow(mPage, "NeuralCast mobile list view");
    await assertNoMissingAtlasKeys(mPage, "NeuralCast mobile EN");

    if (screenshotDir) {
      await mPage.screenshot({
        path: path.join(screenshotDir, "sonic-atlas-neuralcast-mobile.png"),
        fullPage: true,
      });
    }

    // Verify toggling to Map view on mobile stays overflow-free
    await mPage.getByRole("button", { name: "Map view", exact: true }).click();
    await mPage.locator("svg[role='img']").waitFor({ state: "visible" });
    await assertNoOverflow(mPage, "NeuralCast mobile map view");
    await mPage.getByRole("button", { name: "List view", exact: true }).click();

    // Switch to NeuralForge on mobile & capture screenshot
    await mPage.getByRole("button", { name: /Explore NeuralForge/i }).click();
    await mPage.waitForFunction(
      () => new URL(window.location.href).searchParams.get("station") === "neuralforge"
    );
    await mPage.waitForTimeout(300);
    await assertNoOverflow(mPage, "NeuralForge mobile view");
    await assertNoMissingAtlasKeys(mPage, "NeuralForge mobile EN");

    await mPage.evaluate(() => window.scrollTo(0, 0));
    if (screenshotDir) {
      await mPage.screenshot({
        path: path.join(screenshotDir, "sonic-atlas-neuralforge-mobile.png"),
        fullPage: true,
      });
    }
    await mPage.close();

    // --- 3. GRACEFUL DEGRADATION WHEN BACKEND /api/atlas/* RETURNS 503 ---
    await stopChild(apiProc);
    const dPage = await context.newPage();
    dPage.setDefaultTimeout(60000);
    await dPage.setViewportSize({ width: 1440, height: 900 });
    dPage.on("pageerror", (err) => pageErrors.push(`degraded: ${err}`));
    await installOfflineRoutes(dPage);
    allowExpected503ConsoleError = true;

    const degradedApiRes = await fetch(`${webBase}/api/atlas/neuralcast`);
    assert.equal(degradedApiRes.status, 503, "/api/atlas/neuralcast must return 503 when upstream is down");
    const degradedBody = await degradedApiRes.json();
    assert.equal(degradedBody.code, "unavailable");

    // Force client /api/atlas/neuralforge 503 (before idle prefetch) and switch to NeuralForge
    // so Direction B's shallow client switch renders the graceful degraded state banner cleanly.
    await dPage.route("**/api/atlas/neuralforge", (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: "Sonic Atlas service unavailable",
          code: "unavailable",
          station: "neuralforge",
        }),
      })
    );
    await dPage.goto(`${webBase}/explore?station=neuralcast`, { waitUntil: "domcontentloaded" });
    await dPage.getByRole("heading", { name: "Explore the musical DNA", exact: true }).waitFor();
    await dPage.getByRole("button", { name: /Explore NeuralForge/i }).click();
    const alertBanner = dPage.locator('section[role="alert"]');
    await alertBanner.waitFor({ state: "visible" });
    const retryBtn = alertBanner.getByRole("button", { name: /Try again/i });
    await retryBtn.waitFor({ state: "visible" });
    await alertBanner.getByRole("link", { name: /Listen live/i }).waitFor({ state: "visible" });
    await retryBtn.click();
    await alertBanner.waitFor({ state: "visible" });
    await assertNoOverflow(dPage, "Degraded 503 state");
    await dPage.close();
    await context.close();

    assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join("\n")}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join("\n")}`);

    console.log(
      `Sonic Atlas Direction B browser verification passed: slim core payload ` +
        `(NeuralCast ${ncBytes} B + GZip, NeuralForge ${nfBytes} B), lazy /vault & /artist/{slug}, ` +
        `persistent audio across / -> /explore -> 0ms station switch -> /episodes -> /, ` +
        `Spotlight / shortcut + live map highlight, Quick-Lens filters, 9-bar Pre-1950s ribbon, ` +
        `cluster territories & smart/all labels toggles, unified sticky Detail Drawer (Playlist <-> Artist + Back), ` +
        `live On Air Now pulse, en/es/fr locales, zero overflow/clipping on desktop & mobile, and 503 degradation.`
    );
  } catch (err) {
    if (backendStderr) console.error("[backend stderr]\n" + backendStderr.slice(-2000));
    if (webStderr) console.error("[next stderr]\n" + webStderr.slice(-2000));
    throw err;
  } finally {
    if (browser) await browser.close();
    await stopChild(webProc);
    await stopChild(apiProc);
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
