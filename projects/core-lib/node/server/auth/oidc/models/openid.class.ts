import { NextFunction, Request, RequestHandler, Response, Router } from 'express'
import {
    Client,
    ClientAuthMethod,
    Issuer,
    ResponseType,
    Strategy,
    TokenSet,
    UserinfoResponse,
    generators,
    custom,
    HttpOptions,
    errors,
} from 'openid-client'
import passport from 'passport'
import { OIDC } from '../oidc.constants'
import { OpenIDMetadata } from './OpenIDMetadata.interface'
import { AUTH } from '../../auth.constants'
import { Strategy as AuthStrategy } from '../../models'
import { AuthOptions } from '../../models'
import { VERIFY_ERROR_MESSAGE_NO_ACCESS_ROLES } from '../../messaging.constants'
import { getLogger, XuiLogger } from '../../../common/util/debug.logger'
import { MySessionData } from '../../models/sessionData.interface'

const OIDC_DISCOVERY_RETRY_DELAY_MS = 250

class SessionRefreshRejected extends Error {}

export class OpenID extends AuthStrategy {
    private readonly retryableDiscoveryErrors = new WeakSet<object>()
    private initializationEpoch = 0
    private readonly pendingProviderCalls = new WeakMap<Client, WeakMap<object, Map<string, Promise<unknown>>>>()

    protected canRetryInitialization = (error: unknown): boolean =>
        typeof error === 'object' && error !== null && this.retryableDiscoveryErrors.has(error)

    protected issuer: Issuer<Client> | undefined
    protected client: Client | undefined

    constructor(
        router: Router = Router({ mergeParams: true }),
        logger: XuiLogger = getLogger('auth:oidc'),
        options: HttpOptions = {},
    ) {
        super(OIDC.STRATEGY_NAME, router, logger)
        this.setHttpOptionsDefaults(options)
    }

    /** Apply the HTTP options supported by openid-client; provider diagnostics are emitted around operations. */
    public setHttpOptionsDefaults = (options: HttpOptions): void => {
        // `retry` is accepted by openid-client at runtime but omitted from its HttpOptions declaration.
        custom.setHttpOptionsDefaults({ retry: 3, timeout: 15000, ...options } as HttpOptions)
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public getOpenIDOptions = (authOptions: AuthOptions, discoveryOptions: any): OpenIDMetadata => {
        return {
            client_id: authOptions.clientID,
            client_secret: authOptions.clientSecret,
            discovery_endpoint: authOptions.discoveryEndpoint,
            issuer_url: discoveryOptions.issuer,
            logout_url: authOptions.logoutURL,
            response_types: authOptions.responseTypes as ResponseType[],
            scope: authOptions.scope,
            sessionKey: authOptions.sessionKey,
            token_endpoint_auth_method: authOptions.tokenEndpointAuthMethod as ClientAuthMethod,
            useRoutes: authOptions.useRoutes,
        }
    }

    /** Share pending work only; settled results never replace the next request's provider check. */
    private async pendingProviderCall<T>(client: Client, req: Request, operation: string, run: () => Promise<T>): Promise<T> {
        const tokens = (req.session as MySessionData)?.passport?.user?.tokenset
        if (!req.sessionStore || !req.sessionID || !tokens?.accessToken || !tokens.refreshToken) return run()
        let stores = this.pendingProviderCalls.get(client)
        if (!stores) { stores = new WeakMap(); this.pendingProviderCalls.set(client, stores) }
        let pending = stores.get(req.sessionStore)
        if (!pending) { pending = new Map(); stores.set(req.sessionStore, pending) }
        const key = JSON.stringify([this.initializationEpoch, req.sessionID, tokens.accessToken, tokens.refreshToken, this.sessionOwner((req.session as MySessionData).passport.user.userinfo), operation])
        const existing = pending.get(key)
        if (existing) return existing as Promise<T>
        const request = Promise.resolve().then(run)
        pending.set(key, request)
        try { return await request } finally { if (pending.get(key) === request) pending.delete(key) }
    }

    private isCurrentIntrospection(response: { active?: unknown; exp?: unknown } | undefined): boolean {
        const expiration = response?.exp
        return response?.active === true && typeof expiration === 'number' && Number.isFinite(expiration) && expiration > Math.floor(Date.now() / 1000)
    }

    private sessionOwner(userinfo: Record<string, unknown> | undefined): string | undefined {
        for (const key of ['uid', 'id', 'sub']) {
            const value = userinfo?.[key]
            if (typeof value === 'string' && value.trim()) return JSON.stringify([key, value])
        }
        return undefined
    }

    /** Re-read before submitting a grant: an earlier request may already have saved rotated tokens. */
    private async refreshStoredSession(client: Client, req: Request, epoch: number): Promise<TokenSet> {
        const user = (req.session as MySessionData).passport.user
        if (!req.sessionStore || !req.sessionID) return client.refresh(user.tokenset.refreshToken)
        const stored = await new Promise<MySessionData | null | undefined>((resolve, reject) => {
            req.sessionStore.get(req.sessionID, (error, session) => error ? reject(error) : resolve(session as MySessionData | null | undefined))
        })
        this.assertCurrentInitialization(epoch)
        const current = stored?.passport?.user
        const owner = this.sessionOwner(user.userinfo)
        if (!current?.userinfo?.roles || this.sessionOwner(current.userinfo) !== owner || !current?.tokenset?.accessToken || !current.tokenset.refreshToken) {
            throw new SessionRefreshRejected('Session is no longer available for this authenticated user')
        }
        const latest = current.tokenset
        if (latest.accessToken === user.tokenset.accessToken && latest.refreshToken === user.tokenset.refreshToken) {
            return client.refresh(user.tokenset.refreshToken)
        }
        // Stored credentials are not an authentication result; validate the newer generation with the provider.
        if (!owner || !client.issuer?.metadata?.introspection_endpoint) throw new SessionRefreshRejected('Changed session credentials require provider validation')
        const validation = await client.introspect(latest.accessToken)
        this.assertCurrentInitialization(epoch)
        if (!this.isCurrentIntrospection(validation) || validation.sub && user.userinfo?.sub && validation.sub !== user.userinfo.sub) {
            throw new SessionRefreshRejected('Changed session credentials are not authenticated')
        }
        return new TokenSet({ access_token: latest.accessToken, refresh_token: latest.refreshToken, id_token: latest.idToken })
    }

    // TODO: this.client should be passed in
    // This function is hard to mock, come back to once we've mocked out easier prod code.
    public keepAliveHandler = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        const path = typeof req.path === 'string' ? req.path : ''
        const recoveryPath = path.replace(/\/+$/, '')
        const isLoginCallback = this.callbackRouteRegistered && req.method === 'GET' && path === AUTH.ROUTE.OAUTH_CALLBACK
        if (recoveryPath === AUTH.ROUTE.LOGIN || recoveryPath === AUTH.ROUTE.LOGOUT || isLoginCallback) {
            return next()
        }

        const reqsession = req.session as MySessionData

        if (!reqsession?.passport?.user) {
            return next()
        }

        if (req.isAuthenticated() && this.getClient()) {
            const userDetails = reqsession.passport.user
            const currentAccessToken = userDetails.tokenset.accessToken
            const client = this.getClient()
            const epoch = this.initializationEpoch
            const canIntrospect = Boolean(client?.issuer?.metadata?.introspection_endpoint)

            if (currentAccessToken) {
                try {
                    let tokenExpiredOrInvalid: boolean

                    if (canIntrospect) {
                        const introspection = await this.pendingProviderCall(client!, req, 'introspection', () => client!.introspect(currentAccessToken))
                        this.assertCurrentInitialization(epoch)
                        tokenExpiredOrInvalid = !this.isCurrentIntrospection(introspection)
                    } else {
                        tokenExpiredOrInvalid = this.isTokenExpired(currentAccessToken)
                    }

                    if (tokenExpiredOrInvalid) {
                        this.logger.log('token expired or inactive')

                        const existingTokens = reqsession.passport.user.tokenset
                        let tokenSet: TokenSet | undefined
                        try {
                            tokenSet = await this.pendingProviderCall(client!, req, 'refresh', () => this.refreshStoredSession(client!, req, epoch))
                            this.assertCurrentInitialization(epoch)
                        } catch (error) {
                            this.assertCurrentInitialization(epoch)
                            if (!(error instanceof SessionRefreshRejected) && (!(error instanceof errors.OPError) || error.error !== 'invalid_grant')) throw error
                            this.logger.info('refresh cannot authenticate the current request')
                            if (req.method === 'GET' && [AUTH.ROUTE.DEFAULT_AUTH_ROUTE, AUTH.ROUTE.KEEPALIVE_ROUTE].includes(recoveryPath)) {
                                res.send(false)
                            } else {
                                res.status(401).send({ status: 401, message: 'Unauthorized' })
                            }
                            return
                        }
                        const refreshedTokens = this.convertTokenSet(tokenSet)
                        if (!refreshedTokens.accessToken) {
                            throw new Error('Token refresh returned no access token')
                        }

                        reqsession.passport.user.tokenset = {
                            accessToken: refreshedTokens.accessToken,
                            refreshToken: refreshedTokens.refreshToken || existingTokens.refreshToken,
                            idToken: refreshedTokens.idToken || existingTokens.idToken,
                        }

                        if (!this.listenerCount(AUTH.EVENT.AUTHENTICATE_SUCCESS)) {
                            this.logger.log(`refresh: no listener count: ${AUTH.EVENT.AUTHENTICATE_SUCCESS}`)
                            return next()
                        } else {
                            req.isRefresh = true
                            this.emit(AUTH.EVENT.AUTHENTICATE_SUCCESS, req, res, next)
                            return
                        }
                    }
                } catch (e) {
                    this.logger.error('refresh error', this.getSafeErrorName(e))
                    return next(e)
                }
            }
        }
        next()
    }

    public discover = async (discoveryEndpoint = this.options.discoveryEndpoint): Promise<Issuer<Client>> => {
        this.logger.info('discovering OIDC issuer')
        let issuer: Issuer<Client>
        try {
            issuer = await this.discoverIssuer(discoveryEndpoint)
        } catch (error) {
            this.logger.warn('OIDC discovery failed; retrying once', this.getSafeErrorName(error))
            await new Promise<void>((resolve) => setTimeout(resolve, OIDC_DISCOVERY_RETRY_DELAY_MS))
            try {
                issuer = await this.discoverIssuer(discoveryEndpoint)
            } catch (retryError) {
                const failure = retryError as { code?: unknown; response?: { statusCode?: unknown } } | null
                const status = failure?.response?.statusCode
                const retryable = ['EAI_AGAIN', 'ENOTFOUND', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT'].includes(String(failure?.code)) ||
                    (typeof status === 'number' && (status === 429 || status >= 500 && status <= 599)) ||
                    (retryError instanceof errors.RPError && /^outgoing request timed out after \d+ms$/.test(retryError.message))
                if (retryable && typeof retryError === 'object' && retryError !== null) this.retryableDiscoveryErrors.add(retryError)
                this.logger.error('OIDC discovery failed after one retry', this.getSafeErrorName(retryError))
                throw retryError
            }
        }

        const metadata = issuer.metadata
        this.logger.log('OIDC discovery metadata received')

        return this.newIssuer(metadata)
    }

    public initialiseStrategy = async (authOptions: AuthOptions): Promise<void> => {
        this.logger.log('initialiseStrategy start')
        const pending = this.createNewStrategy(authOptions)
        const epoch = this.initializationEpoch
        const strategy = await pending
        this.assertCurrentInitialization(epoch)
        this.useStrategy(this.strategyName, strategy)
        this.logger.log('initialiseStrategy end')
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public convertTokenSet = (tokenset: TokenSet | undefined): any => {
        return {
            accessToken: tokenset?.access_token,
            refreshToken: tokenset?.refresh_token,
            idToken: tokenset?.id_token,
        }
    }

    public verify = (
        tokenset: TokenSet,
        userinfo: UserinfoResponse,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
        done: (err: any, user?: any, message?: any) => void,
    ): void => {
        if (!userinfo?.roles) {
            this.logger.warn(VERIFY_ERROR_MESSAGE_NO_ACCESS_ROLES)
            return done(null, false, { message: VERIFY_ERROR_MESSAGE_NO_ACCESS_ROLES })
        }
        this.logger.info('OIDC user verification succeeded')

        return done(null, { tokenset: this.convertTokenSet(tokenset), userinfo })
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public discoverIssuer = async (discoveryEndpoint = this.options.discoveryEndpoint): Promise<any> => {
        return await Issuer.discover(`${discoveryEndpoint}`)
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public newIssuer = (metadata: any): Issuer<Client> => {
        this.logger.log('newIssuer')
        return new Issuer(metadata)
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public useStrategy = (strategyName: string, strategy: Strategy<any, any>): void => {
        passport.use(strategyName, strategy)
    }

    // TODO: Don't throw errors from inside functions as it's side effecting,
    // get the function to return and throw the error in the caller function.
    // Why? - this makes the function more pure, and allows it to be easily testable.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public createNewStrategy = async (authOptions: AuthOptions): Promise<Strategy<any, any>> => {
        const epoch = ++this.initializationEpoch
        const issuer = await this.discover(authOptions.discoveryEndpoint)
        this.assertCurrentInitialization(epoch)
        if (!issuer) throw new Error('auto discovery failed')
        const options = this.getOpenIDOptions(authOptions, issuer)
        this.logger.log('OIDC strategy configuration applied')
        const client = this.getClientFromIssuer(issuer, options)
        if (!client) throw new Error('client not initialised')
        const strategy = this.getNewStrategy(options, client)
        this.assertCurrentInitialization(epoch)
        this.issuer = issuer
        this.client = client
        return strategy
    }

    private assertCurrentInitialization = (epoch: number): void => {
        if (epoch !== this.initializationEpoch) throw new Error('Authentication initialization was superseded')
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public getNewStrategy = (options: OpenIDMetadata, client: Client): Strategy<any, Client> => {
        return new Strategy(
            {
                client,
                params: {
                    prompt: OIDC.PROMPT,
                    scope: options.scope,
                },
                sessionKey: options.sessionKey,
            },
            this.verify,
        )
    }

    public getClientFromIssuer = (issuer: Issuer<Client>, options: OpenIDMetadata): Client | undefined => {
        return new issuer.Client(options)
    }

    public getClient = (): Client | undefined => {
        return this.client
    }

    /**
     * The login route handler, will attempt to setup security state and nonce param and redirect user if not authenticated
     * @param req Request
     * @param res Response
     * @param next NextFunction
     */
    public loginHandler = async (req: Request, res: Response, next: NextFunction): Promise<RequestHandler> => {
        this.logger.log('OIDC loginHandler Hit')

        const nonce = generators.nonce()
        const state = generators.state()
        const reqsession = req.session as MySessionData

        const promise = new Promise<boolean>((resolve, reject) => {
            if (req.session && this.options?.sessionKey) {
                reqsession[this.options?.sessionKey] = { state }
                this.logger.log('saving state in session')
                req.session.save((error) => {
                    if (error) {
                        reject(error)
                        return
                    }
                    this.logger.log('state saved in session')
                    resolve(true)
                })
            } else {
                this.logger.warn('no session in request, state not saved')
                resolve(false)
            }
        })

        try {
            this.logger.log('waiting for session state to be saved')
            await promise
            this.logger.log('calling passport authenticate')
            const loginHint = this.getLoginHint(req)
            return passport.authenticate(
                this.strategyName,
                {
                    redirect_uri: reqsession?.callbackURL,
                    nonce,
                    state,
                    ...(loginHint ? { login_hint: loginHint } : {}),
                    keepSessionInfo: false,
                    failureMessage: true,
                // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
                } as any,
                // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
                (error: any, user: any, info: any) => {
                    this.logger.log('passport authenticate')

                    if (error) {
                        this.logger.error('loginHandler error', this.getSafeErrorName(error))
                        return next(new Error('Authentication service error'))
                    }
                    if (info) {
                        this.logger.info('loginHandler returned info')
                    }
                    if (user) {
                        const message = 'loginHandler User details returned by passport authenticate'
                        this.logger.log(message)
                    }
                    if (!user) {
                        const message = 'loginHandler no User details returned by passport authenticate'
                        this.logger.log(message)
                        return next(new Error('No user details returned by the authentication service'))
                    }
                },
            )(req, res, next)
        } catch (error) {
            this.logger.error('OIDC login handler failed', this.getSafeErrorName(error))
            throw new Error('OIDC login handler failed')
        }
    }
}

export const oidc = new OpenID()
