# Docker deployment

## Tailscale address readiness at boot

On the dedicated HomeLab host, Docker could start before `100.116.82.3` was assigned. Both containers failed their published-port bindings; manually starting them afterward left empty network attachments in this Docker version. Recovery used `docker compose ... up -d --force-recreate --no-build --wait` for each environment, preserving named data volumes.

The host now installs `scripts/start-after-tailscale.py` at `/opt/openrustplus/bin/start-after-tailscale.py` and `scripts/docker-tailscale.conf` as `/etc/systemd/system/docker.service.d/openrustplus-tailscale.conf`. The drop-in orders Docker after tailscaled and waits for the actual bind address before dockerd restores containers. It keeps the original Tailscale-only port bindings. `scripts/openrustplus-boot.service` is enabled as an additional named-container startup check after Docker; it does not publish new ports. These templates target this deployment's address and container names; adapt them before reuse elsewhere. Run `systemctl daemon-reload` after installing/updating units. The helper requires Python 3 and iproute2 on the host.

Four Python tests cover delayed address assignment, absent-address timeout, wait-only operation without Docker recursion, and rejected command inputs. The installed units passed `systemd-analyze verify`, and the address precheck passed on the host. No additional Proxmox reboot was performed for testing. Public live/test health and authenticated live map/WebSocket checks passed after recovery.

## Dedicated Proxmox VM: live and test

Use the new dedicated Docker VM for both environments. Separate Compose projects isolate their containers, networks and named data volumes; this is logical isolation within one VM. The main dashboard stays slim in both deployments.

Copy `.env.live.example` to `.env.live` and `.env.test.example` to `.env.test`. Set different strong administrator passwords, keep `PORT` inside the container at its default 8080, and set `ORP_BIND_IP` in both files to the new VM's Tailscale address when Caddy runs on another machine. Live publishes 8080 and test publishes 8081. The templates use separate image tags and project names. Test starts in demo mode; keep real pairing credentials out of it unless explicitly performing a controlled integration test.

```sh
docker compose --env-file .env.live config --quiet
docker compose --env-file .env.test config --quiet
docker compose --env-file .env.test up -d --build
docker compose --env-file .env.test ps
# Start live after checking the test deployment:
docker compose --env-file .env.live up -d --build
docker compose --env-file .env.live ps
```

The expected data volumes are `orp-live_orp_data` and `orp-test_orp_data`. Never copy the test data volume over live. Updating test uses the `test` image tag and does not retag the live image. Promote the verified release files to live and build its separate tag when ready.

Prepared HTTPS origins are `https://rustplus.haschk.de` and `https://rustplus-test.haschk.de`. If the existing Caddy server is the public endpoint at `haschk.de`, add DNS CNAME records `rustplus` and `rustplus-test` targeting `haschk.de`. Preserve existing DNS records. The Caddy site blocks in `Caddyfile.environments.example` are additions to the existing configuration; set their upstreams to the new VM's Tailscale address on ports 8080 and 8081. Caddy's existing process/container needs network access to those Tailscale ports. Confirm the Caddy host before applying DNS or proxy changes.

The environment templates have `COOKIE_SECURE=1`; use their HTTPS hostnames to sign in and perform the Connect handoff. Different hostnames and independent data volumes keep login cookies and signing secrets separate.

The official Compose CLI has rendered and validated both templates locally, confirming distinct project names, ports, volumes, image tags, HTTPS origins and test demo mode. This is configuration validation; container builds, Tailscale reachability and Caddy routing still require the actual VM.

## Single environment

Build a deployment archive on Windows with `npm run package:deploy`. Prepare the portable Connect runtime first with `npm run prepare:connect-runtime` if it is not already present. Packaging runs application and native checks, rebuilds the Connect ZIP, and verifies every archive entry against a SHA-256 manifest. Local data and credentials are excluded. Extract the resulting archive from `Versions` on the Docker host. The current Connect download is the ZIP bundle; old standalone development executables are omitted.

Copy `.env.example` to `.env` and set a strong `ADMIN_PASSWORD`. Keep this file on the Docker host. The default Compose binding is `127.0.0.1:8080`.

Before starting, compare the archive's SHA-256 with its accompanying `.sha256` file. On a host with Node.js 20 or newer, run `node scripts/verify-deploy.mjs` from the extracted directory. It checks every listed file against `DEPLOY-MANIFEST.json` without installing dependencies and rejects unsafe paths, duplicate entries and symbolic links in listed paths. You can also pass the extracted directory as an argument. This detects corruption of listed files; it does not authenticate the publisher or check unlisted files. A Docker-only host can run the same check with `docker run --rm -v "$PWD:/release:ro" -w /release node:22-alpine node scripts/verify-deploy.mjs`.

```sh
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 openrustplus
```

Open `http://localhost:8080` in Chrome on the Docker host. To open it from another computer on your home network, set `ORP_BIND_IP` in `.env` to the Docker host's LAN address and visit `http://<that-address>:8080`. Set `ORP_PORT` to change the published port. Existing `TAILSCALE_IP` values remain supported when `ORP_BIND_IP` is empty. Recreate the service after changing the binding with `docker compose up -d`.

The named `orp_data` volume stores accounts, pairing credentials, plans, and screenshots. It survives container replacement. Back it up before upgrades; `docker compose down --volumes` deletes it. The `/health` endpoint reports HTTP service health and the Rust connection state separately, so an unpaired installation can still be healthy.

## HTTPS and account handoff

Put Caddy, Nginx Proxy Manager, or another reverse proxy in front of port 8080 and enable WebSocket forwarding. Set `PUBLIC_URL=https://your-hostname` and `COOKIE_SECURE=1`, then recreate the service. A proxy in another container must reach the Docker host's published address or share a Docker network with this service; its own `localhost` refers to itself.

OpenRustPlus's existing one-time credential import and Steam account linking use this public origin. Run the credential helper on the PC with Chrome or Edge, using the handoff instructions generated by the web application. Direct credential import requires HTTPS. Keep the generated one-time code private and start a new handoff if it expires. The helper and web application must use the same installation URL.

## Upgrade

Back up the data volume and `.env`, update the project files, then run `docker compose up -d --build`. Check container health, sign in, and verify paired server connectivity and saved plans. Building and running this image requires Docker Engine and the Docker Compose plugin on the target host.
