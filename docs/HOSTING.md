# Static hosting on GitHub Pages

This application must build to static files with no required runtime backend.

## GitHub Pages

1. In repository Settings → Pages → Build and deployment, choose **GitHub Actions** as source.
2. Push to `main` or run the **Deploy static site to GitHub Pages** workflow manually.
3. Once deployment succeeds, visit https://modularizer.github.io/gopher-slingshot/.

The workflow builds `apps/web` with `GITHUB_PAGES=true`, which configures Vite's asset base to `/gopher-slingshot/`. The published artifact is `apps/web/dist`; do not publish the repository root.

## Local development

Before running the static build, use `git lfs pull` to hydrate illustrations and 3D assets. The checkout steps in repository CI and Pages explicitly include Git LFS.

Run `./install.sh` once, then `pnpm dev`. Run `pnpm build` for the default root-relative build, or `GITHUB_PAGES=true pnpm build` for Pages-compatible output.

## Constraints

GitHub Pages is static hosting only. The initial solo prototype does not require an application server. Future WebRTC multiplayer can use public MQTT signaling, but those services are not offline and are not provided by Pages. If adding client-side routes, implement hash routing or a Pages-compatible fallback before linking to nested paths. Device motion permissions and PWA/offline caching need separate testing and implementation; static hosting by itself does not guarantee offline functionality.

Deployment status has not been verified by a live workflow run.
