const assert = require('node:assert/strict')
const { generateKeyPairSync, sign } = require('node:crypto')
const { createServer } = require('node:http')
const { mkdtemp, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const express = require('express')
const { XuiNode } = require('@hmcts/rpx-xui-core-lib/node/server')
const { AUTH } = require('@hmcts/rpx-xui-core-lib/node/server/auth')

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

function jwt(privateKey, claims) {
  const encoded = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const body = `${encoded({ alg: 'RS256', typ: 'JWT', kid: 'synthetic-key' })}.${encoded(claims)}`
  return `${body}.${sign('RSA-SHA256', Buffer.from(body), privateKey).toString('base64url')}`
}

function sessionCookie(response) {
  return response.headers.getSetCookie().find(value => value.startsWith('core.oidc.sid='))?.split(';', 1)[0]
}

async function main() {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const jwk = publicKey.export({ format: 'jwk' })
  const sessionDirectory = await mkdtemp(join(tmpdir(), 'core-oidc-callback-'))
  const calls = { code: 0, refresh: 0, userinfo: 0, introspect: [] }
  let nonce
  let initialActive = true
  let providerUrl
  const provider = createServer(async (request, response) => {
    const path = new URL(request.url, providerUrl).pathname
    const json = (status, value) => response.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value))
    if (path === '/.well-known/openid-configuration') {
      return json(200, {
        issuer: providerUrl,
        authorization_endpoint: `${providerUrl}/authorize`,
        token_endpoint: `${providerUrl}/token`,
        userinfo_endpoint: `${providerUrl}/userinfo`,
        introspection_endpoint: `${providerUrl}/introspect`,
        jwks_uri: `${providerUrl}/jwks`,
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        id_token_signing_alg_values_supported: ['RS256'],
        token_endpoint_auth_methods_supported: ['client_secret_post'],
      })
    }
    if (path === '/jwks') return json(200, { keys: [{ ...jwk, kid: 'synthetic-key', use: 'sig', alg: 'RS256' }] })
    if (path === '/userinfo') { calls.userinfo += 1; return json(200, { sub: 'synthetic-user', roles: ['caseworker'] }) }
    if (request.method !== 'POST') return json(404, { error: 'not_found' })
    let body = ''
    for await (const chunk of request) body += chunk
    const form = new URLSearchParams(body)
    if (path === '/introspect') {
      const token = form.get('token')
      calls.introspect.push(token)
      return json(200, { active: token === 'access-2' || token === 'access-1' && initialActive, sub: 'synthetic-user', exp: Math.floor(Date.now() / 1000) + 60 })
    }
    if (path !== '/token') return json(404, { error: 'not_found' })
    if (form.get('grant_type') === 'authorization_code') {
      if (form.get('code') !== 'synthetic-code') return json(400, { error: 'invalid_grant' })
      calls.code += 1
      const now = Math.floor(Date.now() / 1000)
      return json(200, { token_type: 'Bearer', access_token: 'access-1', refresh_token: 'refresh-1', expires_in: 60,
        id_token: jwt(privateKey, { iss: providerUrl, aud: 'synthetic-client', sub: 'synthetic-user', iat: now, exp: now + 60, nonce }) })
    }
    if (form.get('grant_type') === 'refresh_token') {
      if (form.get('refresh_token') !== 'refresh-1') return json(400, { error: 'invalid_grant' })
      calls.refresh += 1
      return json(200, { token_type: 'Bearer', access_token: 'access-2', refresh_token: 'refresh-2', expires_in: 60 })
    }
    return json(400, { error: 'unsupported_grant_type' })
  })
  let appServer
  try {
    providerUrl = await listen(provider)
    const app = express()
    const node = new XuiNode(express.Router(), ['session', 'auth'])
    const authFailures = []
    node.on(AUTH.EVENT.AUTHENTICATE_FAILURE, (_request, response) => authFailures.push(response.locals.message))
    appServer = createServer(app)
    const appUrl = await listen(appServer)
    app.use(node.configure({
      session: { fileStore: { cookie: { httpOnly: true, secure: false, maxAge: 60_000 }, name: 'core.oidc.sid',
        resave: false, saveUninitialized: false, secret: 'synthetic-oidc-session-secret', fileStoreOptions: { filePath: sessionDirectory } } },
      auth: { oidc: { authorizationURL: `${providerUrl}/authorize`, tokenURL: `${providerUrl}/token`,
        clientID: 'synthetic-client', clientSecret: 'synthetic-secret', callbackURL: AUTH.ROUTE.OAUTH_CALLBACK,
        discoveryEndpoint: `${providerUrl}/.well-known/openid-configuration`, issuerURL: providerUrl,
        logoutURL: `${providerUrl}/logout`, scope: 'openid profile', sessionKey: 'coreAuth',
        responseTypes: ['code'], tokenEndpointAuthMethod: 'client_secret_post', useRoutes: true, useCSRF: true } },
    }))
    app.get('/protected', node.authenticate, (request, response) => response.json({
      sub: request.session.passport.user.userinfo.sub,
      accessToken: request.session.passport.user.tokenset.accessToken,
      refreshToken: request.session.passport.user.tokenset.refreshToken,
    }))
    app.use((error, _request, response, _next) => {
      void _next
      if (response.headersSent) return
      response.status(503).json({ error: error.name })
    })

    const login = await fetch(`${appUrl}${AUTH.ROUTE.LOGIN}`, { redirect: 'manual' })
    assert.equal(login.status, 302, 'The packed public auth route must start authorization')
    const authorization = new URL(login.headers.get('location'))
    assert.equal(authorization.origin, providerUrl)
    assert.equal(authorization.searchParams.get('redirect_uri'), `${appUrl}${AUTH.ROUTE.OAUTH_CALLBACK}`)
    nonce = authorization.searchParams.get('nonce')
    assert.ok(nonce, 'The packed auth route must issue a nonce')
    const state = authorization.searchParams.get('state')
    assert.ok(state, 'The packed auth route must issue a state')
    const cookie = sessionCookie(login)
    assert.ok(cookie, 'The packed session must persist authorization state')

    const rejected = await fetch(`${appUrl}${AUTH.ROUTE.OAUTH_CALLBACK}?code=synthetic-code&state=mismatched`, { headers: { cookie }, redirect: 'manual' })
    assert.equal(rejected.status, 302, 'A callback with the wrong state must be rejected')
    assert.equal(rejected.headers.get('location'), AUTH.ROUTE.EXPIRED_LOGIN_LINK)
    assert.equal(calls.code, 0, 'A rejected callback must not exchange the code')

    const freshLogin = await fetch(`${appUrl}${AUTH.ROUTE.LOGIN}`, { redirect: 'manual' })
    assert.equal(freshLogin.status, 302, 'A rejected callback must allow a new login attempt')
    const freshAuthorization = new URL(freshLogin.headers.get('location'))
    const freshState = freshAuthorization.searchParams.get('state')
    nonce = freshAuthorization.searchParams.get('nonce')
    assert.ok(freshState && nonce, 'The new login attempt must issue fresh authorization details')
    assert.notEqual(freshState, state, 'The new login attempt must not reuse the rejected state')
    const freshCookie = sessionCookie(freshLogin)
    assert.ok(freshCookie)

    const callback = await fetch(`${appUrl}${AUTH.ROUTE.OAUTH_CALLBACK}?code=synthetic-code&state=${encodeURIComponent(freshState)}`, { headers: { cookie: freshCookie }, redirect: 'manual' })
    assert.equal(callback.status, 302, 'A provider-verified callback must complete the packed login journey')
    assert.equal(callback.headers.get('location'), AUTH.ROUTE.DEFAULT_REDIRECT, `The provider-verified callback failed: ${authFailures.join('; ')}`)
    const authenticatedCookie = sessionCookie(callback) ?? freshCookie
    assert.equal(calls.code, 1, 'The callback must exchange one authorization code')
    assert.equal(calls.userinfo, 1, 'The callback must fetch the provider user profile')

    const protectedFirst = await fetch(`${appUrl}/protected`, { headers: { cookie: authenticatedCookie } })
    assert.equal(protectedFirst.status, 200, 'The callback must establish an authenticated session')
    assert.deepEqual(await protectedFirst.json(), { sub: 'synthetic-user', accessToken: 'access-1', refreshToken: 'refresh-1' })
    initialActive = false
    const protectedAfterExpiry = await fetch(`${appUrl}/protected`, { headers: { cookie: authenticatedCookie } })
    assert.equal(protectedAfterExpiry.status, 200, 'A stale access token must refresh before the protected route runs')
    assert.deepEqual(await protectedAfterExpiry.json(), { sub: 'synthetic-user', accessToken: 'access-2', refreshToken: 'refresh-2' })
    const protectedRestored = await fetch(`${appUrl}/protected`, { headers: { cookie: authenticatedCookie } })
    assert.equal(protectedRestored.status, 200, 'The refreshed session must survive a new request')
    assert.deepEqual(await protectedRestored.json(), { sub: 'synthetic-user', accessToken: 'access-2', refreshToken: 'refresh-2' })
    assert.equal(calls.refresh, 1, 'A single stale session request must submit one refresh grant')
    assert.ok(calls.introspect.includes('access-1'), 'The provider must validate the original access token')
    assert.ok(calls.introspect.includes('access-2'), 'The provider must validate the persisted rotated token')
  } finally {
    if (appServer) await close(appServer)
    await close(provider)
    await rm(sessionDirectory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}

main().catch(error => { process.stderr.write(`${error.stack ?? error}\n`); process.exitCode = 1 })
