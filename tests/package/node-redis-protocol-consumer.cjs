const assert = require('node:assert/strict')
const { createServer } = require('node:http')
const express = require('express')
const { redisStore, SESSION } = require('@hmcts/rpx-xui-core-lib/node/server/session')
const { startRedisProtocolFixture } = require('./redis-protocol-fixture.cjs')

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })
  return `http://127.0.0.1:${server.address().port}`
}

async function close(server) {
  if (!server?.listening) return
  server.closeAllConnections()
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
}

async function main() {
  const fixture = await startRedisProtocolFixture()
  let client
  let server
  try {
    const ready = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Packed Redis client did not become ready')), 5000)
      redisStore.once(SESSION.EVENT.REDIS_CLIENT_READY, value => {
        clearTimeout(timeout)
        resolve(value)
      })
    })
    const app = express()
    const options = {
      cookie: { httpOnly: true, secure: false, maxAge: 60_000 },
      name: 'core.redis.fixture.sid',
      resave: false,
      saveUninitialized: false,
      secret: 'synthetic-redis-protocol-session-secret',
      redisStoreOptions: {
        redisCloudUrl: `redis://127.0.0.1:${fixture.port}`,
        redisKeyPrefix: 'core-redis-fixture:',
        redisTtl: 60,
      },
    }
    app.use(redisStore.configure(options))
    let routeCalls = 0
    app.get('/counter', (request, response) => {
      routeCalls += 1
      const counter = (Reflect.get(request.session, 'counter') ?? 0) + 1
      Reflect.set(request.session, 'counter', counter)
      response.json({ counter })
    })
    server = createServer(app)
    const baseUrl = await listen(server)
    client = await ready
    assert.equal(client.isReady, true, 'the public ready event must contain a connected Redis client')

    const first = await fetch(`${baseUrl}/counter`, { signal: AbortSignal.timeout(4000) })
    assert.equal(first.status, 200)
    assert.deepEqual(await first.json(), { counter: 1 })
    const cookie = first.headers.getSetCookie()[0]?.split(';')[0]
    assert.match(cookie ?? '', /^core\.redis\.fixture\.sid=/)

    const again = await fetch(`${baseUrl}/counter`, {
      headers: { Cookie: cookie },
      signal: AbortSignal.timeout(4000),
    })
    assert.equal(again.status, 200)
    assert.deepEqual(await again.json(), { counter: 2 })

    const second = await fetch(`${baseUrl}/counter`, { signal: AbortSignal.timeout(4000) })
    assert.equal(second.status, 200)
    assert.deepEqual(await second.json(), { counter: 1 })
    const secondCookie = second.headers.getSetCookie()[0]?.split(';')[0]
    assert.ok(secondCookie && secondCookie !== cookie, 'the second client must have its own session')
    assert.equal(routeCalls, 3)
    assert.equal(fixture.entries.size, 2, 'the protocol fixture must hold two separate sessions')
    const writes = fixture.commands.filter(([command]) => command === 'SET')
    assert.equal(writes.length, 3, 'each changed session must be persisted')
    assert.ok(writes.every(([, key, , expiry, ttl]) => key.startsWith('core-redis-fixture:')
      && expiry === 'EX' && Number(ttl) > 0 && Number(ttl) <= 60),
    'session writes must use the configured prefix and a bounded expiry')
    assert.equal(writes[0][1], writes[1][1], 'the returned cookie must update the same Redis key')
    assert.notEqual(writes[0][1], writes[2][1], 'the second client must use a distinct Redis key')
    assert.deepEqual(writes.map(([, , value]) => JSON.parse(value).counter), [1, 2, 1])
    assert.ok(fixture.commands.some(([command, key]) => command === 'GET' && key === writes[0][1]),
      'the returned cookie must read the first client session from Redis')
  } finally {
    client?.destroy()
    await close(server)
    await fixture.close()
  }
}

main().catch(error => {
  process.stderr.write(`${error.stack ?? error}\n`)
  process.exitCode = 1
})
