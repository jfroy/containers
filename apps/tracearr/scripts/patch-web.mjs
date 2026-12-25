// Patch the shipped React bundle at build time. Match the sheet by its
// structure rather than assuming Vite keeps the same local variable names.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const read = (path) => readFileSync(path, 'utf8');
const script = read('/patches/peer-ui.js');
const html = read('index.html');
const entry = html.match(/src="\.\/assets\/(index-[\w-]+\.js)"/)?.[1];
assert.ok(entry, 'missing Vite entry');
const files = new Map(
  readdirSync('assets')
    .filter((name) => name.endsWith('.js'))
    .map((name) => [name, read('assets/' + name)]),
);
let code = files.get(entry);
const matches = [
  ...code.matchAll(
    /function [\w$]+\(\{session:([\w$]+),onNavigate:[\w$]+\}\)\{[^;]{0,240}?,([\w$]+)=!![\w$]+&&[\w$]+\([\w$]+\.role\),\[[^\]]+\]=([\w$]+)\.useState\(!1\)/g,
  ),
];
assert.equal(matches.length, 1, 'expected one SessionContent');
const [{ index, 1: session, 2: staff, 3: react }] = matches;
const start = code.indexOf(';', index) + 1;
const label = code.indexOf('(`labels.ipAddress`)', start);
const end = code.indexOf('),' + session + '.geoLat!==null&&' + session + '.geoLon!==null&&', label);
assert.ok(
  start > index && label > start && label - start < 30000 && end > label && end - label < 600,
);
const expr = /children:([\w$]+)$/.exec(code.slice(0, label));
assert.ok(expr && code.slice(label, end).includes(session + '.ipAddress||'));
const before = label - expr[1].length;
code =
  code.slice(0, start) +
  `const siloRows=useSiloPeer(${react},${session},${staff});` +
  code.slice(start, before) +
  'siloRows?"Tailnet IP":' +
  code.slice(before, end + 1) +
  ',siloRows' +
  code.slice(end + 1) +
  '\n' +
  script;
files.set(entry, code);

// Assets are immutable for a year. Give the entry and its reverse imports
// new URLs together so lazy chunks share one instance of the application.
const suffix = createHash('sha256').update(code).digest('hex').slice(0, 12);
const changed = new Set([entry]);
for (const target of changed) {
  for (const [name, source] of files) if (source.includes(target)) changed.add(name);
}
function rename(name) {
  return name.slice(0, -3) + '-' + suffix + '.js';
}
function rewrite(source) {
  for (const name of changed) source = source.replaceAll(name, rename(name));
  return source;
}
for (const name of changed)
  writeFileSync('/web-update/assets/' + rename(name), rewrite(files.get(name)));
writeFileSync('/web-update/index.html', rewrite(html));
