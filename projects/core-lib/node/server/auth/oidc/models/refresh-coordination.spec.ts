import { setImmediate, setTimeout as delay } from 'node:timers/promises'
import { AUTH } from '../../auth.constants'
import { refreshHost } from './test/refresh-host'
import { OpenID } from './openid.class'
import { Issuer, TokenSet } from 'openid-client'
import { Request, Response, Router } from 'express'
import { XuiLogger } from '../../../common/util/debug.logger'

const tokens = { access_token: 'new-access', refresh_token: 'new-refresh' }

test('same-session concurrent requests share one pending refresh and each continue with the new credentials', async () => {
    let release!: (value: typeof tokens) => void
    const pending = new Promise<typeof tokens>((resolve) => { release = resolve })
    const refresh = jest.fn(() => pending)
    const host = await refreshHost(refresh)
    const requests = [host.request('/protected'), host.request('/protected')]
    try {
        await host.waitForRequests(2)
        await setImmediate()
        expect(refresh).toHaveBeenCalledTimes(1)
        expect(refresh).toHaveBeenCalledWith('synthetic-refresh')
        release(tokens)
        const responses = await Promise.all(requests)
        expect(responses.map(response => response.status)).toEqual([200, 200])
        expect(await Promise.all(responses.map(response => response.json()))).toEqual([{ accessToken: 'new-access' }, { accessToken: 'new-access' }])
        expect((await host.stored()).passport.user.tokenset).toMatchObject({ accessToken: 'new-access', refreshToken: 'new-refresh' })
        expect(host.introspect.mock.calls.length).toBeGreaterThanOrEqual(1)
    } finally {
        release(tokens)
        await Promise.allSettled(requests)
        await host.close()
    }
})

test('different sessions never share a pending refresh grant even if their token strings match', async () => {
    let release!: (value: typeof tokens) => void
    const pending = new Promise<typeof tokens>((resolve) => { release = resolve })
    let sawBoth!: () => void
    const bothGrants = new Promise<void>((resolve) => { sawBoth = resolve })
    const refresh = jest.fn(() => { if (refresh.mock.calls.length === 2) sawBoth(); return pending })
    const deadline = new AbortController()
    const host = await refreshHost(refresh)
    const other = await host.anotherSession()
    const requests = [host.request('/protected'), other.request('/protected')]
    try {
        await host.waitForRequests(2)
        await Promise.race([bothGrants, delay(2000, undefined, { signal: deadline.signal }).then(() => { throw new Error('Two independent session grants did not start') })])
        expect(refresh).toHaveBeenCalledTimes(2)
        release(tokens)
        const responses = await Promise.all(requests)
        expect(responses.map(response => response.status)).toEqual([200, 200])
    } finally {
        deadline.abort()
        release(tokens)
        await Promise.allSettled(requests)
        await host.close()
    }
})

test('a settled rejected refresh is released so a later request can recover without a cached rejection', async () => {
    const error = Object.assign(new Error('temporary provider error'), { status: 503 })
    const refresh = jest.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(tokens)
    const host = await refreshHost(refresh)
    try {
        const first = await host.request(AUTH.ROUTE.DEFAULT_AUTH_ROUTE)
        expect(first.status).toBe(503)
        const second = await host.request('/protected')
        expect(second.status).toBe(200)
        expect(await second.json()).toEqual({ accessToken: 'new-access' })
        expect(refresh).toHaveBeenCalledTimes(2)
    } finally { await host.close() }
})


test('a completed successful refresh is not retained as a result cache for the next request', async () => {
    const refresh = jest.fn()
    const host = await refreshHost(refresh)
    const previous = (await host.stored()).passport.user.tokenset
    refresh.mockResolvedValue({ access_token: previous.accessToken, refresh_token: previous.refreshToken })
    try {
        const first = await host.request('/protected')
        expect(first.status).toBe(200)
        const second = await host.request('/protected')
        expect(second.status).toBe(200)
        expect(refresh).toHaveBeenCalledTimes(2)
        expect(host.introspect).toHaveBeenCalledTimes(2)
    } finally { await host.close() }
})

test('a refresh started under an older configuration cannot attach credentials after reconfiguration', async () => {
    const logger = { log: jest.fn(), error: jest.fn(), warn: jest.fn(), info: jest.fn() } as XuiLogger
    const oidc = new OpenID(Router(), logger)
    const issuer = new Issuer({ issuer: 'https://synthetic-idam.test', token_endpoint: 'https://synthetic-idam.test/token', introspection_endpoint: 'https://synthetic-idam.test/introspect' })
    const oldClient = new issuer.Client({ client_id: 'old-client', client_secret: 'synthetic' })
    const newClient = new issuer.Client({ client_id: 'new-client', client_secret: 'synthetic' })
    jest.spyOn(oidc, 'discover').mockResolvedValue(issuer)
    jest.spyOn(oidc, 'getClientFromIssuer').mockReturnValueOnce(oldClient).mockReturnValue(newClient)
    jest.spyOn(oidc, 'getNewStrategy').mockReturnValue({} as never)
    const configuration = { authorizationURL: '', tokenURL: '', clientID: 'old-client', clientSecret: 'synthetic', callbackURL: '', discoveryEndpoint: 'https://synthetic-idam.test', issuerURL: 'https://synthetic-idam.test', responseTypes: ['code'], scope: 'openid', tokenEndpointAuthMethod: 'client_secret_basic' }
    await oidc.createNewStrategy(configuration)
    jest.spyOn(oldClient, 'introspect').mockResolvedValue({ active: false, scope: '' })
    let release!: (value: TokenSet) => void
    let entered!: () => void
    const started = new Promise<void>((resolve) => { entered = resolve })
    jest.spyOn(oldClient, 'refresh').mockImplementation(() => { entered(); return new Promise((resolve) => { release = resolve }) })
    const original = { accessToken: 'old-access', refreshToken: 'old-refresh' }
    const req = { path: '/protected', method: 'GET', session: { passport: { user: { tokenset: original } } }, isAuthenticated: () => true } as unknown as Request
    const next = jest.fn()
    const request = oidc.keepAliveHandler(req, {} as Response, next)
    await started
    await oidc.createNewStrategy({ ...configuration, clientID: 'new-client' })
    release(new TokenSet(tokens))
    await request
    expect(req.session.passport.user.tokenset).toBe(original)
    expect(next).toHaveBeenCalledTimes(1)
    expect(next.mock.calls[0][0]).toEqual(expect.objectContaining({ message: 'Authentication initialization was superseded' }))
    expect(req.isRefresh).toBeUndefined()
})

test('thirty concurrent requests share only pending introspection and the next request checks the provider again', async () => {
    let release!: (value: { active: boolean; exp: number }) => void
    const result = { active: true, exp: Math.floor(Date.now() / 1000) + 3600 }
    const pending = new Promise<typeof result>((resolve) => { release = resolve })
    const introspect = jest.fn().mockReturnValueOnce(pending).mockResolvedValue(result)
    const refresh = jest.fn()
    const oidc = new OpenID(Router(), { log: jest.fn(), error: jest.fn(), warn: jest.fn(), info: jest.fn() } as XuiLogger)
    jest.spyOn(oidc, 'getClient').mockReturnValue({ issuer: { metadata: { introspection_endpoint: 'synthetic' } }, introspect, refresh } as never)
    const store = {}
    const request = () => ({ path: '/protected', method: 'GET', sessionID: 'same-session', sessionStore: store, session: { passport: { user: { tokenset: { accessToken: 'access', refreshToken: 'refresh' } } } }, isAuthenticated: () => true }) as unknown as Request
    const next = jest.fn()
    const requests = Array.from({ length: 30 }, () => oidc.keepAliveHandler(request(), {} as Response, next))
    try {
        await setImmediate()
        expect(introspect).toHaveBeenCalledTimes(1)
    } finally { release(result); await Promise.all(requests) }
    expect(next).toHaveBeenCalledTimes(30)
    expect(next.mock.calls.every(args => args.length === 0)).toBe(true)
    await oidc.keepAliveHandler(request(), {} as Response, next)
    expect(introspect).toHaveBeenCalledTimes(2)
    expect(refresh).not.toHaveBeenCalled()
})

test.each(['store', 'session', 'access', 'refresh', 'client', 'subject'])('pending introspection remains isolated by %s identity', async (different) => {
    const result = { active: true, exp: Math.floor(Date.now() / 1000) + 3600 }
    let release!: (value: typeof result) => void
    const pending = new Promise<typeof result>((resolve) => { release = resolve })
    const introspect = jest.fn().mockReturnValue(pending)
    const firstClient = { issuer: { metadata: { introspection_endpoint: 'synthetic' } }, introspect }
    const secondClient = { ...firstClient }
    const oidc = new OpenID(Router(), { log: jest.fn(), error: jest.fn(), warn: jest.fn(), info: jest.fn() } as XuiLogger)
    jest.spyOn(oidc, 'getClient').mockReturnValue(firstClient as never)
    const store = {}
    const request = (second: boolean) => ({ path: '/protected', method: 'GET', sessionID: second && different === 'session' ? 'other' : 'same', sessionStore: second && different === 'store' ? {} : store, session: { passport: { user: { tokenset: { accessToken: second && different === 'access' ? 'other-access' : 'access', refreshToken: second && different === 'refresh' ? 'other-refresh' : 'refresh' }, userinfo: { sub: second && different === 'subject' ? 'other-subject' : 'subject' } } } }, isAuthenticated: () => true }) as unknown as Request
    const next = jest.fn()
    const first = oidc.keepAliveHandler(request(false), {} as Response, next)
    if (different === 'client') jest.spyOn(oidc, 'getClient').mockReturnValue(secondClient as never)
    const second = oidc.keepAliveHandler(request(true), {} as Response, next)
    try { await setImmediate(); expect(introspect).toHaveBeenCalledTimes(2) }
    finally { release(result); await Promise.all([first, second]) }
    expect(next).toHaveBeenCalledTimes(2)
    expect(next.mock.calls.every(args => args.length === 0)).toBe(true)
})

test('rejected pending introspection reaches every waiter and does not poison the next provider check', async () => {
    const failure = Object.assign(new Error('synthetic network outage'), { status: 503 })
    let reject!: (error: Error) => void
    const pending = new Promise<never>((_resolve, fail) => { reject = fail })
    const introspect = jest.fn().mockReturnValueOnce(pending).mockResolvedValue({ active: true, exp: Math.floor(Date.now() / 1000) + 3600 })
    const oidc = new OpenID(Router(), { log: jest.fn(), error: jest.fn(), warn: jest.fn(), info: jest.fn() } as XuiLogger)
    jest.spyOn(oidc, 'getClient').mockReturnValue({ issuer: { metadata: { introspection_endpoint: 'synthetic' } }, introspect } as never)
    const req = { path: '/protected', method: 'GET', sessionID: 'same', sessionStore: {}, session: { passport: { user: { tokenset: { accessToken: 'access', refreshToken: 'refresh' } } } }, isAuthenticated: () => true } as unknown as Request
    const next = jest.fn()
    const requests = [oidc.keepAliveHandler(req, {} as Response, next), oidc.keepAliveHandler(req, {} as Response, next)]
    try { await setImmediate(); expect(introspect).toHaveBeenCalledTimes(1) }
    finally { reject(failure); await Promise.all(requests) }
    expect(next.mock.calls).toEqual([[failure], [failure]])
    await oidc.keepAliveHandler(req, {} as Response, next)
    expect(introspect).toHaveBeenCalledTimes(2)
    expect(next.mock.calls[2]).toEqual([])
})

test.each(['sub', 'uid', 'id'])('a late introspection on an old session copy reuses saved tokens with matching %s identity', async (ownerField) => {
    let releaseRefresh!: (value: typeof tokens) => void
    let refreshStarted!: () => void
    const refreshEntered = new Promise<void>((resolve) => { refreshStarted = resolve })
    const refresh = jest.fn().mockImplementationOnce(() => { refreshStarted(); return new Promise((resolve) => { releaseRefresh = resolve }) })
        .mockRejectedValue(new Error('old refresh token must not be reused'))
    const host = await refreshHost(refresh, { [ownerField]: 'synthetic-subject', roles: ['caseworker'] })
    let releaseIntrospection!: (value: { active: boolean }) => void
    let introspectionStarted!: () => void
    const introspectionEntered = new Promise<void>((resolve) => { introspectionStarted = resolve })
    host.introspect.mockResolvedValueOnce({ active: false }).mockImplementationOnce(() => {
        introspectionStarted()
        return new Promise((resolve) => { releaseIntrospection = resolve })
    })
    host.introspect.mockResolvedValue({ active: true, exp: Math.floor(Date.now() / 1000) + 3600, sub: 'synthetic-subject' })
    const first = host.request('/protected')
    let second: Promise<globalThis.Response> | undefined
    try {
        await refreshEntered
        second = host.request('/protected')
        await introspectionEntered
        releaseRefresh(tokens)
        const firstResponse = await first
        expect(firstResponse.status).toBe(200)
        expect(await firstResponse.json()).toEqual({ accessToken: 'new-access' })
        expect((await host.stored()).passport.user.tokenset.accessToken).toBe('new-access')
        releaseIntrospection({ active: false })
        const secondResponse = await second
        expect(secondResponse.status).toBe(200)
        expect(await secondResponse.json()).toEqual({ accessToken: 'new-access' })
        expect(refresh).toHaveBeenCalledTimes(1)
    } finally {
        releaseRefresh?.(tokens)
        releaseIntrospection?.({ active: false })
        await Promise.allSettled([first, second])
        await host.close()
    }
})


test.each(['logout', 'different-owner', 'missing-owner', 'store-failure', 'newer-inactive', 'newer-subject-mismatch', 'validation-outage', 'changed-unknown-owner', 'newer-invalid-expiry'])('refresh does not use stale request credentials after %s', async (scenario) => {
    const refresh = jest.fn().mockResolvedValue(tokens)
    const host = await refreshHost(refresh, scenario === 'changed-unknown-owner' ? { roles: ['caseworker'] } : undefined)
    let release!: (value: { active: boolean }) => void
    let entered!: () => void
    const started = new Promise<void>((resolve) => { entered = resolve })
    host.introspect.mockImplementationOnce(() => { entered(); return new Promise((resolve) => { release = resolve }) })
    const request = host.request('/protected')
    try {
        await started
        if (scenario === 'logout') await host.replaceStored(null)
        else if (scenario === 'store-failure') host.get.mockImplementationOnce((_sid, callback) => callback(Object.assign(new Error('synthetic store outage'), { status: 503 })))
        else {
            const stored = await host.stored()
            if (scenario === 'different-owner') stored.passport.user.userinfo.sub = 'another-subject'
            else if (scenario === 'missing-owner') delete stored.passport.user.userinfo.sub
            else {
                stored.passport.user.tokenset = { accessToken: 'stored-new-access', refreshToken: 'stored-new-refresh' }
                if (scenario === 'validation-outage') host.introspect.mockRejectedValue(Object.assign(new Error('synthetic introspection outage'), { status: 503 }))
                else host.introspect.mockResolvedValue({ active: scenario !== 'newer-inactive', exp: scenario === 'newer-invalid-expiry' ? 'not-a-timestamp' : Math.floor(Date.now() / 1000) + 3600, sub: scenario === 'newer-subject-mismatch' ? 'another-subject' : 'synthetic-subject' })
            }
            await host.replaceStored(stored)
        }
        const writes = host.set.mock.calls.length
        const deletions = host.destroy.mock.calls.length
        release({ active: false })
        const response = await request
        expect(response.status).toBe(['store-failure', 'validation-outage'].includes(scenario) ? 503 : 401)
        expect(refresh).not.toHaveBeenCalled()
        expect(host.set).toHaveBeenCalledTimes(writes)
        expect(host.destroy).toHaveBeenCalledTimes(deletions)
    } finally { release?.({ active: false }); await Promise.allSettled([request]); await host.close() }
})


test('roles-only legacy profiles can still refresh their unchanged stored token generation', async () => {
    const refresh = jest.fn().mockResolvedValue(tokens)
    const host = await refreshHost(refresh, { roles: ['caseworker'] })
    try {
        const response = await host.request('/protected')
        expect(response.status).toBe(200)
        expect(await response.json()).toEqual({ accessToken: 'new-access' })
        expect(refresh).toHaveBeenCalledTimes(1)
        expect(refresh).toHaveBeenCalledWith('synthetic-refresh')
        expect((await host.stored()).passport.user.userinfo).toEqual({ roles: ['caseworker'] })
    } finally { await host.close() }
})

test.each([
    ['active flag', { active: 'true', exp: Math.floor(Date.now() / 1000) + 3600 }],
    ['expiry', { active: true, exp: 'not-a-timestamp' }],
])('malformed ordinary introspection %s cannot forward the old credentials as authenticated', async (_label, payload) => {
    const refresh = jest.fn().mockRejectedValue(Object.assign(new Error('synthetic refresh unavailable'), { status: 503 }))
    const host = await refreshHost(refresh)
    host.introspect.mockResolvedValue(payload)
    try {
        const writes = host.set.mock.calls.length
        const response = await host.request('/protected')
        expect(response.status).toBe(503)
        expect(refresh).toHaveBeenCalledWith('synthetic-refresh')
        expect(host.set).toHaveBeenCalledTimes(writes)
    } finally { await host.close() }
})

test.each(['profile', 'roles'])('removed stored %s cannot be revived from a roles-only request snapshot', async (removed) => {
    const refresh = jest.fn().mockResolvedValue(tokens)
    const host = await refreshHost(refresh, { roles: ['caseworker'] })
    let release!: (value: { active: boolean }) => void
    let entered!: () => void
    const started = new Promise<void>((resolve) => { entered = resolve })
    host.introspect.mockImplementationOnce(() => { entered(); return new Promise((resolve) => { release = resolve }) })
    const request = host.request('/protected')
    try {
        await started
        const stored = await host.stored()
        if (removed === 'profile') delete stored.passport.user.userinfo
        else delete stored.passport.user.userinfo.roles
        const originalTokens = { ...stored.passport.user.tokenset }
        await host.replaceStored(stored)
        const writes = host.set.mock.calls.length
        const deletions = host.destroy.mock.calls.length
        release({ active: false })
        const response = await request
        expect(response.status).toBe(401)
        expect(await response.json()).toEqual({ status: 401, message: 'Unauthorized' })
        expect(refresh).not.toHaveBeenCalled()
        expect(host.set).toHaveBeenCalledTimes(writes)
        expect(host.destroy).toHaveBeenCalledTimes(deletions)
        const after = await host.stored()
        expect(after.passport.user.tokenset).toEqual(originalTokens)
        expect(after.passport.user.userinfo?.roles).toBeUndefined()
    } finally { release?.({ active: false }); await Promise.allSettled([request]); await host.close() }
})
