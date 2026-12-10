# First live pairing

The deployed live installation is https://rustplus.haschk.de. The separate demo is https://rustplus-test.haschk.de; importing credentials into the demo does not configure live.

## Administrator access

Sign in to live with the installation's administrator account first. A new **Sign in with Steam** account starts as a viewer and cannot configure Connect. From the administrator's Account page, **Link Steam account** associates your Steam identity with that existing administrator account. Do not unlink or replace an existing association without checking which account it belongs to.

The initial administrator credentials are held privately in `/opt/openrustplus/config/.env.live` on container 109. If needed, view only `ADMIN_USER` and `ADMIN_PASSWORD` in your own root console with:

```sh
sed -n '/^ADMIN_USER=/p; /^ADMIN_PASSWORD=/p' /opt/openrustplus/config/.env.live
```

This displays the password on your console. Do not paste that output into chat, screenshots or support logs. Test credentials are separate.

## Connect and pair

1. In live Admin, download **Connect for this server** and extract the entire ZIP on the Windows PC with Chrome or Edge.
2. Create a fresh one-time import code. Run `OpenRustPlus-Connect.exe`, confirm its URL is `https://rustplus.haschk.de`, paste the code and choose **Connect with Steam**. Complete Steam authentication yourself.
3. Wait for **Configuration imported** in Connect and the website receipt. This proves import, not pairing. If the code expires, create another; do not reuse it.
4. Join the intended Rust server in the game and use its Rust+ pairing control. Return to the website and select/connect the paired server if required.
5. Confirm live server name, map, team positions and a real device action. Configure RustMaps in Admin if using that renderer, then compare monument/player positions with the game's map. Farming spawn layers require the matching `.map` file; a rendered image alone does not supply spawn data.

For a failed handoff, report the visible error and whether the website receipt says waiting, importing or failed. Do not share the one-time code, Steam password, browser cookies or imported configuration.

Public HTTPS and authenticated WebSocket checks passed on deployment. Actual Steam/FCM registration, in-game pairing and map alignment still require this live acceptance check.
