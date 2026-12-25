import { isStaff } from '@tracearr/shared';
import { readFile } from 'node:fs/promises';
import { get } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { geoipService, NULL_LOCATION } from './geoip.js';
import { lookupGeoIP } from './plexGeoip.js';
const overlay = new BlockList();
overlay.addSubnet('100.64.0.0', 10);
overlay.addSubnet('fd7a:115c:a1e0::', 48, 'ipv6');
function isOverlay(ip) {
  const family = isIP(ip);
  return family !== 0 && overlay.check(ip, family === 6 ? 'ipv6' : 'ipv4');
}
export function usesPeerGeo(server, ip) {
  const id = process.env.SILO_PEER_GEO_SERVER_ID;
  return (
    server.type === 'silo' &&
    !!process.env.SILO_PEER_GEO_URL &&
    (!id || id === server.id) &&
    isOverlay(ip)
  );
}
async function currentPeer(ip, details = false) {
  const dir = '/etc/silo-peer-geo/';
  const [ca, cert, key] = await Promise.all(
    ['ca.crt', 'tls.crt', 'tls.key'].map((name) => readFile(dir + name)),
  );
  const url = new URL('/v1/peer', process.env.SILO_PEER_GEO_URL);
  return new Promise((resolve, reject) => {
    const req = get(
      url,
      {
        ca,
        cert,
        key,
        agent: false,
        signal: AbortSignal.timeout(1500),
        headers: { 'X-Overlay-IP': ip, ...(details && { 'X-Peer-Details': '1' }) },
      },
      (res) => {
        const direct = res.headers['x-direct-ip'];
        res.resume();
        if (details) return resolve(displayPath(res.statusCode, res.headers));
        resolve(res.statusCode === 200 && typeof direct === 'string' ? direct : undefined);
      },
    );
    req.on('error', reject);
  });
}
// Keep the endpoint out of the session, cache keys, logs and Plex GeoIP.
export async function peerGeo(ip) {
  try {
    const addr = await currentPeer(ip);
    if (addr && isIP(addr) && !isOverlay(addr) && !geoipService.isPrivateIP(addr)) {
      return { ...(await lookupGeoIP(addr, false)), isLocal: false };
    }
  } catch {
    // A disconnected plugin must not interrupt polling or retain an old location.
  }
  return { ...NULL_LOCATION, isLocal: false };
}
export function peerFields(ipAddress, geo) {
  return {
    ipAddress,
    geoCity: geo.city,
    geoRegion: geo.region,
    geoCountry: geo.countryCode ?? geo.country,
    geoContinent: geo.continent,
    geoPostal: geo.postal,
    geoLat: geo.lat,
    geoLon: geo.lon,
    geoAsnNumber: geo.asnNumber,
    geoAsnOrganization: geo.asnOrganization,
    isLocal: geo.isLocal,
  };
}

function displayPath(status, headers) {
  if (status !== 200 && status !== 204) return { path: 'unknown' };
  const path = headers['x-peer-path'];
  const client = headers['x-client-ip'] ?? headers['x-direct-ip'];
  if (
    (path === 'direct' || (!path && status === 200)) &&
    typeof client === 'string' &&
    isIP(client) &&
    !isOverlay(client)
  )
    return { path: 'direct', client };
  if (path === 'peer-relay') return { path };
  if (path === 'derp') {
    const region = headers['x-derp-region'];
    return {
      path,
      region: typeof region === 'string' && /^[a-z0-9-]{1,16}$/i.test(region) ? region : undefined,
    };
  }
  return { path: 'unknown' };
}

// Invoked only after the existing session route checks server access and scope.
// Never decorate cached session objects or serialize details in a normal response.
export async function livePeer(request, reply, session) {
  reply.header('Cache-Control', 'private, no-store');
  if (
    !isStaff(request.user.role) ||
    session.stoppedAt ||
    session.state === 'stopped' ||
    !session.server ||
    !usesPeerGeo(session.server, session.ipAddress)
  )
    return reply.code(204).send();
  let details;
  try {
    details = await currentPeer(session.ipAddress, true);
  } catch {
    details = { path: 'unknown' };
  }
  return { overlay: session.ipAddress, ...details };
}
