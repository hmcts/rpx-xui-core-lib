const assert = require('node:assert/strict')
const { createServer } = require('node:http')
const express = require('express')
const { XuiNode } = require('@hmcts/rpx-xui-core-lib/node/server')
const { s2s } = require('@hmcts/rpx-xui-core-lib/node/server/auth')

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  return `http://127.0.0.1:${server.address().port}`
}

async function close(server) {
  if (!server?.listening) return
  server.closeAllConnections()
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
}

async function main() {
  const token = `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.signature`
  const requests = []
  let providerMode = 'valid'
  const provider = createServer(async (request, response) => {
    if (request.method !== 'POST' || request.url !== '/lease') return response.writeHead(404).end()
    let rawBody = ''
    for await (const chunk of request) rawBody += chunk
    let body
    try { body = JSON.parse(rawBody) } catch { return response.writeHead(400).end() }
    requests.push(body)
    if (providerMode === 'error') return response.writeHead(503, { 'content-type': 'application/json' }).end('{"error":"synthetic unavailable"}')
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(providerMode === 'empty' ? '' : token))
  })
  let appServer
  try {
    const providerUrl = await listen(provider)
    const app = express()
    const node = new XuiNode(express.Router(), ['auth'])
    app.use(node.configure({ auth: { s2s: {
      microservice: 'synthetic_core',
      s2sEndpointUrl: `${providerUrl}/lease`,
      s2sSecret: 'JBSWY3DPEHPK3PXP',
    } } }))
    let protectedCalls = 0
    app.get('/protected', (request, response) => {
      protectedCalls += 1
      response.json({ serviceAuthorization: request.headers.ServiceAuthorization })
    })
    app.use((error, _request, response, _next) => {
      void _next
      response.status(503).json({ error: error ? 'S2S unavailable' : 'Unknown error' })
    })
    appServer = createServer(app)
    const appUrl = await listen(appServer)
    const getProtected = () => fetch(`${appUrl}/protected`, { signal: AbortSignal.timeout(5_000) })

    const first = await getProtected()
    assert.equal(first.status, 200, 'The packed S2S middleware must admit a valid lease')
    assert.deepEqual(await first.json(), { serviceAuthorization: `Bearer ${token}` })
    assert.equal(requests.length, 1, 'One provider lease must supply the first request')
    assert.equal(requests[0].microservice, 'synthetic_core')
    assert.match(requests[0].oneTimePassword, /^\d{6}$/, 'The real TOTP generator must produce a six-digit code')

    const cached = await getProtected()
    assert.equal(cached.status, 200)
    assert.deepEqual(await cached.json(), { serviceAuthorization: `Bearer ${token}` })
    assert.equal(requests.length, 1, 'A valid cached lease must avoid another provider request')
    assert.equal(protectedCalls, 2)

    s2s.deleteCachedToken()
    providerMode = 'empty'
    const empty = await getProtected()
    assert.equal(empty.status, 503, 'An empty lease must fail closed through the host error handler')
    assert.deepEqual(await empty.json(), { error: 'S2S unavailable' })
    assert.equal(requests.length, 2)
    assert.equal(protectedCalls, 2, 'An empty lease must not enter the protected route')

    providerMode = 'error'
    const unavailable = await getProtected()
    assert.equal(unavailable.status, 503, 'A provider 5xx must fail closed through the host error handler')
    assert.deepEqual(await unavailable.json(), { error: 'S2S unavailable' })
    assert.equal(requests.length, 3)
    assert.equal(protectedCalls, 2, 'A failed lease must not enter the protected route')
  } finally {
    if (appServer) await close(appServer)
    await close(provider)
  }
}

main().catch(error => { process.stderr.write(`${error.stack ?? error}\n`); process.exitCode = 1 })
