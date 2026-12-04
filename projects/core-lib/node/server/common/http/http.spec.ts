import axios from 'axios'
import { createServer } from 'node:http'

test('importing Core HTTP preserves host axios defaults and configures its own client', async () => {
    const before = axios.defaults.headers.common['Content-Type']
    const { http } = await import('./http')
    expect(axios.defaults.headers.common['Content-Type']).toBe(before)
    expect(http.defaults.headers.common['Content-Type']).toBe('application/json')
    expect(http.defaults.timeout).toBeGreaterThan(0)
    expect(http.defaults.timeout).toBeLessThanOrEqual(15000)
})


test('Core HTTP aborts a stalled response using its default deadline', async () => {
    const { http } = await import('./http')
    const server = createServer(() => { /* Simulate a provider accepting a request but never responding. */ })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    try {
        const address = server.address() as import('node:net').AddressInfo
        await expect(http.get(`http://127.0.0.1:${address.port}`)).rejects.toMatchObject({ code: 'ECONNABORTED' })
    } finally {
        server.closeAllConnections()
        await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
    }
}, 20000)
