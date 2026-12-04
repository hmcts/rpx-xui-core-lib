import { Router } from 'express'
import { XuiLogger } from '../../common/util/debug.logger'
import { Strategy } from './strategy.class'

class ConsumerStrategy extends Strategy {
    constructor(logger: XuiLogger) {
        super('consumer-extension', Router(), logger)
    }

    public serialize(value: unknown): string | undefined {
        return JSON.stringify(value, this.redactingLogReplacer)
    }

    public replace(key: string, value: unknown): unknown {
        return this.redactingLogReplacer(key, value)
    }

    public static marker(): string {
        return this.REDACTED_LOG_VALUE
    }
}

const mockLogger = (): XuiLogger => ({ log: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() })

describe('Node Strategy protected extension compatibility', () => {
    test('subclasses retain the legacy redaction marker and JSON replacer semantics', () => {
        const strategy = new ConsumerStrategy(mockLogger())
        const input = {
            clientSecret: 'synthetic-secret',
            tokenURL: 'https://synthetic.test/token',
            nested: { client_secret: 'synthetic-other-secret', PASSWORD: 'synthetic-password', access_token: 'synthetic-token', Authorization: 'synthetic-auth',
                refreshToken: 'synthetic-refresh-token', list: [{ serviceAuthorization: 'synthetic-service-token' }] },
            harmless: { message: 'kept', count: 2, enabled: false, empty: null },
        }

        expect(ConsumerStrategy.marker()).toBe('[REDACTED]')
        expect(JSON.parse(strategy.serialize(input)!)).toEqual({
            clientSecret: '[REDACTED]',
            tokenURL: '[REDACTED]',
            nested: { client_secret: '[REDACTED]', PASSWORD: '[REDACTED]', access_token: '[REDACTED]', Authorization: '[REDACTED]',
                refreshToken: '[REDACTED]', list: [{ serviceAuthorization: '[REDACTED]' }] },
            harmless: input.harmless,
        })
        expect(input.clientSecret).toBe('synthetic-secret')
        expect(input.nested.PASSWORD).toBe('synthetic-password')
        expect(strategy.replace('', input)).toBe(input)
        expect(strategy.replace('harmless', input)).toBe(input)
        expect(strategy.replace('tokenCount', 0)).toBe('[REDACTED]')
    })

    test('restoring the optional helper does not restore default option-value logging', async () => {
        const logger = mockLogger()
        const strategy = new ConsumerStrategy(logger)

        await strategy.initialiseStrategy({ clientSecret: 'synthetic-secret', harmless: 'synthetic-private-context' })

        expect(logger.log).toHaveBeenCalledTimes(1)
        expect(logger.log).toHaveBeenCalledWith('authentication strategy initializing')
        expect(logger.info).not.toHaveBeenCalled()
        expect(logger.warn).not.toHaveBeenCalled()
        expect(logger.error).not.toHaveBeenCalled()
    })
})
