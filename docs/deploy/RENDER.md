# Render static site

The App can also be served from a Render static site. It is the same build as the GitHub Pages
workflow, with the site at the root (`/`) instead of `/access-main/`.

Nothing is created on Render by this repository. The owner sets the site up once in the Render
dashboard, and decides when it goes public.

## Settings

| Setting | Value |
| --- | --- |
| Type | Static Site |
| Repository | this repository, branch `main` |
| Build Command | `bash scripts/render-build.sh` |
| Publish Directory | `apps/web/dist` |
| Environment variable | `NODE_VERSION` = `22` |
| Auto-Deploy | Off, so a site update is a choice (Manual Deploy > Deploy latest commit) |

Add one rewrite under **Redirects/Rewrites** so links into the app open on reload:

| Source | Destination | Action |
| --- | --- | --- |
| `/*` | `/index.html` | Rewrite |

## What the build does

1. Installs the workspace with npm 11.6.2 and pulls the lane packages pinned in `lanes.lock.json`.
2. Fetches only the access-maps commit that `lanes.lock.json` pins, then builds and verifies `pack/v1`.
3. Builds the App, stages the pack and tiles into `apps/web/dist`, and runs the size and precache
   budget check. A build that fails a check does not publish.

The build reads no secret and sends nothing anywhere. The published site makes no request to another
origin.
