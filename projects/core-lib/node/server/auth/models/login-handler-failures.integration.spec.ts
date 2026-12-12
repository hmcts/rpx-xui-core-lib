import express, { NextFunction, Request, Response, Router } from 'express'
import type { Server } from 'node:http'
import passport from 'passport'
import { OpenID } from '../oidc/models/openid.class'
import { OAuth2 } from '../oauth2/models/oauth2.class'
import { XuiLogger } from '../../common/util/debug.logger'

type LoginHandler = (req: Request, res: Response, next: NextFunction) => Promise<unknown>
type PassportOutcome = 'error' | 'no-user'

const logger = (): XuiLogger => ({
    log: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
})

const expectLoginFailureToComplete = async (
    strategyName: string,
    loginHandler: LoginHandler,
    outcome: PassportOutcome,
): Promise<void> => {
    let forwardedError: Error | undefined
    const authStrategy: passport.Strategy = {
        name: strategyName,
        authenticate(this: passport.StrategyCreated<passport.Strategy>): void {
            if (outcome === 'error') {
                this.error(new Error('provider returned private-token at https://idam.test/private'))
            } else {
                this.fail('provider returned private-token at https://idam.test/private', 503)
            }
        },
    }
    passport.use(strategyName, authStrategy)

    const app = express()
    app.use(passport.initialize())
    app.get('/health', (_req, res) => res.status(200).end('ok'))
    app.get('/auth/login', (req, res, next) => {
        void loginHandler(req, res, next)
    })
    app.use((error: Error, _req: Request, res: Response, next: NextFunction) => {
        forwardedError = error
        void next
        res.status(503).json({ message: 'Authentication request failed' })
    })

    const server: Server = await new Promise((resolve, reject) => {
        const listeningServer = app.listen(0, '127.0.0.1', () => resolve(listeningServer))
        listeningServer.once('error', reject)
    })

    try {
        const address = server.address()
        if (!address || typeof address === 'string') throw new Error('Test server did not bind a TCP port')
        const origin = `http://127.0.0.1:${address.port}`
        const response = await fetch(`${origin}/auth/login`, { signal: AbortSignal.timeout(1000) })

        expect(response.status).toBe(503)
        expect(await response.json()).toEqual({ message: 'Authentication request failed' })
        expect(forwardedError).toBeInstanceOf(Error)
        expect(forwardedError?.message).toBe(
            outcome === 'error'
                ? 'Authentication service error'
                : 'No user details returned by the authentication service',
        )
        expect(forwardedError?.message).not.toContain('private-token')
        expect(forwardedError?.message).not.toContain('idam.test')
        await expect(fetch(`${origin}/health`, { signal: AbortSignal.timeout(1000) })).resolves.toMatchObject({
            status: 200,
        })
    } finally {
        passport.unuse(strategyName)
        await new Promise<void>((resolve, reject) => {
            server.close(error => (error ? reject(error) : resolve()))
        })
    }
}

const handlers: Array<{ label: string; name: string; create: () => LoginHandler }> = [
    {
        label: 'OAuth2',
        name: 'oauth2',
        create: () => new OAuth2(Router({ mergeParams: true }), logger()).loginHandler,
    },
    {
        label: 'OIDC',
        name: 'oidc',
        create: () => new OpenID(Router({ mergeParams: true }), logger()).loginHandler,
    },
]

test('OAuth login session-store failures expose only a generic error to the consumer', async () => {
    const authLogger = logger()
    const oauth = new OAuth2(Router({ mergeParams: true }), authLogger)
    Object.assign(oauth, { options: { sessionKey: 'auth' } })
    const saveError = new Error('Redis session write failed at private.internal:6379 with secret-value')
    let capturedError: Error | undefined
    const app = express()
    app.get('/auth/login', (req, res, next) => {
        Object.assign(req, {
            session: {
                auth: {},
                save: (callback: (error?: Error) => void) => callback(saveError),
            },
        })
        void oauth.loginHandler(req, res, next)
    })
    app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
        capturedError = error
        void _next
        authLogger.error('errorHandler', error.toString())
        res.status(500).json({ message: 'Internal Server Error' })
    })

    const server: Server = await new Promise((resolve, reject) => {
        const listeningServer = app.listen(0, '127.0.0.1', () => resolve(listeningServer))
        listeningServer.once('error', reject)
    })

    try {
        const address = server.address()
        if (!address || typeof address === 'string') throw new Error('Test server did not bind a TCP port')
        const response = await fetch(`http://127.0.0.1:${address.port}/auth/login`, { signal: AbortSignal.timeout(1000) })
        const body = await response.text()

        expect(response.status).toBe(500)
        expect(JSON.parse(body)).toEqual({ message: 'Internal Server Error' })
        expect(capturedError?.message).toBe('Authentication service error')
        expect(JSON.stringify((authLogger.error as jest.Mock).mock.calls)).not.toContain(saveError.message)
        expect(capturedError?.stack).not.toContain('private.internal')
        expect(body).not.toContain('secret-value')
    } finally {
        await new Promise<void>((resolve, reject) => {
            server.close(error => (error ? reject(error) : resolve()))
        })
    }
})

for (const handler of handlers) {
    for (const outcome of ['error', 'no-user'] as const) {
        test(`${handler.label} loginHandler completes Passport ${outcome} results`, async () => {
            await expectLoginFailureToComplete(handler.name, handler.create(), outcome)
        })
    }
}
