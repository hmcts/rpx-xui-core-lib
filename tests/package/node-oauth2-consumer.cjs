const assert = require('node:assert/strict')
const { createServer } = require('node:http')
const { mkdtemp, rm } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const express = require('express')
const { XuiNode } = require('@hmcts/rpx-xui-core-lib/node/server')
const { AUTH } = require('@hmcts/rpx-xui-core-lib/node/server/auth')
const { listenLoopback: listen, closeLoopback: close } = require('./loopback-servers.cjs')

function sessionCookie(response) {
  return response.headers.getSetCookie().find(value => value.startsWith('core.oauth2.sid='))?.split(';', 1)[0]
}

async function main() {
  const sessionDirectory = await mkdtemp(join(tmpdir(), 'core-oauth2-callback-'))
  const calls = { authorize: 0, token: 0, profile: 0 }
  let providerUrl
  let appUrl
  const provider = createServer(async (request, response) => {
    const url = new URL(request.url, providerUrl)
    const pathname = url.pathname
    if (pathname === '/authorize' && request.method === 'GET') {
      assert.equal(url.searchParams.get('client_id'), 'synthetic-client')
      assert.equal(url.searchParams.get('response_type'), 'code')
      assert.equal(url.searchParams.get('redirect_uri'), `${appUrl}${AUTH.ROUTE.OAUTH_CALLBACK}`)
      assert.ok(url.searchParams.get('state'))
      calls.authorize += 1
      response.writeHead(302, { location: `${appUrl}${AUTH.ROUTE.OAUTH_CALLBACK}?code=synthetic-code&state=${encodeURIComponent(url.searchParams.get('state'))}` }).end()
      return
    }
    if (pathname === '/token' && request.method === 'POST') {
      let body = ''
      for await (const chunk of request) body += chunk
      const form = new URLSearchParams(body)
      assert.equal(form.get('grant_type'), 'authorization_code')
      assert.equal(form.get('code'), 'synthetic-code')
      calls.token += 1
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
        access_token: 'synthetic-access', refresh_token: 'synthetic-refresh', token_type: 'Bearer', expires_in: 60,
      }))
      return
    }
    if (pathname === '/details' && request.method === 'GET') {
      assert.equal(request.headers.authorization, 'Bearer synthetic-access')
      calls.profile += 1
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ sub: 'synthetic-user', roles: ['caseworker'] }))
      return
    }
    response.writeHead(404).end()
  })
  let appServer
  try {
    providerUrl = await listen(provider)
    const app = express()
    const node = new XuiNode(express.Router(), ['session', 'auth'])
    const failures = []
    node.on(AUTH.EVENT.AUTHENTICATE_FAILURE, (_request, response) => failures.push(response.locals.message))
    appServer = createServer(app)
    appUrl = await listen(appServer)
    app.use(node.configure({
      session: { fileStore: {
        cookie: { httpOnly: true, secure: false, maxAge: 60_000 }, name: 'core.oauth2.sid',
        resave: false, saveUninitialized: false, secret: 'synthetic-oauth2-session-secret',
        fileStoreOptions: { filePath: sessionDirectory },
      } },
      auth: { oauth2: {
        authorizationURL: `${providerUrl}/authorize`, tokenURL: `${providerUrl}/token`,
        clientID: 'synthetic-client', clientSecret: 'synthetic-secret',
        callbackURL: AUTH.ROUTE.OAUTH_CALLBACK, logoutURL: providerUrl,
        discoveryEndpoint: `${providerUrl}/oauth2-discovery-not-used-by-oauth2`, issuerURL: providerUrl,
        responseTypes: ['code'], tokenEndpointAuthMethod: 'client_secret_post',
        scope: 'profile', sessionKey: 'coreAuth', useRoutes: true, useCSRF: true,
      } },
    }))
    app.get('/seed-session', (request, response) => {
      Reflect.set(request.session, 'sibling', 'keep-me')
      response.status(204).end()
    })
    app.get('/session-state', (request, response) => response.json({
      sibling: Reflect.get(request.session, 'sibling') ?? null,
      state: Reflect.get(request.session, 'coreAuth')?.state ?? null,
    }))
    app.get('/protected', node.authenticate, (request, response) => response.json({
      sub: request.session.passport.user.userinfo.sub,
      accessToken: request.session.passport.user.tokenset.accessToken,
    }))
    app.use((error, _request, response, _next) => {
      if (response.headersSent) return _next(error)
      response.status(503).json({ error: error.name })
    })

    const seed = await fetch(`${appUrl}/seed-session`)
    assert.equal(seed.status, 204)
    const seedCookie = sessionCookie(seed)
    assert.ok(seedCookie, 'The initial session must be persisted without a keyed authorization state')
    const noState = await fetch(`${appUrl}/session-state`, { headers: { cookie: seedCookie } })
    assert.deepEqual(await noState.json(), { sibling: 'keep-me', state: null })

    const login = await fetch(`${appUrl}${AUTH.ROUTE.LOGIN}`, { headers: { cookie: seedCookie }, redirect: 'manual' })
    assert.equal(login.status, 302)
    const authorization = new URL(login.headers.get('location'))
    assert.equal(authorization.origin, providerUrl)
    assert.equal(authorization.pathname, '/authorize')
    assert.equal(authorization.searchParams.get('redirect_uri'), `${appUrl}${AUTH.ROUTE.OAUTH_CALLBACK}`)
    const state = authorization.searchParams.get('state')
    assert.ok(state, 'The packed OAuth2 route must send a generated state')
    const cookie = sessionCookie(login) ?? seedCookie
    const persisted = await fetch(`${appUrl}/session-state`, { headers: { cookie } })
    assert.deepEqual(await persisted.json(), { sibling: 'keep-me', state }, 'Starting login must preserve unrelated session data and save the state')

    const rejected = await fetch(`${appUrl}${AUTH.ROUTE.OAUTH_CALLBACK}?code=synthetic-code&state=mismatched`, {
      headers: { cookie }, redirect: 'manual',
    })
    assert.equal(rejected.status, 302)
    assert.equal(rejected.headers.get('location'), AUTH.ROUTE.EXPIRED_LOGIN_LINK, `Mismatched state was not rejected: ${failures.join('; ')}`)
    assert.equal(calls.token, 0, 'A rejected callback must not exchange the authorization code')
    assert.equal(calls.profile, 0, 'A rejected callback must not fetch a user profile')
    const afterRejection = await fetch(`${appUrl}/session-state`, { headers: { cookie } })
    assert.deepEqual(await afterRejection.json(), { sibling: 'keep-me', state }, 'The query state must not replace the saved session state')

    const freshLogin = await fetch(`${appUrl}${AUTH.ROUTE.LOGIN}`, { headers: { cookie: seedCookie }, redirect: 'manual' })
    assert.equal(freshLogin.status, 302)
    const freshState = new URL(freshLogin.headers.get('location')).searchParams.get('state')
    assert.ok(freshState)
    assert.notEqual(freshState, state)
    const freshCookie = sessionCookie(freshLogin) ?? seedCookie
    const providerAuthorization = await fetch(freshLogin.headers.get('location'), { redirect: 'manual' })
    assert.equal(providerAuthorization.status, 302)
    assert.equal(calls.authorize, 1)
    const callbackUrl = providerAuthorization.headers.get('location')
    assert.equal(callbackUrl, `${appUrl}${AUTH.ROUTE.OAUTH_CALLBACK}?code=synthetic-code&state=${encodeURIComponent(freshState)}`)
    const callback = await fetch(callbackUrl, {
      headers: { cookie: freshCookie }, redirect: 'manual',
    })
    assert.equal(callback.status, 302)
    assert.equal(callback.headers.get('location'), AUTH.ROUTE.DEFAULT_REDIRECT, `The valid OAuth2 callback failed: ${failures.join('; ')}`)
    assert.equal(calls.token, 1, 'A valid callback must exchange exactly one code')
    assert.equal(calls.profile, 1, 'A valid callback must fetch exactly one user profile')
    const authenticatedCookie = sessionCookie(callback) ?? freshCookie
    const protectedResponse = await fetch(`${appUrl}/protected`, { headers: { cookie: authenticatedCookie } })
    assert.equal(protectedResponse.status, 200)
    assert.deepEqual(await protectedResponse.json(), { sub: 'synthetic-user', accessToken: 'synthetic-access' })
  } finally {
    if (appServer) await close(appServer)
    await close(provider)
    await rm(sessionDirectory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}

main().catch(error => { process.stderr.write(`${error.stack ?? error}\n`); process.exitCode = 1 })
