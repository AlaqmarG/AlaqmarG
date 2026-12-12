# Profile maintenance

## Where content lives
- `README.md`: employer headers (logo, role, dates), the one line under each strip, the `**Repos:**` and `**Also public:**` link lines under the project graph, the degree line, and the collapsed Toolbox. Anime Overload has no brand asset, so its header is bold text only.
- `scripts/build.mjs`, CONTENT block (top of the file):
  - `HERO_LABEL`, `PHRASES` (rotating tagline, 3 phrases), `STAGES` (5 pipeline nodes)
  - `STRIPS` (3 metric cells per employer plus `education`; each cell is `{viz, value, label, vw?, n?}`, the viz types are the cases in `viz()`, and `n` is the dot count for `dots`)
  - `PROJECTS` (graph nodes: `title`, `metric`, `hook` (one line, about 32 characters max), `glyph` picks an animated icon from `GLYPHS`, `color` is a theme key). Adding a project means a node here and an entry in the README `Repos` line, linked only if its repo is public. The wide graph lays itself out from the number of projects.
- Off-the-clock copy: `offClock()` in `scripts/build.mjs`.
- Palette: `THEMES` in `scripts/lib.mjs`. Brock stays red in both themes.

## Rebuild
- Run `node scripts/build.mjs` for every generated SVG (4 variants each). A WARN line means a string may overflow its slot.
- Run `node scripts/build.mjs --still` to bake the reduced-motion state into every SVG for screenshots. Rebuild without the flag before committing.
- To refresh the live panel locally, run `GITHUB_TOKEN=$(gh auth token) node scripts/live.mjs`. Without a token, or on any API error, it keeps the old files and exits 0.
- The "Recent pushes" list shows the 4 public repos with your latest activity: owned repos by last push, plus any public repo you committed to (org repos such as BrockCSC) by latest commit. Private repos, forks and this profile repo are never listed. Dates use `PROFILE_TZ` (default America/Toronto).
- The language bar weights each public repo you committed to in the last year (org repos included; private repos, forks and this repo excluded) by your commit count, then splits it by that repo's language shares. Markup and build files (HTML, CSS, TeX, Shell, Dockerfile, PLpgSQL…) are left out.
- `.github/workflows/profile.yml` runs `live.mjs` every day at 06:17 UTC and on manual dispatch. It does not touch `main`: `main` is protected by a ruleset (pull request with 1 approval required; only the repo admin can bypass), and the Actions app cannot be added as a bypass actor on a personal repo. Instead it commits the four `status*.svg` files to the root of the `live` branch, only when they changed. The README `Live from GitHub` images load them from `https://raw.githubusercontent.com/AlaqmarG/AlaqmarG/live/`.
- `assets/live/` is git-ignored on `main`. A local `live.mjs` run writes there for preview only; the published copy is on the `live` branch. To refresh by hand, run `gh workflow run profile.yml`.
- Changes to `main` go through a pull request. The admin can merge their own with `gh pr merge --admin`.

## Content rules
- Use only verified facts. Don't invent or round up numbers, and don't merge two facts into a new claim.
- Never mention the CS Games 2026 AI-category win or present CS Games as an achievement. That was not the owner's team.
- Eterna Online is unreleased. Never say or imply that it launched, has players or has numbers.
- No phone number. Nothing from job-application material.
- ARC-AGI runs on a simplified 28-task set. Never claim official ARC scores.
- Keep the page light: at most one short line per job, project hooks live in the graph (not as README bullets), no bullet lists of duties, and visible README text around 250 words or fewer.
- Headings are `###` only, because H1 and H2 draw rules. No tables. No third-party images or services.

## Design rules
- Every animation lives in the SVGs as CSS keyframes. An element's un-animated style is its final, visible state, and `prefers-reduced-motion` turns all animation off. The hero's rotating tagline is swapped for a static line listing all 3 phrases (see the `reduce` option in `svgDoc`).
- Each picture has light, dark, narrow (max-width 600px) and narrow-dark sources. Narrow SVGs are 340 wide with text at 14px or more.
- Brand marks in `assets/brands/` are unaltered and have no backplates. Sources are listed in `SOURCES.json`.
- System font stacks only. Keep each SVG under about 400 KB and all assets under about 4 MB (currently about 1.4 MB).
- The tagline "SWE @ RBC" and the RBC dates go stale after Dec 2026, so update `HERO_LABEL` and the README header then.
