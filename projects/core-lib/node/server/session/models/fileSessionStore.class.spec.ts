import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Cookie, type SessionData } from 'express-session'
import { fileStore } from './fileSessionStore.class'
import type { FileSessionMetadata } from './sessionMetadata.interface'

describe('getStore()', () => {
    it('should create a file store', async () => {
        const directory = await mkdtemp(join(tmpdir(), 'core-file-session-'))
        const options: FileSessionMetadata = {
            cookie: { httpOnly: true, secure: false },
            name: 'core.test.sid',
            resave: false,
            saveUninitialized: false,
            secret: 'synthetic-file-session-secret',
            fileStoreOptions: { filePath: directory },
        }
        const sid = 'synthetic-file-session'
        const cookie = new Cookie()
        cookie.httpOnly = true
        cookie.path = '/'
        const payload: SessionData & { marker: string } = {
            cookie,
            marker: 'persisted by the file store',
        }

        try {
            const writer = fileStore.getStore(options)
            await new Promise<void>((resolve, reject) => {
                writer.set(sid, payload, error => error ? reject(error) : resolve())
            })

            const persisted = await readFile(join(directory, `${sid}.json`), 'utf8')
            expect(JSON.parse(persisted)).toMatchObject({ marker: payload.marker })

            const reader = fileStore.getStore(options)
            const readBack = await new Promise<SessionData | null | undefined>((resolve, reject) => {
                reader.get(sid, (error, data) => error ? reject(error) : resolve(data))
            })
            expect(readBack).toMatchObject({ marker: payload.marker, cookie: { httpOnly: true, path: '/' } })

            await new Promise<void>((resolve, reject) => {
                reader.destroy(sid, error => error ? reject(error) : resolve())
            })
            expect(await readdir(directory)).toEqual([])
        } finally {
            await rm(directory, { recursive: true, force: true })
        }
    })
})
