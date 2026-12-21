# Static hosting

This application must build to static files with no required runtime backend.

## GitHub Pages

1. In repository Settings → Pages → Build and deployment, choose **GitHub Actions** as source.
2. Push to `main` or run the **Deploy static site to GitHub Pages** workflow manually.
3. Once deployment succeeds, visit https://modularizer.github.io/gopher-slingshot/.

The workflow builds `apps/web` with `GITHUB_PAGES=true`, which configures Vite's asset base to `/gopher-slingshot/`. The published artifact is `apps/web/dist`; do not publish the repository root.

## Cloudflare Pages

Production is served at https://gopher.torinhalsted.com/ by the Cloudflare Pages project `gopher-slingshot-git`, connected to `modularizer/gopher-slingshot` on branch `main`. The build command is `pnpm build`, the output directory is `apps/web/dist`, and it uses Node.js 22 (`NODE_VERSION=22`) and pnpm 10.33.0 (`PNPM_VERSION=10.33.0`) on build image v3. Cloudflare's own Git push trigger is off. A GitHub push webhook on the repository (all branches) calls the Pages deploy hook `every-push` for branch `main`. Every push to the repository therefore starts a production build and publishes it to `gopher-slingshot-git.pages.dev` and `gopher.torinhalsted.com`, including commits with `[skip ci]` or other skip markers. The custom domain's proxied `CNAME` points to `gopher-slingshot-git.pages.dev`. The earlier direct-upload project remains as `gopher-slingshot-direct-upload`.

For a manual root-hosted deployment, build without `GITHUB_PAGES` and deploy `apps/web/dist`:

```sh
npx wrangler login
pnpm build
npx wrangler pages deploy apps/web/dist --project-name gopher-slingshot-git --branch main
```

Both production hosts share the existing GitHub Pages room scope, so the same room code joins the same room from either site. Other deployments keep separate room scopes.

## Local development

Before running the static build, use `git lfs pull` to hydrate illustrations and 3D assets. The checkout steps in repository CI and Pages explicitly include Git LFS.

Run `./install.sh` once, then `pnpm dev`. Run `pnpm build` for the default root-relative build, or `GITHUB_PAGES=true pnpm build` for Pages-compatible output.

## Self-hosted signalling

By default multiplayer uses a free public MQTT broker and Google STUN servers. To run your own, so that a public service banning or throttling the site can't stop multiplayer, see [deploy/signaling](../deploy/signaling/README.md): a Docker Compose stack with a login-protected broker behind a Cloudflare tunnel, and an optional TURN relay. The site picks it up from the `VITE_MQTT_BROKER`, `VITE_MQTT_USERNAME`, `VITE_MQTT_PASSWORD` and `VITE_ICE_SERVERS` build settings, which the Pages workflow reads from repository variables. Unset, they change nothing.

## Constraints

GitHub Pages is static hosting only. The initial solo prototype does not require an application server. Future WebRTC multiplayer can use public MQTT signaling, but those services are not offline and are not provided by Pages. If adding client-side routes, implement hash routing or a Pages-compatible fallback before linking to nested paths. Device motion permissions and PWA/offline caching need separate testing and implementation; static hosting by itself does not guarantee offline functionality.

Deployment status has not been verified by a live workflow run.

## Installing on iPhone or iPad

Use **Install on iPhone** or **Install on iPad** near the build date on the welcome screen or in the lobby. iOS installs from the browser’s **Share → Add to Home Screen** menu, not a site-triggered prompt. Leave **Open as Web App** on if offered. If the Google app doesn’t show **Add to Home Screen**, open the link in Safari.

## Recovering an installed app that missed an update

Open [the update page](https://modularizer.github.io/gopher-slingshot/street-view-lab/update.html) in the browser that installed the game. Select **Check for updates**, then close and reopen the installed app. This does not clear player settings. The page is network-only so it can check for updates even if the installed game is serving an older offline build. If the icon still opens to a blank screen, **Open game online** starts from a fresh page without erasing the app’s saved data. Tap the build date and time on the first screen to start a manual check. The result says whether that displayed build is current.
