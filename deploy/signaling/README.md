# Self-hosted signalling

Gopher Slingshot has no game server. Players find each other through an **MQTT broker** (a message relay) and then talk directly over WebRTC. By default the site uses a free public broker and Google's STUN servers. This folder lets you run your own instead, so a public service banning or throttling you can't stop the game.

```
browser ──wss──▶ Cloudflare ──tunnel──▶ cloudflared ──▶ mosquitto      (signalling, this stack)
browser ◀──────────── WebRTC, direct between players ───────────▶ browser
browser ──UDP──▶ coturn (optional)                                       (relay for strict networks)
```

- **`mosquitto`** is the broker. It needs a login and lets that login use only the game's topics.
- **`cloudflared`** connects out to Cloudflare, so you open no ports, need no public IP and manage no TLS certificate.
- **`coturn`** is an optional TURN relay. It is off unless you ask for it, and it does need open ports (see [TURN](#optional-a-turn-relay)).

## What you need

- A machine that runs Docker with Compose v2 (a small VPS, a home server, a Raspberry Pi).
- A free Cloudflare account with a domain on it. The tunnel's public address is a hostname on that domain, such as `signal.example.com`.

## Setup

### 1. Create the tunnel

1. In the Cloudflare dashboard open **Zero Trust → Networks → Tunnels → Create a tunnel**, choose **Cloudflared**, and name it.
2. On the install page, copy the **token**. It is the long string after `--token` or `service install`. You don't need to run the install command it shows.
3. Add a **public hostname** for the tunnel:
   - **Subdomain and domain:** for example `signal` on `example.com`.
   - **Service type:** `HTTP`.
   - **URL:** `mosquitto:9001`. This is the broker's name on the compose network, not `localhost`.

WebSockets work through tunnels by default; there is nothing to enable.

### 2. Configure and start

```sh
cd deploy/signaling
cp .env.example .env
```

Edit `.env`:

- `MQTT_USERNAME` and `MQTT_PASSWORD`: the login players' browsers will use. Pick a long random password.
- `CLOUDFLARE_TUNNEL_TOKEN`: the token from step 1.

Then:

```sh
docker compose up -d
docker compose ps          # both services should be running
docker compose logs -f     # look for "Adding password for user" and a connected tunnel
```

### 3. Check it from outside

```sh
npx wscat -c wss://signal.example.com -s mqtt
```

It should connect (`Connected`). A tunnel that is down, or a wrong service URL, fails here with a 502 or 1033 error. Press Ctrl-C to leave.

### 4. Point the site at it

The site reads three build-time settings. If they are unset it keeps using the public broker, so nothing changes until you set them.

| Setting              | Value                           |
| -------------------- | ------------------------------- |
| `VITE_MQTT_BROKER`   | `wss://signal.example.com`      |
| `VITE_MQTT_USERNAME` | the `MQTT_USERNAME` from `.env` |
| `VITE_MQTT_PASSWORD` | the `MQTT_PASSWORD` from `.env` |

**On GitHub Pages:** in the repository go to **Settings → Secrets and variables → Actions → Variables**, add the three as repository variables, then run the **Deploy static site to GitHub Pages** workflow (Actions tab → Run workflow).

**Locally:** put them in `apps/web/.env.local` (git ignores it) and run `pnpm dev`, or pass them on the command line to `pnpm build`.

Open the site, create a room, and in the browser's developer tools (Network → WS) you should see one connection to your hostname and none to `broker.emqx.io`.

## Things to know

- **The login is not a secret.** It ships in the site's JavaScript, so any visitor can read it. It still does its job: it stops other apps from using your broker by accident, it limits every client to the game's topics, and if someone abuses the broker you can change the password, redeploy the site, and they are out. Don't reuse a password you use anywhere else.
- **Topics.** The login may read and write only topics under `mrtchat/` (RTChat's base topic) and nothing else, not even the broker's own `$SYS` statistics. It's generated at start-up from `MQTT_USERNAME`, so there is no ACL file to edit.
- **Limits.** `mosquitto.conf` caps message size, queue depth and idle time per client. For rate limiting across the whole hostname, add a Cloudflare rate-limiting rule on it.
- **Capacity.** Mosquitto is light; a small machine should hold thousands of idle connections, and each player holds one while in a room. I haven't load-tested this setup. Watch `docker stats` the first time you get a busy day.
- **No state.** Nothing is stored (`persistence false`), so there is nothing to back up. Restarting the broker briefly drops players' signalling, and their browsers reconnect by themselves.

## Optional: a TURN relay

Signalling only introduces players. The game's data then flows directly between browsers, and for roughly one pair in ten that direct path is blocked (strict NATs, some mobile and corporate networks). A TURN relay carries the traffic for those pairs. The public setup has none, so those players can't connect.

TURN needs UDP, which a Cloudflare tunnel does not carry, so `coturn` is exposed directly on the host (host networking, Linux only):

1. Forward these ports to the machine: **UDP and TCP 3478**, and **UDP 49160–49200**.
2. In `.env` set `TURN_USERNAME`, `TURN_PASSWORD` and `TURN_EXTERNAL_IP` (the machine's public IP address).
3. Start it: `docker compose --profile turn up -d`.
4. Give the site the server list. Setting `VITE_ICE_SERVERS` _replaces_ the defaults, so keep a STUN entry:

   ```json
   [
     { "urls": "stun:stun.l.google.com:19302" },
     { "urls": "turn:203.0.113.7:3478", "username": "gopher", "credential": "your-turn-password" }
   ]
   ```

   Put that JSON on one line as the value of `VITE_ICE_SERVERS`, the same way as in step 4 above.

The same caveat applies: the TURN password is visible in the site. The relay refuses to forward into private network ranges, so it can't be used to reach other machines on your network, and `--total-quota` caps concurrent sessions. It can still be used to relay someone else's traffic through your bandwidth. If that worries you, use a managed TURN service (Cloudflare Calls, Metered) and put its server list in `VITE_ICE_SERVERS` instead of running `coturn`; those services issue short-lived credentials, but you need a small endpoint to request them, which this site doesn't include.

## Trying it on one machine, without a tunnel

```sh
docker compose -f docker-compose.yml -f docker-compose.local.yml up mosquitto
```

This publishes the broker on `127.0.0.1:9001` only. Build or run the site with `VITE_MQTT_BROKER=ws://localhost:9001` plus the username and password (plain `ws://` is accepted for `localhost` only, never for other hosts).

## Operating it

| Task                   | Command                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------- |
| Update to newer images | `docker compose pull && docker compose up -d`                                      |
| Change the login       | edit `.env`, `docker compose up -d`, then update the site's variables and redeploy |
| Watch connections      | `docker compose logs -f mosquitto`                                                 |
| Stop everything        | `docker compose down`                                                              |

## Troubleshooting

- **Tunnel shows "inactive" or the hostname returns 502/1033:** check `docker compose logs cloudflared`. A wrong token, or a public hostname that doesn't point at `mosquitto:9001`, are the usual causes.
- **`wscat` connects but the site can't:** the site was built without the three settings, or with a different hostname or password. Redeploy after changing variables; they are read at build time.
- **Broker log shows `not authorised` or `Bad username or password`:** the site's `VITE_MQTT_USERNAME` or `VITE_MQTT_PASSWORD` doesn't match `.env`.
- **The browser console says the connection to `ws://...` was blocked:** an `https` page can't open plain `ws://`. Use the `wss://` tunnel hostname (only `localhost` is allowed to use `ws://`).
- **`docker compose` can't find variables:** run it from `deploy/signaling`, where `.env` lives.
- **TURN players still can't connect:** the ports aren't reachable from outside, or `TURN_EXTERNAL_IP` is wrong. Test with a [WebRTC trickle-ICE page](https://webrtc.github.io/samples/src/content/peerconnection/trickle-ice/) using your `turn:` URL and credentials; a `relay` candidate means it works.

## Reproduce a stalled peer handshake locally

`scripts/smoke-lobby-ice.mjs` opens two independent Chromium profiles in the real lobby using
the vendored RTChat bundle. Its MQTT and TURN servers listen on loopback only. The test first
delays the receiving browser's offer setup so the real relay candidate arrives early, then checks
a normal join. It also holds two incoming offers until they cross, then checks that a direct
connection succeeds without TURN. Both profiles must see the other player and establish a real
WebRTC connection.

Run it with the same optional `aedes`, `ws`, `node-turn`, `mqtt`, and `playwright` test dependencies
used by the mesh stress runner:

```sh
MESH_TEST_DEPS=/path/to/test-dependencies CHROME_BIN=/path/to/chromium node scripts/smoke-lobby-ice.mjs
```

This tests negotiation under a controlled delay, not whether a public or unconfigured deployment
can relay through every network. Keep TURN available in deployments that need that fallback.
