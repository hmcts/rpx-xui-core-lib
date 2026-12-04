import express, { Router } from 'express'
import session from 'express-session'
import { createServer } from 'node:http'
import { Strategy } from './strategy.class'
import { MySessionData } from './sessionData.interface'
import { XuiLogger } from '../../common/util/debug.logger'

class HostStrategy extends Strategy {
    constructor() {
        super('host-proxy', Router(), { log: jest.fn(), error: jest.fn(), warn: jest.fn(), info: jest.fn() } as XuiLogger)
    }
}

test.each([false, 'loopback'])('forwarded callback protocol respects host proxy policy %s', async (policy) => {
    const app = express()
    app.set('trust proxy', policy)
    app.use(session({ secret: 'synthetic-proxy-session-secret', resave: false, saveUninitialized: false }))
    const strategy = new HostStrategy()
    strategy.initializeTrustProxy()
    app.use((strategy as unknown as { router: Router }).router)
    app.get('/callback', strategy.setCallbackURL, (req, res) => res.json({ callback: (req.session as MySessionData).callbackURL, policy: app.get('trust proxy') }))
    const server = createServer(app)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
        const address = server.address() as import('node:net').AddressInfo
        const response = await fetch(`http://127.0.0.1:${address.port}/callback`, { headers: { 'x-forwarded-proto': 'https' } })
        const result = await response.json() as { callback: string; policy: unknown }
        expect(result.policy).toBe(policy)
        expect(result.callback).toMatch(policy === false ? /^http:/ : /^https:/)
    } finally {
        await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
    }
})
