// Only the temporary pass is sent to the issuer, never the music URL or cookies.
module.exports = async function musicSession(req, res, next) {
  const pass = req.headers['x-annulet-music']
  delete req.headers['x-annulet-music']
  if (typeof pass !== 'string' || !/^[a-f0-9]{32}$/.test(pass)) {
    return res.status(401).end()
  }
  try {
    const response = await fetch('https://annuletloveu.pages.dev/api/music', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ op: 'check', pass }),
      signal: AbortSignal.timeout(5000),
      redirect: 'error',
    })
    if (!response.ok || (await response.json()).ok !== true) {
      return res.status(response.status >= 500 ? 503 : 401).end()
    }
  } catch {
    return res.status(503).end()
  }
  return next()
}
