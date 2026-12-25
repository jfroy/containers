# Tracearr with Silo peer geolocation

The image inherits the official Tracearr release and its GeoLite2 City and ASN databases. A separate build stage applies a zero-fuzz patch to the compiled poller and exports the existing unknown location constant. The final stage copies the changed server modules and versioned web assets. No startup patching or Tracearr source checkout is required.

Set `SILO_PEER_GEO_URL` to the internal HTTPS origin of the [Silo Tailscale resolver](https://github.com/jfroy/silo-plugin-tailscale/pull/1). Mount its CA and a dedicated client identity as `ca.crt`, `tls.crt`, and `tls.key` in `/etc/silo-peer-geo`. The client certificate needs the DNS SAN `tracearr-peer-geo`. If Tracearr monitors multiple Silo servers, set `SILO_PEER_GEO_SERVER_ID` to the corresponding Tracearr server ID. Without a URL the normal poller runs unchanged.

The poller refreshes the location for each active overlay session on every poll. The poller uses direct addresses only with the local MaxMind readers. The session keeps the overlay IP and latest placement, including unknown if the resolver fails or the path becomes relayed.

## Live session details

When an owner or admin opens a live Silo session, the Location section shows the tailnet IP, the current direct client IP when available, and the path. DERP displays the peer region code when reported. Peer relays omit the relay address. The browser refreshes every 15 seconds while the sheet is open. The existing session route checks access and returns an uncached snapshot for requests with `X-Silo-Peer: 1`. This snapshot is never added to the session, Valkey or history. The normal IP label remains for other sessions.

## Updating

Renovate tracks the upstream tag in docker-bake.hcl. Run `mise run local-build tracearr` from the repo root. The image test exercises the patched modules against a loopback mTLS server and the bundled databases. If the patch fails, compare the new image's `/app/apps/server/dist/jobs/poller/processor.js` and `services/geoip.js` with the patch. Check all placement calls, same-IP caching and guarded database updates before refreshing the hunks.

The web transform checks the compiled SessionContent structure at build time. If it changes, compare the updated web bundle with the upstream SessionDetailSheet component before adjusting the anchors in scripts/patch-web.mjs. The transform versions the entry and dependent chunks together to avoid stale browser caches.
