const assert = require('node:assert/strict')
const { createServer } = require('node:http')
const { mkdtemp, readdir, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const express = require('express')
const { XuiNode } = require('@hmcts/rpx-xui-core-lib/node/server')
const { AUTH } = require('@hmcts/rpx-xui-core-lib/node/server/auth')

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  return `http://127.0.0.1:${server.address().port}`
}

async function close(server) {
  if (!server.listening) return
  server.closeAllConnections()
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
}

async function main() {
  let discoveryRequests = 0
  const provider = createServer((request, response) => {
    if (request.url !== '/.well-known/openid-configuration') {
      response.writeHead(404).end()
      return
    }
    discoveryRequests += 1
    if (discoveryRequests <= 2) {
      response.writeHead(503, { 'content-type': 'application/json' }).end('{"error":"synthetic unavailable"}')
      return
    }
    const address = provider.address()
    assert.ok(address && typeof address !== 'string', 'The synthetic OIDC provider must have a TCP address')
    const issuer = `http://127.0.0.1:${address.port}`
    response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
      issuer,
      authorization_endpoint: `${issuer}/authorize`,
      token_endpoint: `${issuer}/token`,
      jwks_uri: `${issuer}/jwks`,
      response_types_supported: ['code'],
      subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['RS256'],
      grant_types_supported: ['authorization_code'],
      token_endpoint_auth_methods_supported: ['client_secret_post'],
    }))
  })
  const providerUrl = await listen(provider)
  const sessionDirectory = await mkdtemp(join(tmpdir(), 'core-node-consumer-smoke-'))
  const app = express()
  const node = new XuiNode(express.Router(), ['session', 'auth'])
  let protectedRouteCalls = 0
  const readinessErrors = []

  app.use(node.configure({
    session: {
      fileStore: {
        cookie: { httpOnly: true, secure: false, maxAge: 60_000 },
        name: 'core.consumer.sid',
        resave: false,
        saveUninitialized: false,
        secret: 'synthetic-public-package-session-secret',
        fileStoreOptions: { filePath: sessionDirectory },
      },
    },
    auth: {
      oidc: {
        authorizationURL: `${providerUrl}/authorize`,
        tokenURL: `${providerUrl}/token`,
        clientID: 'synthetic-client',
        clientSecret: 'synthetic-secret',
        callbackURL: `${providerUrl}/auth/callback`,
        discoveryEndpoint: `${providerUrl}/.well-known/openid-configuration`,
        issuerURL: providerUrl,
        logoutURL: `${providerUrl}/logout`,
        scope: 'openid profile',
        sessionKey: 'coreAuth',
        responseTypes: ['code'],
        tokenEndpointAuthMethod: 'client_secret_post',
        useRoutes: true,
        useCSRF: false,
      },
    },
  }))
  app.get('/session-state', (request, response) => {
    response.json({ state: Reflect.get(request.session, 'coreAuth')?.state ?? null })
  })
  app.get('/protected', node.authenticate, (_request, response) => {
    protectedRouteCalls += 1
    response.status(200).send('protected')
  })
  app.use((error, _request, response, _next) => {
    void _next
    readinessErrors.push(error)
    response.status(503).send('Authentication not ready')
  })

  const appServer = createServer(app)
  const appUrl = await listen(appServer)
  try {
    const failed = await fetch(`${appUrl}/protected`)
    assert.equal(failed.status, 503, 'OIDC discovery failure must reach the host error handler')
    assert.equal(await failed.text(), 'Authentication not ready')
    assert.equal(discoveryRequests, 2, 'The initial discovery attempt and its bounded retry must both be observed')
    assert.equal(protectedRouteCalls, 0, 'The protected route must not run while OIDC is unavailable')
    assert.equal(readinessErrors.length, 1)

    // Core backs off for one second after failed initialization before allowing a new request to retry discovery.
    await delay(1100)
    const unauthenticated = await fetch(`${appUrl}/protected`)
    assert.equal(unauthenticated.status, 401, 'A recovered provider must still leave an anonymous request unauthorized')
    assert.equal(discoveryRequests, 3, 'The next request must recover OIDC initialization from the local provider')
    assert.equal(protectedRouteCalls, 0, 'Authentication failure must not enter the protected route')
    assert.equal(readinessErrors.length, 1, 'Recovered readiness must not repeat the initialization error')

    const login = await fetch(`${appUrl}${AUTH.ROUTE.LOGIN}`, { redirect: 'manual' })
    assert.equal(login.status, 302, 'The packed auth entry must mount the configured OIDC login route')
    const authorization = new URL(login.headers.get('location'))
    assert.equal(authorization.origin, providerUrl)
    assert.equal(authorization.pathname, '/authorize')
    const state = authorization.searchParams.get('state')
    assert.ok(state, 'OIDC login must issue state')
    const setCookie = login.headers.get('set-cookie')
    assert.match(setCookie ?? '', /^core\.consumer\.sid=/, 'OIDC login must persist a signed session cookie')
    const cookie = setCookie.split(';', 1)[0]
    const storedFiles = await readdir(sessionDirectory)
    assert.ok(storedFiles.length > 0, 'The configured local session store must persist the login state')

    const persisted = await fetch(`${appUrl}/session-state`, { headers: { cookie } })
    assert.equal(persisted.status, 200)
    assert.deepEqual(await persisted.json(), { state }, 'The packed session middleware must restore OIDC state from the cookie-backed store')
    assert.equal(protectedRouteCalls, 0)
  } finally {
    await close(appServer)
    await close(provider)
    await rm(sessionDirectory, { recursive: true, force: true })
  }
}

main().catch(error => {
  process.stderr.write(`${error.stack ?? error}\n`)
  process.exitCode = 1
})
