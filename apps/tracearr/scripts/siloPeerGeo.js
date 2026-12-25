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
async function currentAddress(ip) {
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
        headers: { 'X-Overlay-IP': ip },
      },
      (res) => {
        const direct = res.headers['x-direct-ip'];
        res.resume();
        resolve(res.statusCode === 200 && typeof direct === 'string' ? direct : undefined);
      },
    );
    req.on('error', reject);
  });
}
// Keep the endpoint out of the session, cache keys, logs and Plex GeoIP.
export async function peerGeo(ip) {
  try {
    const addr = await currentAddress(ip);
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
