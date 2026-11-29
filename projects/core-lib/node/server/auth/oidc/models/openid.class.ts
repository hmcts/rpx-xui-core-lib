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

export class OpenID extends AuthStrategy {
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

    /**
     * Helper function to customise GOT defaults and hooks to provide debug information
     * @param options
     */
    /* istanbul ignore next */
    public setHttpOptionsDefaults = (options: HttpOptions): void => {
        const defaults = {
            timeout: 15000,
            hooks: {
                beforeRequest: [
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
                    (options: any) => {
                        this.logger.log('--> %s', options.method.toUpperCase())
                    },
                ],
                afterResponse: [
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
                    (response: any) => {
                        this.logger.log('<-- %i FROM %s', response.statusCode, response.request.gotOptions.method.toUpperCase())
                        return response
                    },
                ],
            },
        }
        const httpOptions = { ...defaults, ...options } as HttpOptions
        custom.setHttpOptionsDefaults(httpOptions)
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

    // TODO: this.client should be passed in
    // This function is hard to mock, come back to once we've mocked out easier prod code.
    /* istanbul ignore next */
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
            const canIntrospect = Boolean(client?.issuer?.metadata?.introspection_endpoint)

            if (currentAccessToken) {
                try {
                    let tokenExpiredOrInvalid = this.isTokenExpired(currentAccessToken)

                    if (canIntrospect) {
                        const now = Math.floor(Date.now() / 1000)
                        const introspection = await client?.introspect(currentAccessToken)
                        tokenExpiredOrInvalid = !introspection?.active || !introspection?.exp || introspection.exp <= now
                    }

                    if (tokenExpiredOrInvalid) {
                        this.logger.log('token expired or inactive')

                        const existingTokens = reqsession.passport.user.tokenset
                        const tokenSet: TokenSet | undefined = await client?.refresh(existingTokens.refreshToken)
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

    public discover = async (): Promise<Issuer<Client>> => {
        this.logger.info('discovering OIDC issuer')
        let issuer: Issuer<Client>
        try {
            issuer = await this.discoverIssuer()
        } catch (error) {
            this.logger.warn('OIDC discovery failed; retrying once', this.getSafeErrorName(error))
            await new Promise<void>((resolve) => setTimeout(resolve, OIDC_DISCOVERY_RETRY_DELAY_MS))
            try {
                issuer = await this.discoverIssuer()
            } catch (retryError) {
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
        const strategy = await this.createNewStrategy(authOptions)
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
    public discoverIssuer = async (): Promise<any> => {
        return await Issuer.discover(`${this.options.discoveryEndpoint}`)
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
    /* istanbul ignore next */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- preserve the migrated Node Lib public callback or provider contract until a separately versioned type change.
    public createNewStrategy = async (authOptions: AuthOptions): Promise<Strategy<any, any>> => {
        this.issuer = await this.discover()
        if (!this.issuer) {
            throw new Error('auto discovery failed')
        }
        const options = this.getOpenIDOptions(authOptions, this.issuer)
        this.logger.log('OIDC strategy configuration applied')
        this.client = this.getClientFromIssuer(this.issuer, options)
        if (!this.client) {
            throw new Error('client not initialised')
        }
        return this.getNewStrategy(options, this.client)
    }
    /* istanbul ignore next */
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
    /* istanbul ignore next */
    public loginHandler = async (req: Request, res: Response, next: NextFunction): Promise<RequestHandler> => {
        this.logger.log('OIDC loginHandler Hit')

        const nonce = generators.nonce()
        const state = generators.state()
        const reqsession = req.session as MySessionData

        const promise = new Promise((resolve) => {
            if (req.session && this.options?.sessionKey) {
                reqsession[this.options?.sessionKey] = { state }
                this.logger.log('saving state in session')
                req.session.save(() => {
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
                    /* istanbul ignore next */
                    if (info) {
                        this.logger.info('loginHandler returned info')
                    }
                    /* istanbul ignore next */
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
