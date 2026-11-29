import express, { Request, Response, Router } from 'express'
import session from 'express-session'
import { http } from '../../common/http'
import { Strategy } from './strategy.class'

class SessionStrategy extends Strategy {
    constructor() {
        super('test', Router())
    }
}

test.each(['logout', 'accessDenied'] as const)('%s forwards a session-store destruction failure without reporting success', async (operation) => {
    const strategy = new SessionStrategy()
    const store = new session.MemoryStore()
    const failure = new Error('Synthetic session store unavailable')
    const destroy = jest.spyOn(store, 'destroy').mockImplementation((_id, callback) => callback?.(failure))
    const logout = jest.fn((_options: unknown, done: () => void) => done())
    const req = { sessionID: 'synthetic-session', sessionStore: store, logout, query: { noredirect: '1' } } as unknown as Request
    store.createSession(req, { cookie: new session.Cookie() })
    const res = { redirect: jest.fn(), status: jest.fn(), send: jest.fn() } as unknown as Response
    const next = jest.fn()
    const forwarded = new Promise<unknown>(resolve => next.mockImplementation(resolve))

    await strategy[operation](req, res, next)

    expect(await forwarded).toBe(failure)
    expect(next).toHaveBeenCalledTimes(1)
    expect(logout).toHaveBeenCalledWith({ keepSessionInfo: false }, expect.any(Function))
    expect(destroy.mock.calls).toEqual([[req.sessionID, expect.any(Function)]])
    expect(res.redirect).not.toHaveBeenCalled()
    expect(res.status).not.toHaveBeenCalled()
    expect(res.send).not.toHaveBeenCalled()
})

test('authenticated credential routes reuse the application token and ordinary routes keep the user token', async () => {
    const strategy = new SessionStrategy()
    await strategy.initialiseStrategy({
        clientID: 'synthetic-client',
        clientSecret: 'synthetic-secret',
        logoutURL: 'http://127.0.0.1',
        routeCredential: { userName: 'test', password: 'test', scope: 'test', routes: ['/service'] },
    })
    const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')
    const applicationToken = `e30.${payload}.fixture`
    const grant = jest.spyOn(http, 'post').mockResolvedValue({ data: { access_token: applicationToken } })
    const app = express()
    const sessionUser = { tokenset: { accessToken: 'synthetic-user-token' }, userinfo: { roles: ['caseworker'] } }
    const request = (path: string) => ({ path, app, headers: {}, session: { passport: { user: sessionUser } } }) as unknown as Request
    const next = jest.fn()

    for (const path of ['/service', '/service', '/ordinary']) {
        const req = request(path)
        await strategy.setHeaders(req, {} as Response, next)
        expect(req.headers.Authorization).toBe(`Bearer ${path === '/service' ? applicationToken : 'synthetic-user-token'}`)
    }

    expect(grant).toHaveBeenCalledTimes(1)
    expect(app.get('routeCredentialToken')).toEqual({ access_token: applicationToken })
    expect(sessionUser.tokenset).toEqual({ accessToken: 'synthetic-user-token' })
    expect(next.mock.calls).toEqual([[], [], []])
})
