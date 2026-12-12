import * as events from 'events'
import { CookieOptions, NextFunction, Request, RequestHandler, Response, Router } from 'express'
import passport from 'passport'
import { AUTH } from '../auth.constants'
import { arrayPatternMatch } from '../../../util/arrayPatternMatch'
import { http } from '../../common/http'
import { XuiLogger, getLogger } from '../../common/util/debug.logger'
import { AuthOptions } from './authOptions.interface'
import Joi from 'joi'
import * as URL from 'url'
import { generators } from 'openid-client'
import csrf from '@dr.pogodin/csurf'
import { MySessionData } from './sessionData.interface'
import { jwtDecode } from 'jwt-decode'

export abstract class Strategy extends events.EventEmitter {
    protected static readonly REDACTED_LOG_VALUE = '[REDACTED]'
    private static readonly SENSITIVE_LOG_KEY_PATTERN = /(clientSecret|client_secret|password|token|authorization)/i

    public readonly strategyName: string

    protected readonly router: Router

    protected callbackRouteRegistered = false

    protected readonly logger: XuiLogger

    protected options: AuthOptions = {
        authorizationURL: '',
        tokenURL: '',
        clientID: '',
        clientSecret: '',
        callbackURL: '',
        scope: '',
        logoutURL: '',
        useRoutes: true,
        sessionKey: '',
        //openID options
        discoveryEndpoint: '',
        issuerURL: '',
        responseTypes: [''],
        tokenEndpointAuthMethod: '',
        allowRolesRegex: '.',
        useCSRF: true,
        routeCredential: undefined,
        serviceOverride: false,
    }

    private strategyInitialization: Promise<{ failed: false } | { failed: true; error: unknown }> = Promise.resolve({ failed: false })

    private static readonly INITIALIZATION_RETRY_COOLDOWN_MS = 1000

    private initializationRetryAfter = 0

    protected constructor(strategyName: string, router: Router, logger: XuiLogger = getLogger('auth:strategy')) {
        super()
        this.strategyName = strategyName
        this.router = router
        this.logger = logger
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public validateOptions(options: any): boolean {
        const schema = Joi.object({
            authorizationURL: Joi.string().required(),
            tokenURL: Joi.string().required(),
            clientID: Joi.string().required(),
            clientSecret: Joi.string().required(),
            callbackURL: Joi.string().required(),
            discoveryEndpoint: Joi.string(),
            issuerURL: Joi.string(),
            logoutURL: Joi.string().required(),
            scope: Joi.string().required(),
            scopeSeparator: Joi.any(),
            sessionKey: Joi.any(),
            useRoutes: Joi.bool(),
            skipUserProfile: Joi.any(),
            responseTypes: Joi.array(),
            tokenEndpointAuthMethod: Joi.string(),
            pkce: Joi.any(),
            proxy: Joi.any(),
            store: Joi.any(),
            state: Joi.any(),
            customHeaders: Joi.any(),
            allowRolesRegex: Joi.string(),
            useCSRF: Joi.bool(),
            serviceOverride: Joi.bool(),
            routeCredential: Joi.any(),
            ssoLogoutURL: Joi.string(),
        })
        const { error } = schema.validate(options)
        if (error) {
            throw error
        }
        return true
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- retain the legacy protected JSON replacer signature for existing Strategy subclasses; default diagnostics never serialize caller values.
    protected redactingLogReplacer = (key: string, value: any): any => {
        if (key && Strategy.SENSITIVE_LOG_KEY_PATTERN.test(key)) {
            return Strategy.REDACTED_LOG_VALUE
        }
        return value
    }

    protected getSafeErrorName = (error: unknown): string => error instanceof Error ? error.name : 'Unknown error'

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public initialiseStrategy = async (options: any): Promise<void> => {
        this.options = options
        this.logger.log('authentication strategy initializing')
    }

    protected canRetryInitialization: (error: unknown) => boolean = () => false

    private startStrategyInitialization = (): void => {
        const configuredOptions = this.options
        this.strategyInitialization = this.initialiseStrategy(configuredOptions).then(
            () => ({ failed: false as const }),
            (error: unknown) => {
                if (this.options === configuredOptions) this.initializationRetryAfter = Date.now() + Strategy.INITIALIZATION_RETRY_COOLDOWN_MS
                return { failed: true as const, error }
            },
        )
    }

    public waitUntilReady = async (): Promise<void> => {
        const observed = this.strategyInitialization
        let result = await observed
        if (result.failed) {
            if (this.strategyInitialization !== observed) {
                result = await this.strategyInitialization
            } else if (this.canRetryInitialization(result.error) && Date.now() >= this.initializationRetryAfter) {
                this.startStrategyInitialization()
                result = await this.strategyInitialization
            }
        }
        if (result.failed) throw result.error
    }

    private saveStateInSession(reqSession: MySessionData, state?: string): { promise: Promise<boolean>, state: string } {
        if (!state) {
            state = generators.state()
            this.logger.log('state not found, generating state')
        }
        const p = new Promise<boolean>((resolve, reject) => {
            if (reqSession && this.options?.sessionKey) {
                // add the state to the current session object, this will then contain both nonce and state
                reqSession[this.options?.sessionKey] = { ...reqSession[this.options.sessionKey], state }
                this.logger.log('saving state in session')
                reqSession.save((error) => {
                    if (error) {
                        reject(error)
                        return
                    }
                    this.logger.log('state saved in session')
                    resolve(true)
                })
            } else {
                this.logger.log('sessionKey not available state not saved')
                resolve(false)
            }
        })
        return { promise: p, state: state}
    }

    protected getLoginHint(req: Request): string | undefined {
        return typeof req.query?.login_hint === 'string' ? req.query.login_hint : undefined
    }

    /**
     * The login route handler will attempt to setup security state param and redirect user if not authenticated
     * @param req Request
     * @param res Response
     * @param next NextFunction
     */
    public loginHandler = async (req: Request, res: Response, next: NextFunction): Promise<RequestHandler | void> => {
        this.logger.log('Base loginHandler Hit')
        const reqSession = req.session as MySessionData
        const { promise, state } = this.saveStateInSession(reqSession)
        try {
            await promise
        } catch (error) {
            this.logger.error('session state persistence failed', this.getSafeErrorName(error), this.strategyName)
            next(new Error('Authentication service error'))
            return
        }
        try {
            this.logger.log('calling passport authenticate')
            const loginHint = this.getLoginHint(req)
            return passport.authenticate(
                this.strategyName,
                {
                    redirect_uri: reqSession?.callbackURL,
                    state,
                    ...(loginHint ? { login_hint: loginHint } : {}),
                    keepSessionInfo: false,
                // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
                } as any,
                // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
                (error: any, user: any, info: any) => {
                    if (error) {
                        this.logger.error('passport authenticate error', this.getSafeErrorName(error))
                        return next(new Error('Authentication service error'))
                    }
                    if (info) {
                        this.logger.info('passport authenticate returned info')
                    }
                    if (!user) {
                        const message = 'No user details returned by the authentication service, redirecting to login'
                        this.logger.log(message)
                        return next(new Error('No user details returned by the authentication service'))
                    } else {
                        this.logger.log('User details returned by passport.authenticate')
                    }
                },
            )(req, res, next)
        } catch (error) {
                        this.logger.error('Exception in passport.authenticate', this.getSafeErrorName(error), this.strategyName)
            next(error)
        }
    }

   public setCallbackURL = (req: Request, _res: Response, next: NextFunction): void => {
        const reqSession = req.session as MySessionData

        // Always ensure callbackURL is set to a non-empty string
        const hasValidSessionCallback =
            typeof reqSession.callbackURL === 'string' &&
            reqSession.callbackURL.trim().length > 0

        const hasValidOptionCallback =
            typeof this.options.callbackURL === 'string' &&
            this.options.callbackURL.trim().length > 0

        if (!hasValidSessionCallback) {
            const pathname = hasValidOptionCallback ? this.options.callbackURL.trim() : req.originalUrl

            reqSession.callbackURL = URL.format({
                protocol: req.protocol,
                host: req.get('host'),
                pathname,
            })
        }

        this.logger.log('callback URL configured')

        if (this.options.sessionKey) {
            const sessionKey = this.options.sessionKey
            this.logger.log('session key configured')
            this.logger.log('session state available: ' + Boolean(reqSession[sessionKey]?.state))
        } else {
            this.logger.log('sessionKey not set')
        }

        next()
    }

    public logout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        const reqSession = req.session as MySessionData

        try {
            this.logger.log('logout start')
            const tokens = reqSession?.passport?.user?.tokenset
            const { accessToken, refreshToken, idToken } = tokens || {}
            const auth = this.getAuthorization(this.options.clientID, this.options.clientSecret)
            const revocationTokens = [accessToken, refreshToken].filter((token): token is string => Boolean(token))

            await Promise.all(revocationTokens.map(async (token) => {
                try {
                    await http.delete(this.urlFromToken(this.options.logoutURL, token), {
                        headers: { Authorization: auth },
                        timeout: 5000,
                    })
                } catch (error) {
                    // Remote revocation is best effort; local session cleanup is the logout guarantee.
                    this.logger.error('remote token revocation failed during logout', this.getSafeErrorName(error))
                }
            }))

            let passportLogoutError: unknown
            try {
                await new Promise<void>((resolve) => {
                    req.logout({ keepSessionInfo: false }, (error) => {
                        passportLogoutError = error
                        resolve()
                    })
                })
            } catch (error) {
                passportLogoutError = error
            }

            try {
                await this.destroySession(req)
            } catch (error) {
                this.logger.error('session destruction failed during logout', this.getSafeErrorName(error))
                return next(error)
            }

            if (passportLogoutError) {
                this.logger.error('logout callback error', this.getSafeErrorName(passportLogoutError))
                return next(passportLogoutError)
            }

            if (req.query.noredirect) {
                res.status(200).send({ message: 'You have been logged out!' })
                return
            }
            const redirectUrl = URL.format({ protocol: req.protocol, host: req.get('host') })
            const finalSSOLogoutUrl = this.getSSOLogoutUrl(redirectUrl, idToken)
            const redirect = finalSSOLogoutUrl ? finalSSOLogoutUrl : AUTH.ROUTE.LOGIN
            this.logger.log('redirecting to logout target')
            res.redirect(redirect)
        } catch (e) {
            this.logger.error('logout error', this.getSafeErrorName(e))
            next(e)
        }
        this.logger.log('logout end')
    }

    public getSSOLogoutUrl = (redirectUrl: string, idToken?: string): string | undefined => {
        if (!this.options.ssoLogoutURL || !idToken) {
            return undefined
        }

        const params = new URLSearchParams({
            id_token_hint: idToken,
            post_logout_redirect_uri: redirectUrl,
        })

        return `${this.options.ssoLogoutURL}?${params.toString()}`
    }

    public authRouteHandler = (req: Request, res: Response): Response => {
        return res.send(req.isAuthenticated())
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public destroySession = async (req: Request): Promise<any> => {
        if (!req.session) {
            return true
        }
        return new Promise((resolve, reject) => {
            req.session?.destroy((err) => {
                if (err) {
                    reject(err)
                }
                this.logger.log('session destroyed')
                resolve(true)
            })
        })
    }

    public accessDenied = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        req.logout({ keepSessionInfo: false }, async (err) => {
            if (err) {
                this.logger.error('access denied logout error', this.getSafeErrorName(err))
                return next(err)
            }
            try {
                await this.destroySession(req)
                res.redirect(AUTH.ROUTE.ACCESS_DENIED)
            } catch (error) {
                next(error)
            }
        })
    }

    public keepAliveHandler = (_req: Request, _res: Response, next: NextFunction): void | Promise<void> => {
        next()
    }

    public configure = (options: AuthOptions): RequestHandler => {
        const configuredOptions = { ...this.options, ...options }
        this.validateOptions(configuredOptions)
        this.options = configuredOptions

        this.serializeUser()
        this.deserializeUser()
        this.startStrategyInitialization()
        // Proxy trust is configured by the consuming application.
        this.initializeTrustProxy()
        this.initializePassport()
        this.initializeSession()
        this.initializeKeepAlive()
        this.initialiseCSRF()

        if (options.useRoutes) {
            this.router.get(AUTH.ROUTE.DEFAULT_AUTH_ROUTE, this.authRouteHandler)
            this.router.get(AUTH.ROUTE.KEEPALIVE_ROUTE, this.authRouteHandler)
            this.router.get(AUTH.ROUTE.LOGIN, this.setCallbackURL, this.loginHandler)
            this.router.get(AUTH.ROUTE.OAUTH_CALLBACK, this.callbackHandler)
            this.callbackRouteRegistered = true
            this.router.get(AUTH.ROUTE.LOGOUT, this.logout)
        }
        this.addHeaders()
        this.emit(`${this.strategyName}.bootstrap.success`)
        return this.router
    }

    public callbackHandler = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        this.logger.log('in callbackHandler')
        const reqSession = req.session as MySessionData
        const qstate = typeof req.query.state == 'string' ? req.query.state : undefined
        const INVALID_STATE_ERROR = 'Invalid authorization request state.'
        if (!qstate) {
            this.logger.log('Missing callback state in authorization response, rejecting request')
            res.locals = res.locals || {}
            res.locals.message = INVALID_STATE_ERROR
            this.emit(AUTH.EVENT.AUTHENTICATE_FAILURE, req, res, next)
            res.redirect(AUTH.ROUTE.EXPIRED_LOGIN_LINK)
            return
        }
        if (this.options.sessionKey) {
            const sessionKey = this.options.sessionKey
            this.logger.log('session key configured')
            this.logger.log('session state available: ' + Boolean(reqSession[sessionKey]?.state))
        } else {
            this.logger.log('sessionKey not set')
        }
        const LOGIN_BOOKMARK_ERROR = 'LoginBookmarkUsed :'
        const emitAuthenticationFailure = (logMessages: string[]): void => {
            this.logger.log(`inside emitAuthenticationFailure, message count ${logMessages.length}`)
            if (!logMessages.length) return
            res.locals.message = logMessages.join('\n')
            this.emit(AUTH.EVENT.AUTHENTICATE_FAILURE, req, res, next)
        }

        const redirectWithFailure = (errorMessages: string[], INVALID_STATE_ERROR: string, uri: string) => {
            errorMessages.push(INVALID_STATE_ERROR)
            emitAuthenticationFailure(errorMessages)
            return res.redirect(uri)
        }
        this.logger.log(`calling passport authenticate with ${this.strategyName} strategy`)
        passport.authenticate(
            this.strategyName,
            {
                redirect_uri: reqSession?.callbackURL,
                keepSessionInfo: false,
                failureMessage: true,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
            } as any,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
            (error: any, user: any, info: any) => {
                if (info) {
                    this.logger.log('in passport authenticate callback received info')
                }
                let errorMessages: string[] = []
                if (this.options?.sessionKey) {
                    const sessState = reqSession[this.options.sessionKey]?.state
                    this.logger.log(`in passport authenticate callback, strategy ${this.strategyName}, session state available: ${Boolean(sessState)}`)
                }
                if (error) {
                    this.logger.log(`in passport authenticate error: ${this.getSafeErrorName(error)}`)
                    switch (error.name) {
                        case 'TimeoutError':
                            const timeout = error.gotOptions?.gotTimeout?.request
                            const timeoutErrorMessage = typeof timeout === 'number'
                                ? `Timeout awaiting authentication service for ${timeout}ms`
                                : 'Authentication service timed out'
                            errorMessages.push(timeoutErrorMessage)
                            this.logger.error(this.getSafeErrorName(error))
                            break
                        default:
                            errorMessages.push('Authentication service error')
                            this.logger.error(this.getSafeErrorName(error))
                            break
                    }
                }
                if (!user) {
                    const MISMATCH_NONCE = 'nonce mismatch'
                    const MISMATCH_STATE = 'state mismatch'
                    const infoMessage = typeof info?.message === 'string' ? info.message : ''
                    const errorMessage = typeof error?.message === 'string' ? error.message : ''
                    if (info?.message === INVALID_STATE_ERROR) {
                        if (!qstate) { // if state is not in query, then we can ignore
                            this.logger.log('Invalid state error, redirecting to default')
                            return res.redirect(AUTH.ROUTE.DEFAULT_REDIRECT)
                        } else {
                            errorMessages.push(LOGIN_BOOKMARK_ERROR)
                            return redirectWithFailure(errorMessages, INVALID_STATE_ERROR, AUTH.ROUTE.EXPIRED_LOGIN_LINK)
                        }
                    } else if (infoMessage.includes(MISMATCH_NONCE) || infoMessage.includes(MISMATCH_STATE)) {
                        errorMessages.push(LOGIN_BOOKMARK_ERROR)
                        return redirectWithFailure(errorMessages, info.message, AUTH.ROUTE.EXPIRED_LOGIN_LINK)
                    } else if (
                        errorMessage.includes('did not find expected authorization request details in session')
                    ) {
                        errorMessages = [LOGIN_BOOKMARK_ERROR]
                        return redirectWithFailure(errorMessages, error.message, AUTH.ROUTE.EXPIRED_LOGIN_LINK)
                    } else {
                        const message = 'No user details returned by the authentication service, redirecting to login'
                        this.logger.log(message)
                        return redirectWithFailure(errorMessages, message, AUTH.ROUTE.LOGIN)
                    }
                } else {
                    this.logger.log('User details returned by passport.authenticate')
                }
                emitAuthenticationFailure(errorMessages)
                this.verifyLogin(req, user, next, res)
            },
        )(req, res, next)
    }

    public isTokenExpired = (token: string): boolean => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
        const jwtData = jwtDecode<any>(token)
        return this.jwTokenExpired(jwtData)
    }

    public authenticate = (
        req: Request,
        _res: Response,
        next: NextFunction,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    ): void | Response<any, Record<string, any>> => {
        if (req.isUnauthenticated() || !req?.session?.passport?.user?.userinfo) {
            this.logger.log('unauthenticated')
            return _res.status(401).send({ message: 'Unauthorized' })
        }
        next()
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public makeAuthorization = (passport: any) => `Bearer ${passport.user.tokenset.accessToken}`

    public setHeaders = async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
        const reqSession = req.session as MySessionData

        if (reqSession?.passport?.user) {
            if (this.isRouteCredentialNeeded(req.path, this.options)) {
                await this.setCredentialToken(req)
            } else {
                req.headers['user-roles'] = reqSession.passport.user.userinfo.roles.join()
                req.headers.Authorization = this.makeAuthorization(reqSession.passport)
            }
        } else if (this.isRouteCredentialNeeded(req.path, this.options)) {
            await this.setCredentialToken(req)
        }
        next()
    }

    public isRouteCredentialNeeded = (url: string, options: AuthOptions): boolean | undefined => {
        return options.routeCredential && options.routeCredential.routes && options.routeCredential.routes.includes(url)
    }

    public setCredentialToken = async (req: Request) => {
        let routeCredentialToken
        const cachedToken = req.app.get('routeCredentialToken')
        if (cachedToken && cachedToken.access_token && !this.isTokenExpired(cachedToken.access_token)) {
            routeCredentialToken = cachedToken
        } else {
            routeCredentialToken = await this.generateToken()
            req.app.set('routeCredentialToken', routeCredentialToken)
        }
        if (routeCredentialToken && routeCredentialToken.access_token) {
            req.headers.Authorization = `Bearer ${routeCredentialToken.access_token}`
        }
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public generateToken = async (): Promise<any | undefined> => {
        const url = this.getUrlFromOptions(this.options)
        try {
            const axiosConfig = {
                timeout: 15000,
                headers: { 'content-type': 'application/x-www-form-urlencoded' },
            }

            const body = this.getRequestBody(this.options)
            const response = await http.post(url, body, axiosConfig)
            return response.data
        } catch (error) {
            this.logger.error('error generating authentication token', this.getSafeErrorName(error))
        }
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public verifyLogin = (req: Request, user: any, next: NextFunction, res: Response): void => {
        req.logIn(user, (err) => {
            const roles = user.userinfo.roles
            if (err) {
                this.logger.error('verifyLogin error', this.getSafeErrorName(err))
                return next(err)
            }
            const allowRolesRegex = this.options.allowRolesRegex
            if (allowRolesRegex && !arrayPatternMatch(roles, allowRolesRegex)) {
                this.logger.info('User has no application access')
                this.logger.error(
                    `User has no application access, as they do not have a role that matches ${allowRolesRegex}.`,
                )
                this.emit(AUTH.EVENT.AUTHENTICATE_ACCESS_DENIED, req, res, next, {
                    allowRolesRegex,
                    roles,
                    userinfo: user.userinfo,
                })
                return this.accessDenied(req, res, next)
            }
            if (!this.listenerCount(AUTH.EVENT.AUTHENTICATE_SUCCESS)) {
                this.logger.log(`redirecting, no listener count: ${AUTH.EVENT.AUTHENTICATE_SUCCESS}`)
                res.redirect(AUTH.ROUTE.DEFAULT_REDIRECT)
            } else {
                req.isRefresh = false
                this.emit(AUTH.EVENT.AUTHENTICATE_SUCCESS, req, res, next)
            }
        })
    }

    public initializePassport = (): void => {
        this.router.use(passport.initialize())
    }

    public initializeSession = (): void => {
        this.router.use(passport.session())
    }

    public initializeKeepAlive = (): void => {
        this.router.use(this.keepAliveHandler)
    }

    public initializeTrustProxy = (): void => {
        // Retain the public hook without overriding the consuming application's security policy.
    }

    /**
     * helper method to store csrf token into session
     */
    public initialiseCSRF = (): void => {
        if (this.options.useCSRF) {
            this.logger.log('initialising CSRF middleware')

            const csrfProtection = csrf({
                value: this.getCSRFValue,
            })
            // cookie options added via EXUI-986, fortify issues
            const cookieOptions: CookieOptions = {
                sameSite: 'strict',
                secure: true,
            }
            this.router.use(csrfProtection, (req, res, next) => {
                res.cookie('XSRF-TOKEN', req.csrfToken(), cookieOptions)
                next()
            })
        }
    }

    /** Read submitted CSRF tokens from request bodies or headers; the XSRF cookie is client-side token material only. */
    public getCSRFValue = (req: Request): string => {
        return (
            (req.body && req.body._csrf) ||
            req.headers['csrf-token'] ||
            req.headers['xsrf-token'] ||
            req.headers['x-csrf-token'] ||
            req.headers['x-xsrf-token'] ||
            ''
        )
    }

    public addHeaders = (): void => {
        this.router.use(this.setHeaders)
    }

    public serializeUser = (): void => {
        passport.serializeUser((user, done) => {
            this.logger.log(`${this.strategyName} serializeUser`)
            this.emitIfListenersExist(AUTH.EVENT.SERIALIZE_USER, user, done)
        })
    }

    public deserializeUser = (): void => {
        passport.deserializeUser((id, done) => {
            this.emitIfListenersExist(AUTH.EVENT.DESERIALIZE_USER, id, done)
        })
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public jwTokenExpired = (jwtData: any): boolean => {
        const expires = new Date(jwtData.exp * 1000).getTime()
        const now = new Date().getTime()
        return expires < now
    }

    /**
     * Get session URL
     * @return {string}
     */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public urlFromToken = (url: string | undefined, token: any): string => {
        return `${url}/session/${token}`
    }

    /**
     * Get authorization from ClientID and secret
     * @return {string}
     */
    public getAuthorization = (clientID: string, clientSecret: string, encoding: BufferEncoding = 'base64'): string => {
        return `Basic ${Buffer.from(`${clientID}:${clientSecret}`).toString(encoding)}`
    }

    /**
     * Get all the events that this strategy emits
     * @return {string[]} - ['auth.authenticate.success']
     */
    public getEvents = (): string[] => {
        return Object.values<string>(AUTH.EVENT)
    }

    /**
     * emit Events if any subscriptions available
     */
    public emitIfListenersExist = (
        eventName: string,
        eventObject: unknown,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
        done: (err: any, id?: any) => void,
    ): void => {
        if (!this.listenerCount(eventName)) {
            done(null, eventObject)
        } else {
            this.emit(eventName, eventObject, done)
        }
    }

    public getRequestBody = (options: AuthOptions): string => {
        if (options.routeCredential) {
            return new URLSearchParams({
                grant_type: 'password',
                password: options.routeCredential.password,
                username: options.routeCredential.userName,
                scope: options.routeCredential.scope,
                client_id: options.clientID,
                client_secret: options.clientSecret,
            }).toString()
        }
        const msg = 'options.routeCredential missing values'
        throw new Error(msg)
    }

    public getUrlFromOptions = (options: AuthOptions): string => {
        if (options.routeCredential) {
            return `${options.logoutURL}/o/token`
        }
        const msg = 'missing routeCredential in options'
        this.logger.error('msg')
        throw new Error(msg)
    }
}
