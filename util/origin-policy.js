// Browser cross-origin policy only. Never use Origin as an account credential.
const trusted = new Set([
  'https://annuletloveu.pages.dev',
  'capacitor://localhost',
])

function originPolicy(req, res, next) {
  const origin = req.headers.origin
  res.vary('Origin')
  if (origin === undefined && ['GET', 'HEAD'].includes(req.method)) {
    // Render health probes must never reach the upstream music API.
    if (req.path === '/' || req.path === '/healthz') {
      return res.status(200).end('OK')
    }
  }
  if (!trusted.has(origin)) {
    res.set('Cache-Control', 'no-store')
    return res.status(403).end()
  }
  res.set({
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    'Access-Control-Allow-Headers': 'X-Requested-With,Content-Type,X-Annulet-Music',
    'Access-Control-Allow-Methods': 'PUT,POST,GET,DELETE,OPTIONS',
  })
  if (req.method === 'OPTIONS') return res.status(204).end()
  return next()
}

module.exports = originPolicy
