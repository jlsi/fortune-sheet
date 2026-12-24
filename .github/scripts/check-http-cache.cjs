const assert = require('node:assert/strict');
const http = require('node:http');
const { createRequire } = require('node:module');
const requireHere = createRequire(process.cwd() + '/package.json');
const CachePolicy = requireHere('http-cache-semantics');
const CacheableRequest = requireHere('cacheable-request');
const request = { url: 'https://example.invalid/template', method: 'GET', headers: { 'accept-language': 'ja' } };
const policy = new CachePolicy(request, { status: 200, headers: { 'cache-control': 'public, max-age=60', vary: 'accept-language' } });
assert.equal(policy.storable(), true);
assert.equal(CachePolicy.fromObject(policy.toObject()).satisfiesWithoutRevalidation(request), true);
assert.equal(policy.satisfiesWithoutRevalidation({ ...request, headers: { 'accept-language': 'en' } }), false);
let hits = 0;
const server = http.createServer((req, res) => {
  hits++;
  res.writeHead(200, { 'cache-control': 'public, max-age=60' });
  res.end('local template fixture');
});
async function main() {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const cached = new CacheableRequest(http.request, new Map());
  const url = `http://127.0.0.1:${server.address().port}/fixture`;
  function get() {
    return new Promise((resolve, reject) => {
      const operation = cached(url, response => {
        let body = '';
        response.on('data', data => { body += data; });
        response.on('end', () => resolve(body));
        response.on('error', reject);
      });
      operation.on('request', req => { req.on('error', reject); req.end(); });
      operation.on('error', reject);
    });
  }
  assert.equal(await get(), 'local template fixture');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(await get(), 'local template fixture');
  assert.equal(hits, 1);
  console.log('cache policy serialization, Vary, and cacheable-request local HTTP integration passed');
}
const timeout = setTimeout(() => { console.error('local cache integration timed out'); process.exit(1); }, 10000).unref();
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => { clearTimeout(timeout); server.close(); });
