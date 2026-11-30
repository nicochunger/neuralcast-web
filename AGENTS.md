# Agent instructions

- **Communication style:** Summarize changes at a product/behavior level—what changed, why it happened in plain terms, any trade-offs or caveats, and what was verified or deployed. Skip low-level implementation details (CSS class names, internal helper/function names, exact line-by-line mechanics) unless the user asks for them or a specific config/code detail is directly relevant to a decision or problem being discussed.

## Git workflow

- When the user says "deploy", build, restart the live VPS service, verify it responds, and commit/push the requested changes.
- After completing requested changes and passing the relevant checks, commit and push directly unless the user asks otherwise; no separate deploy request is needed.
- The repository remotes are already configured with credentials suitable for normal Git operations.
- Use simple Git commands for repository work: inspect with `git status` and `git diff`, then use `git add`, `git commit`, and `git push` as requested.
- Do not require GitHub CLI authentication or introduce a branch/PR workflow unless the user explicitly asks for it.
- Stage only the files belonging to the requested change; leave unrelated worktree changes untouched.

## VPS hosting and deploy

- Production runs on this VPS from `/root/projects/neuralcast-web` (`master` branch) under `neuralcast-web.service` (`/etc/systemd/system/neuralcast-web.service`), serving Next.js on `127.0.0.1:3000` with `NODE_OPTIONS=--max-old-space-size=256` and `MemoryMax=384M`.
- Public HTTPS traffic for `https://neuralcast.fm` and `https://www.neuralcast.fm` is routed to `http://127.0.0.1:3000` through Cloudflare DNS and the `cloudflared` systemd service (`neuralcast-vps` tunnel).
- Runtime secrets live in Git-ignored `.env.local` (`chmod 600`). Keep `HOST_ADMIN_BASE_URL=https://neuralcast.duckdns.org/admin-http` (public URL, not localhost) so generated podcast audio and RSS links work for external listeners, and `NEXTAUTH_URL=https://neuralcast.fm`.
- To deploy changes on `master`: run `npm run typecheck && npm run build`, restart with `systemctl restart neuralcast-web`, verify `http://127.0.0.1:3000/` and `https://neuralcast.fm/` return `200`, and push to `origin/master`.

## Persistent live audio

- Live radio playback is owned exclusively by `AudioPlayerProvider` in the root layout.
- The `#neuralcast-persistent-audio` element must remain mounted directly in the root document, outside client providers and route content. Never move, remove, replace, or recreate it during internal navigation.
- All internal route navigation must use `next/link` or the Next router. Raw internal `<a href>` links, `window.location`, and document reloads terminate live playback and are not allowed.
- Independent preview players, such as the admin test stream, must never reuse, pause, or replace the persistent live-radio element.
- The service worker must not cache or intercept Next.js RSC payloads or other route data. Stale route payloads can force a document reload and terminate playback; only the explicit static asset allowlist may use cache-first behavior.
- Run `npm run check:audio-persistence` after changing the root layout, navigation, or audio code. The production build runs this check automatically.

## UI styling

- Never add colored accent bars, stripes, or thick edge indicators along the left or top edge of cards, nav items, list rows, banners, or notices (whether via `border-left`, `border-top`, `border-inline-start`, `border-block-start`, one-sided `box-shadow: inset`, or `::before`/`::after` edge strips).
- Indicate active, selected, info, warning, or error states with uniform `1px` all-around borders, subtle tinted surfaces, badges, or text/icon color instead.
