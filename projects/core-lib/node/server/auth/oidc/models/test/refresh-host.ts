import express, { Request, Router } from 'express'
import session from 'express-session'
import passport from 'passport'
import { createServer } from 'node:http'
import { OpenID } from '../openid.class'
import { AUTH } from '../../../auth.constants'
import { MySessionData } from '../../../models/sessionData.interface'
import { XuiLogger } from '../../../../common/util/debug.logger'

export async function refreshHost(refresh: jest.Mock, userinfo: Record<string, unknown> = { sub: 'synthetic-subject', roles: ['caseworker'] }) {
    const app = express()
    const store = new session.MemoryStore()
    const set = jest.spyOn(store, 'set')
    const get = jest.spyOn(store, 'get')
    const destroy = jest.spyOn(store, 'destroy')
    app.use(session({ store, secret: 'synthetic-refresh-contract-secret', resave: false, saveUninitialized: false }))
    const authenticator = new passport.Passport()
    authenticator.serializeUser((user, done) => done(null, user))
    authenticator.deserializeUser((user: Express.User, done) => done(null, user))
    app.use(authenticator.initialize(), authenticator.session())
    app.get('/seed', (req, res, next) => req.login({
        tokenset: { accessToken: 'eyJhbGciOiJub25lIn0.eyJleHAiOjQxMDAwMDAwMDB9.signature', refreshToken: 'synthetic-refresh' },
        userinfo,
    }, (error) => error ? next(error) : res.json({ sessionID: req.sessionID })))
    const introspect = jest.fn().mockResolvedValue({ active: false })
    const instances = [0, 1].map(() => {
        const value = new OpenID(Router(), { log: jest.fn(), error: jest.fn(), warn: jest.fn(), info: jest.fn() } as XuiLogger)
        jest.spyOn(value, 'getClient').mockReturnValue({ issuer: { metadata: { introspection_endpoint: 'synthetic' } }, introspect, refresh } as never)
        return value
    })
    const oidc = instances[0]
    let requestCount = 0
    const waiters: Array<{ count: number; resolve: () => void }> = []
    const waitForRequests = (count: number) => requestCount >= count ? Promise.resolve() : new Promise<void>((resolve) => { waiters.push({ count, resolve }) })
    app.use((_req, _res, next) => { requestCount++; for (const waiter of waiters) if (requestCount >= waiter.count) waiter.resolve(); next() })
    app.use((req, res, next) => instances[req.get('x-synthetic-pod') === 'second' ? 1 : 0].keepAliveHandler(req, res, next))
    app.get(AUTH.ROUTE.DEFAULT_AUTH_ROUTE, oidc.authRouteHandler)
    app.get(AUTH.ROUTE.KEEPALIVE_ROUTE, oidc.authRouteHandler)
    app.get('/protected', oidc.authenticate, (req, res) => res.json({ accessToken: (req.session as MySessionData).passport.user.tokenset.accessToken }))
    app.use((error: Error & { status?: number }, _req: Request, res: express.Response, next: express.NextFunction) => {
        if (res.headersSent) return next(error)
        res.status(error.status || 500).json({ message: 'host error' })
    })
    const server = createServer(app)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address() as import('node:net').AddressInfo
    const origin = `http://127.0.0.1:${address.port}`
    const anotherSession = async () => {
        const seed = await fetch(`${origin}/seed`)
        const { sessionID } = await seed.json() as { sessionID: string }
        const cookie = seed.headers.getSetCookie().map((value) => value.split(';', 1)[0]).join('; ')
        return {
            replaceStored: (data: MySessionData | null) => new Promise<void>((resolve, reject) => data ? store.set(sessionID, data, (error) => error ? reject(error) : resolve()) : store.destroy(sessionID, (error) => error ? reject(error) : resolve())),
            request: (path: string, pod = 'first') => fetch(`${origin}${path}`, { headers: { cookie, 'x-synthetic-pod': pod } }),
            stored: () => new Promise<MySessionData>((resolve, reject) => store.get(sessionID, (error, data) => error ? reject(error) : resolve(data as MySessionData))),
        }
    }
    return {
        ...await anotherSession(), anotherSession, set, get, destroy, introspect, waitForRequests,
        close: () => new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())),
    }
}

