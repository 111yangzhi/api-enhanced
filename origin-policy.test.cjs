const test = require('node:test')
const assert = require('node:assert/strict')
const policy = require('./util/origin-policy')
const fs = require('node:fs')

function probe(origin, method = 'GET', path = '/fixture') {
  const req = { headers: { origin }, method, path }
  const out = { code: 200, allowed: false, headers: {} }
  const res = {
    set(name, value) {
      Object.assign(out.headers, typeof name === 'string' ? { [name]: value } : name)
    },
    vary(header) { out.headers.Vary = header },
    status(code) { out.code = code; return res },
    end() {},
  }
  policy(req, res, () => { out.allowed = true })
  return out
}

test('foreign, opaque, absent and lookalike origins never reach handlers', () => {
  for (const origin of ['null', undefined, 'https://mirror.edgeone.dev',
    'https://annuletloveu.pages.dev.invalid', 'https://localhost', '*']) {
    for (const method of ['OPTIONS', 'POST', 'GET', 'HEAD']) {
      const r = probe(origin, method)
      assert.equal(r.code, 403)
      assert.equal(r.allowed, false)
      assert.equal(r.headers['Access-Control-Allow-Origin'], undefined)
    }
  }
})

test('approved clients, preflight and health probes', () => {
  for (const origin of ['https://annuletloveu.pages.dev', 'capacitor://localhost']) {
    const r = probe(origin)
    assert.equal(r.allowed, true)
    assert.equal(r.headers['Access-Control-Allow-Origin'], origin)
    assert.equal(r.headers.Vary, 'Origin')
    assert.equal(probe(origin, 'OPTIONS').code, 204)
    assert.equal(probe(origin, 'OPTIONS').allowed, false)
  }
  for (const path of ['/', '/healthz']) {
    const r = probe(undefined, 'GET', path)
    assert.equal(r.code, 200)
    assert.equal(r.allowed, false)
  }
})

test('policy precedes static assets and cache', () => {
  const src = fs.readFileSync(require.resolve('./server'), 'utf8')
  const guard = src.indexOf("app.use(require('./util/origin-policy'))")
  assert.ok(guard > 0 && guard < src.indexOf('app.use(express.static'))
  assert.ok(guard < src.indexOf("cache('2 minutes'"))
})

test('music authorization precedes cache and never forwards credentials', async t => {
  const src = fs.readFileSync(require.resolve('./server'), 'utf8')
  const index = src.indexOf("app.use(require('./util/music-session'))")
  assert.ok(index > src.indexOf("app.use(require('./util/origin-policy'))"))
  assert.ok(index < src.indexOf('app.use(express.static'))
  const check = require('./util/music-session')
  const pass = 'a'.repeat(32)
  const probeSession = async (value, legacy = false) => {
    let result = 0
    const req = { headers: legacy ? { 'x-requested-with': 'AnnuletMusic '+value } : { 'x-annulet-music': value }, originalUrl: '/private' }
    const res = { status(code) { result = code; return res }, end() {} }
    await check(req, res, () => { result = 200 })
    assert.equal(req.headers['x-annulet-music'], undefined)
    assert.equal(req.headers['x-requested-with'], undefined)
    return result
  }
  assert.equal(await probeSession(''), 401)
  const mock = t.mock.method(global, 'fetch', async (url, init) => {
    assert.equal(url, 'https://annuletloveu.pages.dev/api/music')
    assert.deepEqual(JSON.parse(init.body), { op: 'check', pass })
    return Response.json({ ok: true })
  })
  assert.equal(await probeSession(pass), 200)
  assert.equal(await probeSession(pass, true), 200)
  mock.mock.mockImplementation(async () => Response.json({}, { status: 401 }))
  assert.equal(await probeSession(pass), 401)
  mock.mock.mockImplementation(async () => { throw Error('offline') })
  assert.equal(await probeSession(pass), 503)
})
