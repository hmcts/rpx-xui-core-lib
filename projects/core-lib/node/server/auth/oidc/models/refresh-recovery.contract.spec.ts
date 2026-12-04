import { errors } from 'openid-client'
import { AUTH } from '../../auth.constants'
import { refreshHost } from './test/refresh-host'

test.each([AUTH.ROUTE.DEFAULT_AUTH_ROUTE, AUTH.ROUTE.KEEPALIVE_ROUTE])('refresh invalid_grant preserves the boolean false contract for %s without deleting the session', async (path) => {
    const fixture = await refreshHost(jest.fn().mockRejectedValue(new errors.OPError({ error: 'invalid_grant' })))
    try {
        const response = await fixture.request(path)
        expect(response.status).toBe(200)
        expect(await response.json()).toBe(false)
        expect((await fixture.stored()).passport.user.tokenset.refreshToken).toBe('synthetic-refresh')
    } finally { await fixture.close() }
})

test('refresh invalid_grant rejects the protected request without forwarding stale credentials', async () => {
    const fixture = await refreshHost(jest.fn().mockRejectedValue(new errors.OPError({ error: 'invalid_grant' })))
    try {
        const response = await fixture.request('/protected')
        expect(response.status).toBe(401)
        expect(await response.json()).toEqual({ status: 401, message: 'Unauthorized' })
    } finally { await fixture.close() }
})

test('transient refresh errors retain the host error contract rather than becoming unauthenticated', async () => {
    const fixture = await refreshHost(jest.fn().mockRejectedValue(Object.assign(new Error('synthetic outage'), { status: 503 })))
    try {
        const response = await fixture.request(AUTH.ROUTE.DEFAULT_AUTH_ROUTE)
        expect(response.status).toBe(503)
        expect(await response.json()).toEqual({ message: 'host error' })
        expect((await fixture.stored()).passport.user.tokenset.refreshToken).toBe('synthetic-refresh')
    } finally { await fixture.close() }
})

test('a failed request does not overwrite or delete tokens saved by a concurrent successful refresh', async () => {
    let rejectOldRefresh!: (error: Error) => void
    let enteredOldRefresh!: () => void
    const oldEntered = new Promise<void>((resolve) => { enteredOldRefresh = resolve })
    const refresh = jest.fn()
        .mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectOldRefresh = reject; enteredOldRefresh() }))
        .mockResolvedValue({ access_token: 'new-access', refresh_token: 'new-refresh' })
    const fixture = await refreshHost(refresh)
    try {
        const failedRequest = fixture.request(AUTH.ROUTE.DEFAULT_AUTH_ROUTE)
        await oldEntered
        const successfulRequest = await fixture.request('/protected', 'second')
        expect(successfulRequest.status).toBe(200)
        expect(await successfulRequest.json()).toEqual({ accessToken: 'new-access' })
        const writesAfterSuccess = fixture.set.mock.calls.length
        const destroysAfterSuccess = fixture.destroy.mock.calls.length
        rejectOldRefresh(new errors.OPError({ error: 'invalid_grant' }))
        const failedResponse = await failedRequest
        expect(failedResponse.status).toBe(200)
        expect(await failedResponse.json()).toBe(false)
        expect((await fixture.stored()).passport.user.tokenset).toMatchObject({ accessToken: 'new-access', refreshToken: 'new-refresh' })
        expect(fixture.set).toHaveBeenCalledTimes(writesAfterSuccess)
        expect(fixture.destroy).toHaveBeenCalledTimes(destroysAfterSuccess)
    } finally { await fixture.close() }
})


test('invalid_grant from introspection retains the host error path', async () => {
    const refresh = jest.fn()
    const fixture = await refreshHost(refresh)
    fixture.introspect.mockRejectedValue(new errors.OPError({ error: 'invalid_grant' }))
    try {
        const response = await fixture.request(AUTH.ROUTE.DEFAULT_AUTH_ROUTE)
        expect(response.status).toBe(500)
        expect(await response.json()).toEqual({ message: 'host error' })
        expect(refresh).not.toHaveBeenCalled()
    } finally { await fixture.close() }
})

test('an untyped invalid_grant lookalike retains the host error path', async () => {
    const fixture = await refreshHost(jest.fn().mockRejectedValue(Object.assign(new Error('synthetic provider rejection'), { error: 'invalid_grant', status: 503 })))
    try {
        const response = await fixture.request(AUTH.ROUTE.DEFAULT_AUTH_ROUTE)
        expect(response.status).toBe(503)
        expect(await response.json()).toEqual({ message: 'host error' })
    } finally { await fixture.close() }
})
