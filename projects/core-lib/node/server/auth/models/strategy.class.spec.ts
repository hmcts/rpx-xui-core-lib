import express, { Router } from 'express'
import { Request, Response } from 'express'
import session from 'express-session'
import passport, { Passport } from 'passport'
import { createServer } from 'node:http'
import { XuiLogger } from '../../common/util/debug.logger'
import { http } from '../../common/http'
import { Strategy } from './strategy.class'
import { AUTH } from '../../../constants/auth'

class TestStrategy extends Strategy {
    constructor(logger: XuiLogger) {
        super('test', Router({ mergeParams: true }), logger)
    }
}

const getMockLogger = (): XuiLogger => {
    return {
        log: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
    }
}

test('initialiseStrategy does not log option values', async () => {
    const logger = getMockLogger()
    const strategy = new TestStrategy(logger)
    const options = {
        clientID: 'client-id',
        clientSecret: 'very-secret',
        discoveryEndpoint: 'https://idam.test/.well-known?access_token=synthetic-query-token',
        routeCredential: {
            userName: 'user@xui',
            password: 'super-secret-password',
        },
    }

    await strategy.initialiseStrategy(options)

    expect(logger.log).toHaveBeenCalledTimes(1)
    const diagnostic = JSON.stringify((logger.log as jest.Mock).mock.calls)
    for (const sensitiveValue of ['very-secret', 'super-secret-password', 'synthetic-query-token', 'user@xui']) {
        expect(diagnostic).not.toContain(sensitiveValue)
    }
})

test('loginHandler stops OAuth authentication when session state persistence fails', async () => {
    const logger = getMockLogger()
    const strategy = new TestStrategy(logger)
    Object.assign(strategy, { options: { sessionKey: 'auth' } })
    const saveError = new Error('session storage failed with private backend details')
    const session = {
        auth: {},
        save: jest.fn((callback: (error?: Error) => void) => callback(saveError)),
    }
    const request = { session, query: {} } as unknown as Request
    const authenticate = jest.spyOn(passport, 'authenticate').mockReturnValue(jest.fn())
    const next = jest.fn()

    try {
        await strategy.loginHandler(request, {} as Response, next)

        expect(authenticate).not.toHaveBeenCalled()
        expect(next).toHaveBeenCalledTimes(1)
        expect(next).toHaveBeenCalledWith(expect.objectContaining({
            message: 'Authentication service error',
        }))
        expect(next.mock.calls[0][0]).not.toBe(saveError)
        expect(JSON.stringify(next.mock.calls)).not.toContain(saveError.message)
        expect(JSON.stringify((logger.error as jest.Mock).mock.calls)).not.toContain(saveError.message)
    } finally {
        authenticate.mockRestore()
    }
})

test('callback logs do not include OAuth callback query parameters', async () => {
    const logger = getMockLogger()
    const strategy = new TestStrategy(logger)
    const response = { locals: {}, redirect: jest.fn() } as unknown as Response

    await strategy.callbackHandler({
        url: '/oauth/callback?code=synthetic-code&state=synthetic-state',
        path: '/oauth/callback',
        query: {},
    } as unknown as Request, response, jest.fn())

    const diagnostic = JSON.stringify((logger.log as jest.Mock).mock.calls)
    expect(diagnostic).not.toContain('synthetic-code')
    expect(diagnostic).not.toContain('synthetic-state')
})

test('valid callbacks do not log authorization state values', async () => {
    const logger = getMockLogger()
    const strategy = new TestStrategy(logger)
    ;(strategy as unknown as { options: { sessionKey: string } }).options = { sessionKey: 'auth' }
    const authError = Object.assign(new Error('Request failed'), {
        config: { headers: { Authorization: 'Basic synthetic-basic' }, data: 'client_secret=synthetic-client-secret' },
    })
    const authenticate = jest.spyOn(passport, 'authenticate').mockImplementation((_name, _options, callback) => {
        callback?.(authError, false, { message: 'No user details returned' })
        return jest.fn()
    })
    const response = { locals: {}, redirect: jest.fn() } as unknown as Response

    await strategy.callbackHandler({
        url: '/oauth/callback?code=synthetic-code&state=synthetic-state',
        path: '/oauth/callback',
        query: { state: 'synthetic-state' },
        session: { auth: { state: 'synthetic-state' } },
    } as unknown as Request, response, jest.fn())

    const diagnostic = JSON.stringify([...(logger.log as jest.Mock).mock.calls, ...(logger.error as jest.Mock).mock.calls])
    expect(authenticate).toHaveBeenCalled()
    expect(diagnostic).not.toContain('synthetic-state')
    expect(diagnostic).not.toContain('synthetic-basic')
    expect(diagnostic).not.toContain('synthetic-client-secret')
    authenticate.mockRestore()
})

test.each([
    ['provider error', new Error('provider returned synthetic-secret at https://idam.test/private'), 'Authentication service error'],
    ['timeout without transport details', Object.assign(new Error('synthetic timeout'), { name: 'TimeoutError' }), 'Authentication service timed out'],
    [
        'timeout',
        Object.assign(new Error('request timed out at https://idam.test/private'), {
            name: 'TimeoutError',
            gotOptions: { gotTimeout: { request: 15000 } },
        }),
        'Timeout awaiting authentication service for 15000ms',
    ],
])('authentication failure event uses a safe %s message', async (_label, authError, expectedMessage) => {
    const logger = getMockLogger()
    const strategy = new TestStrategy(logger)
    const response = { locals: {}, redirect: jest.fn() } as unknown as Response
    let emittedMessage: string | undefined
    const authenticate = jest.spyOn(passport, 'authenticate').mockImplementation((_name, _options, callback) => {
        callback?.(authError, false, { message: 'provider failure' })
        return jest.fn()
    })
    strategy.on(AUTH.EVENT.AUTHENTICATE_FAILURE, (_req, res) => {
        emittedMessage = res.locals.message
    })

    await strategy.callbackHandler({
        url: '/oauth/callback?state=synthetic-state',
        path: '/oauth/callback',
        query: { state: 'synthetic-state' },
        session: {},
    } as unknown as Request, response, jest.fn())

    expect(emittedMessage).toBe(`${expectedMessage}\nNo user details returned by the authentication service, redirecting to login`)
    const diagnostic = JSON.stringify([...(logger.log as jest.Mock).mock.calls, ...(logger.error as jest.Mock).mock.calls])
    expect(diagnostic).not.toContain(authError.message)
    expect(diagnostic).not.toContain('https://idam.test/private')
    authenticate.mockRestore()
})

test('token request failures do not log authorization or password grant credentials', async () => {
    const logger = getMockLogger()
    const strategy = new TestStrategy(logger)
    await strategy.initialiseStrategy({
        logoutURL: 'https://idam.test',
        clientID: 'synthetic-client',
        clientSecret: 'synthetic-client-secret',
        routeCredential: { userName: 'synthetic-user', password: 'synthetic-password', scope: 'scope', routes: ['/'] },
    })
    const error = Object.assign(new Error('Request failed'), {
        config: { headers: { Authorization: 'Basic synthetic-basic' }, data: 'client_secret=synthetic-client-secret' },
    })
    const post = jest.spyOn(http, 'post').mockRejectedValue(error)

    const request = { path: '/', headers: {}, app: { get: jest.fn(), set: jest.fn() } } as unknown as Request
    const next = jest.fn()
    await strategy.setHeaders(request, {} as Response, next)

    expect(post).toHaveBeenCalledWith(expect.any(String), expect.any(String), expect.objectContaining({ timeout: 15000 }))
    expect(request.headers.Authorization).toBeUndefined()
    expect(next.mock.calls).toEqual([[]])
    const diagnostic = JSON.stringify((logger.error as jest.Mock).mock.calls)
    for (const secret of ['synthetic-basic', 'synthetic-client-secret', 'synthetic-password']) {
        expect(diagnostic).not.toContain(secret)
    }
    post.mockRestore()
})

test('getSSOLogoutUrl should include required end session parameters using the id token', async () => {
    const logger = getMockLogger()
    const strategy = new TestStrategy(logger)
    await strategy.initialiseStrategy({
        ssoLogoutURL: 'http://idam.test/o/endSession',
    })

    const ssoLogoutUrl = strategy.getSSOLogoutUrl('http://service.test', 'id-token-value') as string
    const parsedUrl = new URL(ssoLogoutUrl)

    expect(`${parsedUrl.origin}${parsedUrl.pathname}`).toEqual('http://idam.test/o/endSession')
    expect(parsedUrl.searchParams.get('post_logout_redirect_uri')).toEqual('http://service.test')
    expect(parsedUrl.searchParams.get('id_token_hint')).toEqual('id-token-value')
    expect(parsedUrl.searchParams.get('id_token_hint')).not.toEqual('access-token-value')
})

test('getSSOLogoutUrl should not build an end session URL without an id token', async () => {
    const logger = getMockLogger()
    const strategy = new TestStrategy(logger)
    await strategy.initialiseStrategy({
        ssoLogoutURL: 'http://idam.test/o/endSession',
    })

    expect(strategy.getSSOLogoutUrl('http://service.test')).toBeUndefined()
})

test('logout redirects with the ID token without writing it to logs', async () => {
    const logger = getMockLogger()
    const strategy = new TestStrategy(logger)
    const idToken = 'synthetic-logout-id-token'
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the test needs only the runtime logout options.
    ;(strategy as any).options = {
        clientID: 'client-id',
        clientSecret: 'client-secret',
        logoutURL: 'https://idam.test/logout',
        ssoLogoutURL: 'https://idam.test/end-session',
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the mocked Axios response is irrelevant to the redirect contract.
    const deleteRequest = jest.spyOn(http, 'delete').mockResolvedValue({} as any)
    const request = {
        session: {
            passport: { user: { tokenset: { accessToken: 'access-token', refreshToken: 'refresh-token', idToken } } },
            destroy: (callback: (error?: Error) => void) => callback(),
        },
        logout: (_options: unknown, callback: (error?: Error) => void) => callback(),
        protocol: 'https',
        get: () => 'service.test',
        query: {},
    } as unknown as Request
    const response = { redirect: jest.fn() } as unknown as Response

    await strategy.logout(request, response, jest.fn())
    await new Promise<void>((resolve) => setImmediate(resolve))

    expect(response.redirect).toHaveBeenCalledWith(expect.stringContaining(`id_token_hint=${idToken}`))
    expect(JSON.stringify((logger.log as jest.Mock).mock.calls)).not.toContain(idToken)
    deleteRequest.mockRestore()
})

test.each([0, 1])('logout destroys the local session when remote revocation %i fails', async (failedRevocation) => {
    const logger = getMockLogger()
    const strategy = new TestStrategy(logger)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the test configures only runtime logout options.
    ;(strategy as any).options = { clientID: 'client-id', clientSecret: 'client-secret', logoutURL: 'https://idam.test/logout' }
    const remoteError = new Error('synthetic IdAM failure')
    const deleteRequest = jest.spyOn(http, 'delete')
        .mockImplementationOnce(() => failedRevocation === 0 ? Promise.reject(remoteError) : Promise.resolve({} as never))
        .mockImplementationOnce(() => failedRevocation === 1 ? Promise.reject(remoteError) : Promise.resolve({} as never))
    const logout = jest.fn((_options: unknown, callback: (error?: Error) => void) => callback())
    const destroy = jest.fn((callback: (error?: Error) => void) => callback())
    const request = {
        session: { passport: { user: { tokenset: { accessToken: 'access-token', refreshToken: 'refresh-token' } } }, destroy },
        logout,
        protocol: 'https',
        get: () => 'service.test',
        query: { noredirect: 'true' },
    } as unknown as Request
    const response = { status: jest.fn(), send: jest.fn(), redirect: jest.fn() } as unknown as Response
    jest.mocked(response.status).mockReturnValue(response)

    await strategy.logout(request, response, jest.fn())
    await new Promise<void>((resolve) => setImmediate(resolve))

    expect(deleteRequest).toHaveBeenCalledTimes(2)
    expect(deleteRequest.mock.calls.map(([, options]) => options?.timeout)).toEqual([5000, 5000])
    expect(logout).toHaveBeenCalledTimes(1)
    expect(destroy).toHaveBeenCalledTimes(1)
    expect(response.status).toHaveBeenCalledWith(200)
    expect(response.send).toHaveBeenCalledWith({ message: 'You have been logged out!' })
    expect(JSON.stringify((logger.error as jest.Mock).mock.calls)).not.toContain(remoteError.message)
    deleteRequest.mockRestore()
})

test('CSRF token extraction accepts request body and headers but not query or cookie values', () => {
    const strategy = new TestStrategy(getMockLogger())

    expect(strategy.getCSRFValue({ body: { _csrf: 'body-token' }, query: { _csrf: 'query-token' }, headers: {}, cookies: {} } as unknown as Request)).toBe('body-token')
    expect(strategy.getCSRFValue({ body: {}, query: { _csrf: 'query-token' }, headers: { 'x-xsrf-token': 'header-token' }, cookies: { 'XSRF-TOKEN': 'cookie-token' } } as unknown as Request)).toBe('header-token')
    expect(strategy.getCSRFValue({ body: {}, query: { _csrf: 'query-token' }, headers: {}, cookies: { 'XSRF-TOKEN': 'cookie-token' } } as unknown as Request)).toBe('')
    expect(strategy.getCSRFValue({ body: {}, query: {}, headers: {} } as unknown as Request)).toBe('')
})

test('logout and access-denied callbacks log safe error names instead of raw errors', async () => {
    const logger = getMockLogger()
    const strategy = new TestStrategy(logger)
    const error = new Error('synthetic-error-with-sensitive-response')
    const next = jest.fn()
    const request = {
        session: {
            passport: { user: { tokenset: { accessToken: 'access-token', refreshToken: 'refresh-token', idToken: 'id-token' } } },
            destroy: (callback: (error?: Error) => void) => callback(),
        },
        logout: (_options: unknown, callback: (error?: Error) => void) => callback(error),
    } as unknown as Request
    const response = {} as Response
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the mocked Axios response is irrelevant to these callback paths.
    const deleteRequest = jest.spyOn(http, 'delete').mockResolvedValue({} as any)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the test needs only the runtime logout options.
    ;(strategy as any).options = { clientID: 'client-id', clientSecret: 'client-secret', logoutURL: 'https://idam.test/logout' }
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)

    await strategy.logout(request, response, next)
    await strategy.accessDenied(request, response, next)

    expect(logger.error).toHaveBeenCalledWith('logout callback error', 'Error')
    expect(logger.error).toHaveBeenCalledWith('access denied logout error', 'Error')
    expect(JSON.stringify((logger.error as jest.Mock).mock.calls)).not.toContain(error.message)
    expect(consoleError).not.toHaveBeenCalled()
    expect(next).toHaveBeenNthCalledWith(1, error)
    expect(next).toHaveBeenNthCalledWith(2, error)
    consoleError.mockRestore()
    deleteRequest.mockRestore()
})

test.each([false, true])('rotates session state on successful login (reauthentication: %s)', async (reauthenticate) => {
    const app = express()
    const loginPassport = new Passport()
    const strategy = new TestStrategy(getMockLogger())
    const store = new session.MemoryStore()
    const priorMarker = 'synthetic-prior-session-value'
    const user = { userinfo: { uid: 'local-test-user', roles: ['caseworker'] } }

    loginPassport.serializeUser((value, done) => done(null, value))
    loginPassport.deserializeUser((value: Express.User, done) => done(null, value))
    app.use(session({ secret: 'synthetic-login-test-secret', resave: false, saveUninitialized: false, store }))
    app.use(loginPassport.initialize(), loginPassport.session())
    app.post('/session-marker', (req, res) => {
        Object.assign(req.session, { priorMarker })
        res.json({ sessionId: req.sessionID })
    })
    strategy.on(AUTH.EVENT.AUTHENTICATE_SUCCESS, (req: Request, res: Response) => {
        const data = req.session as session.Session & { priorMarker?: string }
        res.json({ sessionId: req.sessionID, priorMarker: data.priorMarker })
    })
    app.post('/login', (req, res, next) => strategy.verifyLogin(req, user, next, res))
    app.get('/private', (req, res) => {
        res.sendStatus(req.isAuthenticated() ? 200 : 401)
    })

    const server = createServer(app)
    await new Promise<void>((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject))
    try {
        const address = server.address()
        if (!address || typeof address === 'string') throw new Error('Test server did not bind a TCP port')
        const origin = `http://127.0.0.1:${address.port}`
        const request = (path: string, method: 'GET' | 'POST', cookie?: string) => fetch(origin + path, {
            method, redirect: 'manual', headers: cookie ? { cookie } : undefined,
        })
        const readSession = async (response: Awaited<ReturnType<typeof fetch>>) => {
            expect(response.status).toBe(200)
            const cookie = response.headers.getSetCookie().find(value => value.startsWith('connect.sid='))?.split(';', 1)[0]
            if (!cookie) throw new Error('Test server did not issue a session cookie')
            const data = await response.json() as { sessionId: string; priorMarker?: string }
            expect(data.sessionId).toEqual(expect.any(String))
            return { cookie, ...data }
        }
        const readStoredSession = (sessionId: string) => new Promise<session.SessionData | null | undefined>((resolve, reject) => {
            store.get(sessionId, (error, data) => error ? reject(error) : resolve(data))
        })

        let previous = await readSession(await request('/session-marker', 'POST'))
        if (reauthenticate) {
            previous = await readSession(await request('/login', 'POST', previous.cookie))
            expect((await request('/private', 'GET', previous.cookie)).status).toBe(200)
            const marked = await request('/session-marker', 'POST', previous.cookie)
            expect(marked.status).toBe(200)
            expect(await marked.json()).toEqual({ sessionId: previous.sessionId })
        }
        expect(await readStoredSession(previous.sessionId)).toMatchObject({ priorMarker })

        const authenticated = await readSession(await request('/login', 'POST', previous.cookie))
        expect(authenticated.sessionId).not.toBe(previous.sessionId)
        expect(authenticated.cookie).not.toBe(previous.cookie)
        expect(authenticated.priorMarker).toBeUndefined()
        expect(await readStoredSession(previous.sessionId)).toBeFalsy()
        expect((await request('/private', 'GET', previous.cookie)).status).toBe(401)
        expect((await request('/private', 'GET', authenticated.cookie)).status).toBe(200)
    } finally {
        await new Promise<void>((resolve, reject) => {
            server.close(error => error ? reject(error) : resolve())
            server.closeAllConnections()
        })
    }
})

test('verifyLogin does not log user profile data on access denial', () => {
    const logger = getMockLogger()
    const strategy = new TestStrategy(logger)
    const user = {
        userinfo: { roles: ['blocked-role'] },
        userInfo: { email: 'synthetic-user@example.test', identity: 'synthetic-private-identity' },
    }
    const request = { logIn: (_user: unknown, callback: (error?: Error) => void) => callback() } as unknown as Request
    const response = {} as Response
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- configure only the role gate used by this test.
    ;(strategy as any).options = { allowRolesRegex: 'allowed-role' }
    jest.spyOn(strategy, 'accessDenied').mockImplementation()

    strategy.verifyLogin(request, user, jest.fn(), response)

    const diagnostic = JSON.stringify([...(logger.log as jest.Mock).mock.calls, ...(logger.info as jest.Mock).mock.calls])
    expect(diagnostic).not.toContain('synthetic-user@example.test')
    expect(diagnostic).not.toContain('synthetic-private-identity')
})

test('auth status routes report whether the request is authenticated', () => {
    const strategy = new TestStrategy(getMockLogger())
    const options = {
        authorizationURL: 'https://idam.test/auth',
        tokenURL: 'https://idam.test/token',
        clientID: 'client-id',
        clientSecret: 'client-secret',
        callbackURL: 'https://service.test/callback',
        scope: 'openid',
        logoutURL: 'https://idam.test/logout',
        useRoutes: true,
        sessionKey: 'auth',
        discoveryEndpoint: 'https://idam.test/.well-known',
        issuerURL: 'https://idam.test',
        responseTypes: ['code'],
        tokenEndpointAuthMethod: 'client_secret_basic',
        useCSRF: false,
    }
    const router = (strategy as unknown as { router: Router }).router
    const route = jest.spyOn(router, 'get')

    strategy.configure(options)

    expect(route).toHaveBeenCalledWith(AUTH.ROUTE.DEFAULT_AUTH_ROUTE, strategy.authRouteHandler)
    expect(route).toHaveBeenCalledWith(AUTH.ROUTE.KEEPALIVE_ROUTE, strategy.authRouteHandler)

    const send = jest.fn()
    const response = { send } as unknown as Response
    send.mockReturnValue(response)
    for (const authenticated of [true, false]) {
        const request = { isAuthenticated: () => authenticated } as unknown as Request
        expect(strategy.authRouteHandler(request, response)).toBe(response)
        expect(send).toHaveBeenLastCalledWith(authenticated)
    }
    expect(send).toHaveBeenCalledTimes(2)
})

test('base keep-alive handler calls next once', () => {
    const strategy = new TestStrategy(getMockLogger())
    const next = jest.fn()

    strategy.keepAliveHandler({} as Request, {} as Response, next)
    expect(next).toHaveBeenCalledTimes(1)
    expect(next).toHaveBeenCalledWith()
})

test('destroySession succeeds when the request has no session', async () => {
    const strategy = new TestStrategy(getMockLogger())

    await expect(strategy.destroySession({} as Request)).resolves.toBe(true)
})


test.each([['missing message', {}], ['undefined message', { message: undefined }], ['non-string message', { message: 123 }]])('denied callback with incomplete provider info redirects to login: %s', async (_label, info) => {
    const strategy = new TestStrategy(getMockLogger())
    jest.spyOn(passport, 'authenticate').mockImplementation((_name, _options, callback) => {
        callback?.(null, false, info)
        return jest.fn()
    })
    const response = { locals: {}, redirect: jest.fn() } as unknown as Response
    await strategy.callbackHandler({ query: { state: 'synthetic-state' }, session: {} } as unknown as Request, response, jest.fn())
    expect(response.redirect).toHaveBeenCalledWith('/auth/login')
})


test.each([false, 'loopback'])('proxy initialization preserves the host trust policy %s', (policy) => {
    const strategy = new TestStrategy(getMockLogger())
    const use = jest.spyOn((strategy as unknown as { router: Router }).router, 'use')
    strategy.initializeTrustProxy()
    const app = { get: jest.fn().mockReturnValue(policy), set: jest.fn() }
    const next = jest.fn()
    for (const [handler] of use.mock.calls) {
        (handler as unknown as (req: Request, res: Response, next: () => void) => void)({ app } as unknown as Request, {} as Response, next)
    }
    expect(app.set).not.toHaveBeenCalled()
})
