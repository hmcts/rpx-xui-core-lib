import { Request, Response } from 'express'
import * as otplib from 'otplib'
import { http } from '../../common/http'
import { s2s, S2SAuth } from './s2s.class'
import { S2S } from './s2s.constants'
import { S2SConfig } from './s2sConfig.interface'

const decodeMock = jest.fn(() => Buffer.from('1234567890'))

jest.mock('otplib', () => ({
    ScureBase32Plugin: jest.fn().mockImplementation(() => ({
        decode: decodeMock,
    })),
    createGuardrails: jest.fn((config) => config),
    generate: jest.fn(),
}))

describe('S2SAuth', () => {
    let s2sAuth: S2SAuth
    let post: jest.SpyInstance
    const s2sConfig = {
        microservice: 'rpx_xui',
        s2sEndpointUrl: 'http://s2s.local',
        s2sSecret: 'topSecret',
    } as S2SConfig
    const postS2SResponse = {
        data: 'eyJhbGciOiJub25lIn0.eyJleHAiOjQxMDAwMDAwMDB9.signature',
    }
    const oneTimePassword = 'password'
    beforeEach(() => {
        jest.clearAllMocks()
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- keep this inherited provider fixture shape; contract-specific tests constrain the runtime behavior.
        post = jest.spyOn(http, 'post').mockResolvedValue(postS2SResponse as any)
        s2sAuth = new S2SAuth()
        s2sAuth.configure(s2sConfig, {})
        ;(otplib.generate as jest.MockedFunction<typeof otplib.generate>).mockResolvedValue(oneTimePassword)

        // Clear the S2S token cache of any existing token for the microservice
        s2sAuth.deleteCachedToken()
    })

    it('forwards an empty lease response as an error instead of hanging the request', async () => {
        post.mockResolvedValue({ data: '' })
        const next = jest.fn()
        await s2sAuth.s2sHandler({ headers: {} } as Request, {} as Response, next)
        expect(next).toHaveBeenCalledTimes(1)
        expect(next.mock.calls[0][0]).toBeInstanceOf(Error)
    })

    it('shares one pending lease across concurrent cache misses and retries after failure', async () => {
        let rejectLease!: (error: Error) => void
        post.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectLease = reject }))
        const requests = Array.from({ length: 10 }, () => s2sAuth.serviceTokenGenerator())
        await new Promise<void>((resolve) => setImmediate(resolve))
        expect(post).toHaveBeenCalledTimes(1)
        const failure = new Error('synthetic lease unavailable')
        rejectLease(failure)
        const results = await Promise.allSettled(requests)
        expect(results.every((result) => result.status === 'rejected' && result.reason === failure)).toBe(true)
        expect(await s2sAuth.serviceTokenGenerator()).toBe(postS2SResponse.data)
        expect(post).toHaveBeenCalledTimes(2)
    })

    it('renews a cached token before the final minute of validity', async () => {
        await s2sAuth.serviceTokenGenerator()
        s2sAuth.getToken().expiresAt = Math.floor(Date.now() / 1000) + 30
        await s2sAuth.serviceTokenGenerator()
        expect(post).toHaveBeenCalledTimes(2)
    })

    it('rejects an old pending lease after reconfiguration without replacing the new cache or attaching old credentials', async () => {
        let releaseOldLease!: (value: { data: string }) => void
        post.mockImplementationOnce(() => new Promise((resolve) => { releaseOldLease = resolve }))
        const request = { headers: {} } as Request
        const next = jest.fn()
        const oldRequest = s2sAuth.s2sHandler(request, {} as Response, next)
        await new Promise<void>((resolve) => setImmediate(resolve))
        const newToken = 'eyJhbGciOiJub25lIn0.eyJleHAiOjQxMDAwMDAwMDF9.signature'
        post.mockResolvedValue({ data: newToken })
        s2sAuth.configure({ ...s2sConfig, s2sEndpointUrl: 'http://new-s2s.local', s2sSecret: 'newSecret' })
        expect(await s2sAuth.serviceTokenGenerator()).toBe(newToken)
        releaseOldLease(postS2SResponse)
        await oldRequest
        expect(next).toHaveBeenCalledTimes(1)
        expect(next.mock.calls[0][0]).toBeInstanceOf(Error)
        expect(request.headers.ServiceAuthorization).toBeUndefined()
        expect(s2sAuth.getToken().token).toBe(newToken)
    })

    it('does not reuse a previous provider cache for the same microservice after reconfiguration', async () => {
        await s2sAuth.serviceTokenGenerator()
        s2sAuth.configure({ ...s2sConfig, s2sEndpointUrl: 'http://new-s2s.local' })
        await s2sAuth.serviceTokenGenerator()
        expect(post).toHaveBeenCalledTimes(2)
        expect(post.mock.calls[1][0]).toBe('http://new-s2s.local')
    })

    it('should be true that S2SAuth is defined', () => {
        expect(S2SAuth).toBeDefined()
    })

    it('should expose the expected S2S events', () => {
        expect(s2sAuth.getEvents()).toEqual(Object.values(S2S.EVENT))
    })

    it('should export a singleton S2SAuth instance', () => {
        expect(s2s).toBeInstanceOf(S2SAuth)
    })

    it('should generate an S2S token', async () => {
        const promise = s2sAuth.serviceTokenGenerator()
        const s2sToken = await promise
        expect(otplib.ScureBase32Plugin).toHaveBeenCalledTimes(1)
        expect(decodeMock).toHaveBeenCalledWith(s2sConfig.s2sSecret)
        expect(otplib.createGuardrails).toHaveBeenCalledWith({ MIN_SECRET_BYTES: 10 })
        expect(otplib.generate).toHaveBeenCalledWith(
            expect.objectContaining({
                guardrails: { MIN_SECRET_BYTES: 10 },
                secret: s2sConfig.s2sSecret,
                strategy: 'totp',
            })
        )
        expect(post).toHaveBeenCalledWith(`${s2sConfig.s2sEndpointUrl}`, {
            microservice: s2sConfig.microservice,
            oneTimePassword,
        })
        expect(s2sToken).toEqual(postS2SResponse.data)
    })

    it('should get a cached S2S token', async () => {
        let promise = s2sAuth.serviceTokenGenerator()
        let s2sToken = await promise

        promise = s2sAuth.serviceTokenGenerator()
        s2sToken = await promise
        expect(otplib.generate).toHaveBeenCalledTimes(1)
        expect(post).toHaveBeenCalledTimes(1)
        expect(s2sToken).toEqual(postS2SResponse.data)
    })

    it('should generate a new S2S token if the existing one has expired', async () => {
        const promise = s2sAuth.serviceTokenGenerator()
        await promise

        const cachedToken = s2sAuth.getToken()
        cachedToken.expiresAt = Math.floor(Date.now() / 1000)

        const promise2 = s2sAuth.serviceTokenGenerator()
        await promise2
        expect(otplib.generate).toHaveBeenCalledTimes(2)
        expect(post).toHaveBeenCalledTimes(2)
    })

    it('should delete the cached S2S token', async () => {
        const promise = s2sAuth.serviceTokenGenerator()
        await promise
        let cachedToken = s2sAuth.getToken()
        expect(cachedToken).toBeDefined()
        s2sAuth.deleteCachedToken()
        cachedToken = s2sAuth.getToken()
        expect(cachedToken).toBeUndefined()
    })

    it('should add an S2S token to the request headers and return next()', async () => {
        const req = {
            headers: {},
        } as Request
        const res = {} as Response
        const next = (): string => {
            return 'Dummy next function'
        }

        const promise = s2sAuth.s2sHandler(req, res, next)
        const result = await promise
        expect(req.headers).toEqual({ ServiceAuthorization: `Bearer ${postS2SResponse.data}` })
        expect(result).toEqual('Dummy next function')
    })

    it('should add an S2S token to the request headers and emit an event', async () => {
        const req = {
            headers: {},
        } as Request
        const res = {} as Response
        const next = jest.fn()

        const listener = jest.fn()
        s2sAuth.on(S2S.EVENT.AUTHENTICATE_SUCCESS, listener)

        const promise = s2sAuth.s2sHandler(req, res, next)
        const result = await promise
        expect(req.headers).toEqual({ ServiceAuthorization: `Bearer ${postS2SResponse.data}` })
        expect(result).toBeUndefined()
        expect(listener).toHaveBeenCalledTimes(1)
        expect(listener).toHaveBeenCalledWith(postS2SResponse.data, req, res, next)
        expect(next).not.toHaveBeenCalled()
    })

    it('should catch any error occurring and call next() with the error', async () => {
        const req = {
            headers: {},
        } as Request
        const res = {} as Response
        const next = jest.fn()

        const promise = s2sAuth.s2sHandler(req, res, next)
        post.mockRejectedValue(new Error('Failed to request S2S token'))

        const result = await promise
        expect(req.headers).toEqual({})
        expect(next).toHaveBeenCalledWith(Error('Failed to request S2S token'))
        expect(result).toBeUndefined()
    })

    it('should fail the request if no S2S token is returned or generated', async () => {
        const req = {
            headers: {},
        } as Request
        const res = {} as Response
        const next = jest.fn()

        const promise = s2sAuth.s2sHandler(req, res, next)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- keep this inherited provider fixture shape; contract-specific tests constrain the runtime behavior.
        post.mockResolvedValue({ data: null } as any)

        const result = await promise
        expect(req.headers).toEqual({})
        expect(next).toHaveBeenCalledTimes(1)
        expect(next.mock.calls[0][0]).toBeInstanceOf(Error)
        expect(result).toBeUndefined()
    })
})
