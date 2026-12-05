import { oauth2, OAuth2 } from './oauth2.class'
import passport from 'passport'
import { createMock } from '@golevelup/ts-jest';
import { Request, Response, Router } from 'express'
import { AuthOptions } from '../../models'
import { XuiLogger } from '../../../common/util/debug.logger'
import { AUTH } from '../../auth.constants'
import { createMockPassportRequest } from '../../../common/models/test/passportRequest.mock';

describe('OAUTH2 Auth', () => {
    const mockRequestRequired = {
        authorizationURL: '',
        tokenURL: '',
        clientID: '',
        clientSecret: '',
        callbackURL: '',
    }

    test('it should be defined', () => {
        expect(oauth2).toBeDefined()
    })

    test('initialiseStrategy', () => {
        const options = {
            authorizationURL: 'http://localhost/someauthurl',
            tokenURL: 'sometokenUrl',
            clientID: 'client',
            clientSecret: 'secret',
            callbackURL: 'callbackUrl',
            scope: 'scope',
            sessionKey: 'node-lib',
            useRoutes: false,
            logoutURL: 'logoutUrl',
            discoveryEndpoint: 'http://localhost/someEndpoint',
            issuerURL: 'string',
            responseTypes: [''],
            tokenEndpointAuthMethod: 'string',
        }
        oauth2.initialiseStrategy(options)
        expect(oauth2.isInitialised()).toBeTruthy()
    })

    test('verify adapts OAuth tokens and profile to the Passport user payload', () => {
        const strategy = new OAuth2(Router())
        const profile = { id: 'synthetic-user', displayName: 'Test User' }
        const done = jest.fn()

        strategy.verify('access-token', 'refresh-token', { ignored: 'provider-results' }, profile, done)

        expect(done).toHaveBeenCalledTimes(1)
        expect(done).toHaveBeenCalledWith(null, {
            tokenset: { accessToken: 'access-token', refreshToken: 'refresh-token' },
            userinfo: profile,
        })
    })

    test('it should be configurable', () => {
        const options = {
            authorizationURL: 'http://localhost/someauthurl',
            tokenURL: 'sometokenUrl',
            clientID: 'client',
            clientSecret: 'secret',
            callbackURL: 'callbackUrl',
            scope: 'scope',
            sessionKey: 'node-lib',
            useRoutes: false,
            logoutURL: 'logoutUrl',
            discoveryEndpoint: 'http://localhost/someEndpoint',
            issuerURL: 'string',
            responseTypes: [''],
            tokenEndpointAuthMethod: 'string',
        }
        const handler = oauth2.configure(options)
        expect(handler).toBeTruthy()
        expect(handler).toBe((oauth2 as unknown as { router: Router }).router)
    })

    test('loginHandler with session and sessionKey', async () => {
        const mockRouter = createMock<Router>()
        const options = createMock<AuthOptions>()
        const logger = {
            log: jest.fn(),
            error: jest.fn(),
            info: jest.fn(),
        } as unknown as XuiLogger
        options.sessionKey = 'test'
        options.discoveryEndpoint = 'http://localhost/someEndpoint'
        options.authorizationURL = 'http://localhost/someAuthorizationURL'
        options.tokenURL = 'http://localhost/someTokenURL'
        options.clientID = 'clientID1234'
        const spy = jest.spyOn(passport, 'authenticate').mockImplementation(() => () => true)
        const oAuth2 = new OAuth2(mockRouter, logger)
        jest.spyOn(oAuth2, 'validateOptions')
        jest.spyOn(oAuth2, 'serializeUser')
        jest.spyOn(oAuth2, 'deserializeUser')
        jest.spyOn(oAuth2, 'initializePassport')
        jest.spyOn(oAuth2, 'initializeSession')
        jest.spyOn(oAuth2, 'initialiseStrategy')
        options.useRoutes = true
        jest.spyOn(oAuth2, 'validateOptions').mockReturnValue(true)
        jest.spyOn(oAuth2, 'initialiseCSRF')
        oAuth2.configure(options)

        const mockRequest = {
            ...mockRequestRequired,
            body: {},
            session: {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any -- keep this inherited provider fixture shape; contract-specific tests constrain the runtime behavior.
                save: (callback: any): void => callback(),
            },
        } as unknown as Request
        const mockResponse = {} as Response
        const next = jest.fn()

        await oAuth2.loginHandler(mockRequest, mockResponse, next)
        expect(spy).toHaveBeenCalled()
    })

    test('loginHandler passes single-string login_hint with generated state', async () => {
        const mockRouter = createMock<Router>()
        const options = createMock<AuthOptions>()
        const logger = {
            log: jest.fn(),
            error: jest.fn(),
            info: jest.fn(),
        } as unknown as XuiLogger
        options.sessionKey = 'test'
        options.discoveryEndpoint = 'http://localhost/someEndpoint'
        options.authorizationURL = 'http://localhost/someAuthorizationURL'
        options.tokenURL = 'http://localhost/someTokenURL'
        options.clientID = 'clientID1234'
        const spy = jest.spyOn(passport, 'authenticate').mockImplementation(() => () => true)
        const oAuth2 = new OAuth2(mockRouter, logger)
        jest.spyOn(oAuth2, 'validateOptions').mockReturnValue(true)
        jest.spyOn(oAuth2, 'serializeUser')
        jest.spyOn(oAuth2, 'deserializeUser')
        jest.spyOn(oAuth2, 'initializePassport')
        jest.spyOn(oAuth2, 'initializeSession')
        jest.spyOn(oAuth2, 'initialiseStrategy')
        jest.spyOn(oAuth2, 'initialiseCSRF')
        options.useRoutes = true
        oAuth2.configure(options)

        const mockRequest = {
            ...mockRequestRequired,
            body: {},
            query: { login_hint: 'ejudiciary-aad' },
            session: {
                callbackURL: 'http://localhost/callback',
                // eslint-disable-next-line @typescript-eslint/no-explicit-any -- keep this inherited provider fixture shape; contract-specific tests constrain the runtime behavior.
                save: (callback: any): void => callback(),
            },
        } as unknown as Request
        const mockResponse = {} as Response
        const next = jest.fn()

        await oAuth2.loginHandler(mockRequest, mockResponse, next)

        expect(spy).toHaveBeenCalledWith(
            oAuth2.strategyName,
            expect.objectContaining({
                redirect_uri: 'http://localhost/callback',
                login_hint: 'ejudiciary-aad',
                state: expect.any(String),
            }),
            expect.any(Function),
        )
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- keep this inherited provider fixture shape; contract-specific tests constrain the runtime behavior.
        expect((mockRequest.session as any).test.state).toEqual(expect.any(String))
    })

    test('loginHandler ignores non-string login_hint values', async () => {
        const mockRouter = createMock<Router>()
        const options = createMock<AuthOptions>()
        const logger = {
            log: jest.fn(),
            error: jest.fn(),
            info: jest.fn(),
        } as unknown as XuiLogger
        options.sessionKey = 'test'
        options.discoveryEndpoint = 'http://localhost/someEndpoint'
        options.authorizationURL = 'http://localhost/someAuthorizationURL'
        options.tokenURL = 'http://localhost/someTokenURL'
        options.clientID = 'clientID1234'
        const spy = jest.spyOn(passport, 'authenticate').mockImplementation(() => () => true)
        const oAuth2 = new OAuth2(mockRouter, logger)
        jest.spyOn(oAuth2, 'validateOptions').mockReturnValue(true)
        jest.spyOn(oAuth2, 'serializeUser')
        jest.spyOn(oAuth2, 'deserializeUser')
        jest.spyOn(oAuth2, 'initializePassport')
        jest.spyOn(oAuth2, 'initializeSession')
        jest.spyOn(oAuth2, 'initialiseStrategy')
        jest.spyOn(oAuth2, 'initialiseCSRF')
        options.useRoutes = true
        oAuth2.configure(options)

        const mockRequest = {
            ...mockRequestRequired,
            body: {},
            query: { login_hint: ['ejudiciary-aad'] },
            session: {
                callbackURL: 'http://localhost/callback',
                // eslint-disable-next-line @typescript-eslint/no-explicit-any -- keep this inherited provider fixture shape; contract-specific tests constrain the runtime behavior.
                save: (callback: any): void => callback(),
            },
        } as unknown as Request
        const mockResponse = {} as Response
        const next = jest.fn()

        await oAuth2.loginHandler(mockRequest, mockResponse, next)

        const authenticateOptions = spy.mock.calls[spy.mock.calls.length - 1][1] as Record<string, unknown>
        expect(authenticateOptions).not.toHaveProperty('login_hint')
    })

    test('loginHandler with session and no sessionKey', async () => {
        const options: Pick<AuthOptions, 'sessionKey'> = { sessionKey: undefined }
        const oAuth2 = new OAuth2(Router(), createMock<XuiLogger>())
        Object.assign(oAuth2, { options })
        const save = jest.fn()
        const sibling = { value: 'keep' }
        const session = { save, sibling, callbackURL: 'https://service.test/callback' }
        const mockRequest = { session } as unknown as Request
        const mockResponse = {} as Response
        const next = jest.fn()
        const handler = jest.fn((_req: Request, _res: Response, done: () => void) => done())
        const authenticate = jest.spyOn(passport, 'authenticate').mockReturnValue(handler)

        try {
            await oAuth2.loginHandler(mockRequest, mockResponse, next)

            expect(options.sessionKey).toBeUndefined()
            expect(save).not.toHaveBeenCalled()
            expect(session).toEqual({ save, sibling, callbackURL: 'https://service.test/callback' })
            expect(session.sibling).toBe(sibling)
            expect(authenticate).toHaveBeenCalledTimes(1)
            expect(authenticate).toHaveBeenCalledWith(oAuth2.strategyName, expect.objectContaining({
                state: expect.any(String), redirect_uri: session.callbackURL
            }), expect.any(Function))
            expect(handler).toHaveBeenCalledTimes(1)
            expect(handler).toHaveBeenCalledWith(mockRequest, mockResponse, next)
            expect(next.mock.calls).toEqual([[]])
        } finally {
            authenticate.mockRestore()
        }
    })

    test('loginHandler waits for session persistence and sends the exact saved state', async () => {
        const oAuth2 = new OAuth2(Router(), createMock<XuiLogger>())
        Object.assign(oAuth2, { options: { sessionKey: 'auth' } })
        let completeSave: (() => void) | undefined
        const save = jest.fn((done: () => void) => { completeSave = done })
        const sibling = { value: 'keep' }
        const session = { save, sibling, callbackURL: 'https://service.test/callback', auth: { state: 'prior-state' } }
        const request = { session } as unknown as Request
        const response = {} as Response
        const next = jest.fn()
        const handler = jest.fn((_req: Request, _res: Response, done: () => void) => done())
        const authenticate = jest.spyOn(passport, 'authenticate').mockReturnValue(handler)

        const pending = oAuth2.loginHandler(request, response, next)
        try {
            expect(save).toHaveBeenCalledTimes(1)
            expect(session.auth.state).toEqual(expect.any(String))
            expect(session.auth.state).not.toBe('prior-state')
            const savedState = session.auth.state
            expect(authenticate).not.toHaveBeenCalled()
            expect(handler).not.toHaveBeenCalled()
            expect(next).not.toHaveBeenCalled()
            expect(session.sibling).toBe(sibling)
            if (!completeSave) throw new Error('Login did not request session persistence')
            completeSave()
            await pending

            expect(authenticate).toHaveBeenCalledTimes(1)
            expect(authenticate).toHaveBeenCalledWith(oAuth2.strategyName, expect.objectContaining({
                state: savedState, redirect_uri: session.callbackURL
            }), expect.any(Function))
            expect(handler).toHaveBeenCalledTimes(1)
            expect(handler).toHaveBeenCalledWith(request, response, next)
            expect(next.mock.calls).toEqual([[]])
            expect(session.auth.state).toBe(savedState)
            expect(session.sibling).toBe(sibling)
        } finally {
            completeSave?.()
            try {
                await pending
            } finally {
                authenticate.mockRestore()
            }
        }
    })

    test('setCallbackURL', () => {
        const mockRequest = {
            ...mockRequestRequired,
            body: {},
            session: {},
            app: {
                set: jest.fn(),
            },
            protocol: 'http',
            get: jest.fn().mockImplementation(() => 'localhost'),
        } as unknown as Request
        const mockResponse = {} as Response
        const next = jest.fn()
        oauth2.setCallbackURL(mockRequest, mockResponse, next)
        expect(mockRequest.get).toHaveBeenCalledWith('host')
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- keep this inherited provider fixture shape; contract-specific tests constrain the runtime behavior.
        expect((mockRequest.session as any)?.callbackURL).toEqual('http://localhost/callbackUrl')
        expect(next).toHaveBeenCalled()
    })

    test('setHeaders should set auth headers', () => {
        const roles = ['test', 'test1']
        const authToken = 'Bearer abc123'
        const mockRequest = {
            ...mockRequestRequired,
            body: {},
            session: {
                passport: {
                    user: {
                        userinfo: {
                            roles,
                        },
                    },
                },
            },
            headers: {},
        } as unknown as Request
        const mockResponse = {} as Response
        const next = jest.fn()
        jest.spyOn(oauth2, 'makeAuthorization').mockImplementation(() => authToken)
        oauth2.setHeaders(mockRequest, mockResponse, next)
        expect(mockRequest.headers['user-roles']).toEqual(roles.join())
        expect(mockRequest.headers.Authorization).toEqual(authToken)
        expect(next).toHaveBeenCalled()
    })

    test('should reject callback when state is missing', async () => {
        const authenticateSpy = jest.spyOn(passport, 'authenticate').mockImplementation(() => jest.fn())
        const emitSpy = jest.spyOn(oauth2, 'emit')
        const mockRequest = {
            ...mockRequestRequired,
            url: 'http://localhost/callbackUrl',
            body: {},
            query: {},
            session: {},
        } as unknown as Request
        const mockResponse = {
            redirect: jest.fn(),
            locals: { message: '' },
        } as unknown as Response
        const next = jest.fn()

        await oauth2.callbackHandler(mockRequest, mockResponse, next)

        expect(mockResponse.locals.message).toEqual('Invalid authorization request state.')
        expect(emitSpy).toHaveBeenCalledWith(AUTH.EVENT.AUTHENTICATE_FAILURE, mockRequest, mockResponse, next)
        expect(mockResponse.redirect).toHaveBeenCalledWith(AUTH.ROUTE.EXPIRED_LOGIN_LINK)
        expect(authenticateSpy).not.toHaveBeenCalled()
    })

    test('should handle INVALID_STATE_ERROR in info', async () => {
        const info = { message: 'Invalid authorization request state.' }
        jest.spyOn(passport, 'authenticate').mockImplementation((strategy, options, callback) => {
            if (callback) {
                callback(null, null, info)
            }
            return jest.fn()
        })

        const mockRouter = createMock<Router>()
        const logger = {
            log: jest.fn(),
            error: jest.fn(),
            info: jest.fn(),
        } as unknown as XuiLogger

        const oAuth2 = new OAuth2(mockRouter, logger)

        const mockRequest = {
            ...mockRequestRequired,
            body: {},
            session: {},
            app: {
                set: jest.fn(),
            },
            protocol: 'http',
            get: jest.fn().mockImplementation(() => 'localhost'),
            query: { state: 'whata' }
        } as unknown as Request

        const mockResponse = {
            redirect: jest.fn(),
            locals: { message: ''}
        } as unknown as Response

        const next = jest.fn()

        await oAuth2.callbackHandler(mockRequest, mockResponse, next)

        expect(mockResponse.redirect).toHaveBeenCalledWith(AUTH.ROUTE.EXPIRED_LOGIN_LINK)
    })

    test('should handle MISMATCH_NONCE or MISMATCH_STATE in info', async () => {
        const info = { message: 'nonce mismatch' }
        jest.spyOn(passport, 'authenticate').mockImplementation((strategy, options, callback) => {
            if (callback) {
                callback(null, null, info)
            }
            return jest.fn()
        })

        const mockRouter = createMock<Router>()
        const logger = {
            log: jest.fn(),
            error: jest.fn(),
            info: jest.fn(),
        } as unknown as XuiLogger
        const oAuth2 = new OAuth2(mockRouter, logger)
        const mockProps = {url: 'http://localhost/callbackUrl', query: { state: 'whata' }}
        const mockRequest = createMockPassportRequest('user', mockProps)
        const mockResponse = createMock<Response>()
        const next = jest.fn()

        await oAuth2.callbackHandler(mockRequest, mockResponse, next)

        expect(mockResponse.redirect).toHaveBeenCalledWith(AUTH.ROUTE.EXPIRED_LOGIN_LINK)
    })

    test('callbackHandler should not overwrite session state from query state', async () => {
        const info = { message: 'Invalid authorization request state.' }
        const authenticateSpy = jest.spyOn(passport, 'authenticate').mockImplementation((strategy, options, callback) => {
            if (callback) {
                callback(null, null, info)
            }
            return jest.fn()
        })

        const mockRouter = createMock<Router>()
        const logger = {
            log: jest.fn(),
            error: jest.fn(),
            info: jest.fn(),
        } as unknown as XuiLogger
        const oAuth2 = new OAuth2(mockRouter, logger);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- keep this inherited provider fixture shape; contract-specific tests constrain the runtime behavior.
        (oAuth2 as any).options = { ...(oAuth2 as any).options, sessionKey: 'test' }

        const saveSpy = jest.fn()
        const mockRequest = {
            ...mockRequestRequired,
            url: 'http://localhost/callbackUrl',
            body: {},
            query: { state: 'query-state' },
            session: {
                callbackURL: 'http://localhost/callbackUrl',
                save: saveSpy,
                test: { state: 'original-state', nonce: 'nonce-value' },
            },
        } as unknown as Request
        const mockResponse = {
            redirect: jest.fn(),
            locals: { message: '' },
        } as unknown as Response
        const next = jest.fn()

        await oAuth2.callbackHandler(mockRequest, mockResponse, next)

        expect(authenticateSpy).toHaveBeenCalled()
        expect(saveSpy).not.toHaveBeenCalled()
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- keep this inherited provider fixture shape; contract-specific tests constrain the runtime behavior.
        expect((mockRequest.session as any).test.state).toEqual('original-state')
        expect(mockResponse.redirect).toHaveBeenCalledWith(AUTH.ROUTE.EXPIRED_LOGIN_LINK)
    })

    test('should handle no user returned', async () => {
        const info = { message: 'Some other error' }
        jest.spyOn(passport, 'authenticate').mockImplementation((strategy, options, callback) => {
            if (callback) {
                callback(null, null, info)
            }
            return jest.fn()
        })

        const mockRouter = createMock<Router>()
        const logger = {
            log: jest.fn(),
            error: jest.fn(),
            info: jest.fn(),
        } as unknown as XuiLogger
        const oAuth2 = new OAuth2(mockRouter, logger)
        const mockRequest = createMock<Request>()
        mockRequest.url = 'http://someurl'
        mockRequest.query = { state: 'whata' }
        const mockResponse = createMock<Response>()
        const next = jest.fn()

        await oAuth2.callbackHandler(mockRequest, mockResponse, next)

        expect(logger.log).toHaveBeenCalledWith(
            'No user details returned by the authentication service, redirecting to login',
        )
        expect(mockResponse.redirect).toHaveBeenCalledWith(AUTH.ROUTE.LOGIN)
    })
})
