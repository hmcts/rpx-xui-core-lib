import { describe, expect, it, vi } from 'vitest';
import { SessionStorageGuard } from '@hmcts/rpx-xui-core-lib/case/session-guard';
import { SessionStorageGuard as EditorSessionStorageGuard } from '../../projects/core-lib/case/editor-source/lib/shared/services/session/session-storage.guard';

describe('SessionStorageGuard', () => {
  it('allows navigation when user details are absent or valid JSON', () => {
    const profile = JSON.stringify({ id: 'user-1' });
    const storage = {
      getItem: vi.fn().mockReturnValueOnce(null).mockReturnValue(profile),
      setItem: vi.fn()
    };
    const router = { navigate: vi.fn() };
    const guard = new SessionStorageGuard(storage as never, router as never);

    expect(guard.canActivate()).toBe(true);
    expect(guard.canActivate()).toBe(true);
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('removes legacy credentials before allowing navigation without losing roles or assignments', () => {
    let stored = JSON.stringify({
      id: 'user-1', token: 'synthetic-test-token', sub: 'synthetic-subject',
      roles: ['caseworker'], roleAssignmentInfo: [{ jurisdiction: 'IA' }]
    });
    const storage = {
      getItem: vi.fn(() => stored),
      setItem: vi.fn((_key: string, value: string) => { stored = value; })
    };
    const router = { navigate: vi.fn() };

    expect(new SessionStorageGuard(storage as never, router as never).canActivate()).toBe(true);
    expect(storage.setItem).toHaveBeenCalledExactlyOnceWith('userDetails', JSON.stringify({
      id: 'user-1', roles: ['caseworker'], roleAssignmentInfo: [{ jurisdiction: 'IA' }]
    }));
    expect(stored).not.toContain('synthetic-test-token');
    expect(stored).not.toContain('synthetic-subject');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('does not allow navigation when legacy credentials cannot be removed', () => {
    const storage = {
      getItem: vi.fn(() => JSON.stringify({ id: 'user-1', token: 'synthetic-test-token' })),
      setItem: vi.fn(() => { throw new Error('storage write failed'); })
    };
    const router = { navigate: vi.fn() };

    expect(() => new SessionStorageGuard(storage as never, router as never).canActivate()).toThrow('storage write failed');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('redirects malformed user details without logging the stored value', () => {
    const sentinel = 'SENTINEL-PRIVATE-USER-DETAILS-9384';
    const storage = { getItem: vi.fn().mockReturnValue(sentinel) };
    const router = { navigate: vi.fn() };
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const guard = new SessionStorageGuard(storage as never, router as never);

    try {
      expect(guard.canActivate()).toBe(false);
      expect(router.navigate).toHaveBeenCalledWith(['/session-error']);
      expect(consoleError.mock.calls.map(([entry]) => entry?.message)).toContain('safeJsonParse failed to parse JSON.');
      expect(JSON.stringify(consoleError.mock.calls)).not.toContain('SENTINEL');
    } finally {
      consoleError.mockRestore();
    }
  });

  it('uses the configured error route and logger for null, arrays and primitive JSON', () => {
    for (const userDetails of ['null', '[]', '["user-1"]', '"text"', '0', 'false']) {
      const storage = { getItem: vi.fn().mockReturnValue(userDetails) };
      const router = { navigate: vi.fn() };
      const errorLogger = vi.fn();
      const guard = new SessionStorageGuard(storage as never, router as never, '/signed-out', errorLogger);

      expect(guard.canActivate()).toBe(false);
      expect(router.navigate).toHaveBeenCalledWith(['/signed-out']);
      expect(errorLogger).toHaveBeenCalledWith(expect.objectContaining({ message: 'Invalid userDetails in session storage' }));
    }
  });

  it('uses the configured error route and logger for malformed JSON', () => {
    const storage = { getItem: vi.fn().mockReturnValue('{bad-json') };
    const router = { navigate: vi.fn() };
    const errorLogger = vi.fn();
    const guard = new SessionStorageGuard(storage as never, router as never, '/signed-out', errorLogger);

    expect(guard.canActivate()).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/signed-out']);
    expect(errorLogger).toHaveBeenCalledWith(expect.objectContaining({ message: 'Invalid userDetails in session storage' }));
  });

  it('reuses the same guard class through its editor compatibility entry', () => {
    expect(EditorSessionStorageGuard).toBe(SessionStorageGuard);
  });
});
