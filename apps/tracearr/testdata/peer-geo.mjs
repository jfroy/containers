import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import {
  livePeer,
  usesPeerGeo,
  peerGeo,
  peerFields,
} from './apps/server/dist/services/siloPeerGeo.js';
import { geoipService } from './apps/server/dist/services/geoip.js';
import { geoasnService } from './apps/server/dist/services/geoasn.js';
import './apps/server/dist/jobs/poller/processor.js';
import './apps/server/dist/routes/sessions/index.js';
import { Script } from 'node:vm';
const html = readFileSync('/app/apps/web/dist/index.html', 'utf8');
const entry = html.match(/src="\.\/assets\/(index-[\w-]+\.js)"/)[1];
const bundle = readFileSync('/app/apps/web/dist/assets/' + entry, 'utf8');
assert.ok(bundle.includes('siloRows?"Tailnet IP"'));
assert.ok(bundle.includes(',siloRows,'));
const hook = new Script(
  bundle.slice(bundle.lastIndexOf('function useSiloPeer(')) + ';useSiloPeer',
).runInNewContext();
function render(value, active = true) {
  const react = {
    useState: () => [value],
    useEffect: () => {},
    createElement: (_, props, ...children) => children.flat().join(' '),
  };
  return hook(
    react,
    { id: 'play', server, ipAddress: overlay, stoppedAt: active ? null : 1 },
    true,
  );
}

const server = { type: 'silo', id: 'one' };
const overlay = '100.64.1.2';
assert.equal(usesPeerGeo(server, overlay), false);
await geoipService.initialize('/app/data/GeoLite2-City.mmdb');
await geoasnService.initialize('/app/data/GeoLite2-ASN.mmdb');
assert.ok(geoipService.hasDatabase() && geoasnService.hasDatabase());

const read = (name) => readFileSync('/etc/silo-peer-geo/' + name);
let direct, path;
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
    if (req.headers['x-peer-details'] === '1' && path) {
      res.setHeader('X-Peer-Path', path);
      if (path === 'direct') res.setHeader('X-Client-IP', direct);
      if (path === 'derp') res.setHeader('X-DERP-Region', 'sfo');
    }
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

  const session = Object.freeze({ server, ipAddress: overlay, state: 'playing', stoppedAt: null });
  const reply = {
    header(k, v) {
      assert.equal(k, 'Cache-Control');
      assert.match(v, /no-store/);
    },
    code(n) {
      assert.equal(n, 204);
      return { send: () => null };
    },
  };
  const show = async (role = 'admin', row = session) => livePeer({ user: { role } }, reply, row);
  assert.equal(await show('member'), null);
  assert.equal(await show('owner', { ...session, stoppedAt: 1 }), null);
  direct = '8.8.8.8';
  path = 'direct';
  const detail = { ...(await show()), id: 'play' };
  assert.equal(render(detail), 'Client IP 8.8.8.8 Connection Direct');
  assert.equal(render(detail, false), null);
  assert.equal(render({ ...detail, id: 'other' }), null);
  direct = undefined;
  for (const [kind, label] of [
    ['derp', 'DERP relay · SFO'],
    ['peer-relay', 'Peer relay'],
    [undefined, 'Unknown'],
  ]) {
    path = kind;
    const result = await show('owner');
    assert.equal(result.client, undefined);
    assert.equal(render({ ...result, id: 'play' }), 'Client IP Unavailable Connection ' + label);
  }
} finally {
  resolver.close();
}
// When the plugin is offline, a previous location must not survive.
const offline = await peerGeo(overlay);
assert.equal(offline.country, null);
assert.equal(offline.isLocal, false);
