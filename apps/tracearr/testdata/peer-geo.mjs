import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { usesPeerGeo, peerGeo, peerFields } from './apps/server/dist/services/siloPeerGeo.js';
import { geoipService } from './apps/server/dist/services/geoip.js';
import { geoasnService } from './apps/server/dist/services/geoasn.js';
import './apps/server/dist/jobs/poller/processor.js';

const server = { type: 'silo', id: 'one' };
const overlay = '100.64.1.2';
assert.equal(usesPeerGeo(server, overlay), false);
await geoipService.initialize('/app/data/GeoLite2-City.mmdb');
await geoasnService.initialize('/app/data/GeoLite2-ASN.mmdb');
assert.ok(geoipService.hasDatabase() && geoasnService.hasDatabase());

const read = (name) => readFileSync('/etc/silo-peer-geo/' + name);
let direct;
const resolver = createServer(
  {
    key: read('tls.key'),
    cert: read('tls.crt'),
    ca: read('ca.crt'),
    requestCert: true,
    rejectUnauthorized: true,
  },
  (req, res) => {
    assert.ok(req.socket.authorized);
    assert.equal(req.url, '/v1/peer');
    assert.equal(req.headers['x-overlay-ip'], overlay);
    if (direct) res.writeHead(200, { 'X-Direct-IP': direct });
    else res.writeHead(204);
    res.end();
  },
);
resolver.listen(0, '127.0.0.1');
await once(resolver, 'listening');
try {
  process.env.SILO_PEER_GEO_URL = 'https://127.0.0.1:' + resolver.address().port;
  process.env.SILO_PEER_GEO_SERVER_ID = server.id;
  assert.ok(usesPeerGeo(server, overlay));
  assert.ok(usesPeerGeo(server, 'fd7a:115c:a1e0::1'));
  assert.ok(!usesPeerGeo(server, '100.128.1.1'));
  assert.ok(!usesPeerGeo({ ...server, id: 'two' }, overlay));
  assert.ok(!usesPeerGeo({ ...server, type: 'plex' }, overlay));

  const place = async () => peerFields(overlay, await peerGeo(overlay));
  const networks = new Set();
  for (direct of ['8.8.8.8', '2606:4700:4700::1111']) {
    const row = await place();
    assert.equal(row.ipAddress, overlay);
    assert.equal(row.isLocal, false);
    assert.equal(row.geoCountry, geoipService.lookup(direct).countryCode);
    assert.equal(row.geoAsnNumber, geoasnService.lookup(direct).number);
    assert.ok(row.geoAsnNumber);
    networks.add(row.geoAsnNumber);
  }
  assert.equal(networks.size, 2);
  for (direct of [undefined, overlay, 'invalid', '192.168.1.1']) {
    const row = await place();
    assert.equal(row.ipAddress, overlay);
    assert.equal(row.isLocal, false);
    assert.equal(row.geoCountry, null);
    assert.equal(row.geoAsnNumber, null);
  }
} finally {
  resolver.close();
}
// When the plugin is offline, a previous location must not survive.
const offline = await peerGeo(overlay);
assert.equal(offline.country, null);
assert.equal(offline.isLocal, false);
