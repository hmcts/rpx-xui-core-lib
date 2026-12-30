import { firstValueFrom } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import type { LDClient } from 'launchdarkly-js-client-sdk';
import { LAUNCH_DARKLY_INITIALIZE, LaunchDarklyService } from '../../../projects/core-lib/ui/launch-darkly/launch-darkly.service';

type Listener = (value?: unknown) => void;
type InitializeClient = typeof import('launchdarkly-js-client-sdk').initialize;
const loggedIn = (key: string) => ({ key, roles: ['caseworker'], orgId: 'org-1' });

function client() {
  const listeners = new Map<string, Set<Listener>>();
  const values = new Map<string, unknown>();
  const instance = {
    on: vi.fn((event: string, listener: Listener) => {
      const eventListeners = listeners.get(event) ?? new Set<Listener>();
      eventListeners.add(listener);
      listeners.set(event, eventListeners);
    }),
    off: vi.fn((event: string, listener: Listener) => listeners.get(event)?.delete(listener)),
    identify: vi.fn(async () => undefined),
    variation: vi.fn((name: string, fallback: unknown) => values.has(name) ? values.get(name) : fallback),
    close: vi.fn(async () => undefined),
    emit(event: string, value?: unknown) {
      for (const listener of listeners.get(event) ?? []) listener(value);
    },
    set(name: string, value: unknown) { values.set(name, value); }
  };
  return instance;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

function factoryFor(...clients: ReturnType<typeof client>[]): InitializeClient {
  return vi.fn(() => clients.shift() as unknown as LDClient) as unknown as InitializeClient;
}

describe('LaunchDarklyService', () => {
  it('resolves the SDK factory from the Angular injection token', () => {
    const sdk = client();
    const createClient = factoryFor(sdk);
    TestBed.configureTestingModule({ providers: [{ provide: LAUNCH_DARKLY_INITIALIZE, useValue: createClient }] });
    const service = TestBed.inject(LaunchDarklyService);

    service.initialize({ anonymous: true }, 'client-id');

    expect(createClient).toHaveBeenCalledWith('client-id', { kind: 'user', anonymous: true }, { useReport: true });
  });

  it('uses the anonymous context when the caller passes no user', () => {
    const sdk = client();
    const createClient = factoryFor(sdk);
    const service = new LaunchDarklyService(createClient);

    service.initialize(undefined, 'client-id');

    expect(createClient).toHaveBeenCalledWith('client-id', { kind: 'user', anonymous: true }, { useReport: true });
  });

  it('uses the current context, emits defaults then live values, and observes flag changes', async () => {
    const sdk = client();
    sdk.set('enabled', true);
    sdk.set('roles', ['caseworker-civil']);
    const createClient = factoryFor(sdk);
    const service = new LaunchDarklyService(createClient);
    const enabled: boolean[] = [];
    service.isEnabled('enabled').subscribe((value: boolean) => enabled.push(value));
    service.getValue('roles', []).subscribe((value: unknown[]) => enabled.push(value.length > 0));
    const rolesOnce = firstValueFrom(service.getValueOnce('roles', []));

    service.initialize({ key: 'user-1', roles: ['caseworker-civil'], orgId: 'org-1' }, 'client-id');
    expect(createClient).toHaveBeenCalledWith('client-id', {
      kind: 'user', key: 'user-1', roles: ['caseworker-civil'], orgId: 'org-1'
    }, { useReport: true });
    sdk.emit('ready');
    await Promise.resolve();

    expect(await rolesOnce).toEqual(['caseworker-civil']);
    expect(sdk.identify).not.toHaveBeenCalled();
    expect(enabled).toEqual([false, false, true, true]);
    sdk.emit('change:enabled', false);
    expect(enabled.at(-1)).toBe(false);
    expect(service.getValueSync('enabled', false)).toBe(true);
  });

  it('re-identifies one SDK client and ignores completion from an older identity request', async () => {
    const sdk = client();
    const stale = deferred<void>();
    const current = deferred<void>();
    sdk.identify.mockReturnValueOnce(stale.promise).mockReturnValueOnce(current.promise);
    const createClient = factoryFor(sdk);
    const service = new LaunchDarklyService(createClient);
    service.initialize(loggedIn('user-1'), 'client-id');
    sdk.emit('ready');
    await Promise.resolve();

    service.initialize(loggedIn('user-2'), 'client-id');
    service.initialize(loggedIn('user-3'), 'client-id');
    const result = firstValueFrom(service.getValueOnce('roles', 'default'));
    stale.resolve();
    await Promise.resolve();
    expect(sdk.identify).toHaveBeenCalledTimes(2);
    expect(createClient).toHaveBeenCalledTimes(1);

    sdk.set('roles', 'current-user-value');
    current.resolve();
    await Promise.resolve();
    expect(await result).toBe('current-user-value');
  });

  it('getValueOnce completes after its first ready value', async () => {
    const sdk = client();
    const service = new LaunchDarklyService(factoryFor(sdk));
    service.initialize({ anonymous: true }, 'client-id');
    sdk.emit('ready');
    await Promise.resolve();

    const values: unknown[] = [];
    let completed = false;
    service.getValueOnce('roles', 'default').subscribe({
      next: value => values.push(value),
      complete: () => { completed = true; }
    });
    service.initialize({ anonymous: true }, 'client-id');
    expect(values).toEqual(['default']);
    expect(completed).toBe(true);
  });

  it('closes the old client when the client ID changes and ignores its late events', async () => {
    const first = client();
    const second = client();
    first.set('enabled', true);
    second.set('enabled', true);
    const createClient = factoryFor(first, second);
    const service = new LaunchDarklyService(createClient);
    const values: boolean[] = [];
    service.isEnabled('enabled').subscribe((value: boolean) => values.push(value));
    service.initialize({ anonymous: true }, 'first-client');
    const staleReadyListener = first.on.mock.calls.find(([event]) => event === 'ready')?.[1];
    const staleErrorListener = first.on.mock.calls.find(([event]) => event === 'error')?.[1];
    first.emit('ready');
    await Promise.resolve();
    expect(values.at(-1)).toBe(true);

    service.initialize({ anonymous: true }, 'second-client');
    expect(values.at(-1)).toBe(false);
    expect(service.getValueSync('enabled', false)).toBe(false);
    const enabledAfterReady = firstValueFrom(service.getValueOnce('enabled', false));
    expect(first.close).toHaveBeenCalledOnce();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const hadStaleListeners = staleReadyListener !== undefined && staleErrorListener !== undefined;
    staleReadyListener?.();
    staleErrorListener?.(new Error('old client failure'));
    const valueAfterStaleCallbacks = values.at(-1);
    const staleErrorCount = consoleError.mock.calls.length;
    consoleError.mockRestore();
    expect(hadStaleListeners).toBe(true);
    expect(valueAfterStaleCallbacks).toBe(false);
    expect(staleErrorCount).toBe(0);
    second.emit('ready');
    await Promise.resolve();
    expect(values.at(-1)).toBe(true);
    expect(await enabledAfterReady).toBe(true);
    expect(createClient).toHaveBeenCalledTimes(2);
  });

  it('does not reactivate the previous identity when replacement client creation throws', () => {
    const first = client();
    first.set('enabled', true);
    const createClient = vi.fn()
      .mockReturnValueOnce(first as unknown as LDClient)
      .mockImplementationOnce(() => { throw new Error('client creation failed'); });
    const service = new LaunchDarklyService(createClient as unknown as InitializeClient);
    const values: boolean[] = [];
    service.isEnabled('enabled').subscribe(value => values.push(value));

    try {
      service.initialize(loggedIn('user-1'), 'first-client');
      first.emit('ready');
      expect(service.getValueSync('enabled', false)).toBe(true);

      expect(() => service.initialize(loggedIn('user-2'), 'second-client')).toThrow('client creation failed');
      expect(first.close).toHaveBeenCalledOnce();

      first.emit('ready');

      expect(service.getValueSync('enabled', false)).toBe(false);
      expect(values.at(-1)).toBe(false);
    } finally {
      service.ngOnDestroy();
    }

    expect(first.close).toHaveBeenCalledOnce();
  });

  it('returns the safe default when re-identification fails instead of exposing old-context flags', async () => {
    const sdk = client();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    sdk.set('enabled', true);
    sdk.identify.mockRejectedValueOnce(new Error('identify failed'));
    const service = new LaunchDarklyService(factoryFor(sdk));
    service.initialize(loggedIn('user-1'), 'client-id');
    sdk.emit('ready');
    await Promise.resolve();

    const values: boolean[] = [];
    service.isEnabled('enabled').subscribe((flag: boolean) => values.push(flag));
    service.initialize(loggedIn('user-2'), 'client-id');
    await vi.waitFor(() => expect(consoleError).toHaveBeenCalledWith('LaunchDarkly client network error:', expect.any(Error)));

    expect(values.at(-1)).toBe(false);
    consoleError.mockRestore();
  });

  it('accepts the current successful identify after an unrelated SDK error', async () => {
    const sdk = client();
    const pending = deferred<void>();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    sdk.set('enabled', true);
    sdk.identify.mockReturnValueOnce(pending.promise);
    const service = new LaunchDarklyService(factoryFor(sdk));
    service.initialize({ anonymous: true }, 'client-id');
    sdk.emit('ready');
    await Promise.resolve();

    const values: boolean[] = [];
    service.isEnabled('enabled').subscribe((value: boolean) => values.push(value));
    service.initialize(loggedIn('user-2'), 'client-id');
    let resolved: boolean | undefined;
    const once = firstValueFrom(service.getValueOnce('enabled', false)).then(value => { resolved = value; });
    sdk.emit('error', new Error('network unavailable'));
    await Promise.resolve();
    expect(values.at(-1)).toBe(false);
    expect(resolved).toBeUndefined();
    pending.resolve();
    await Promise.resolve();

    await once;
    expect(values.at(-1)).toBe(true);
    expect(resolved).toBe(true);
    expect(consoleError).toHaveBeenCalledOnce();
    consoleError.mockRestore();
  });

  it('closes its client and ignores pending identify work when destroyed', async () => {
    const sdk = client();
    const pending = deferred<void>();
    sdk.identify.mockReturnValueOnce(pending.promise);
    const service = new LaunchDarklyService(factoryFor(sdk));
    service.initialize({ anonymous: true }, 'client-id');
    sdk.emit('ready');
    await Promise.resolve();
    service.initialize(loggedIn('user-2'), 'client-id');

    service.ngOnDestroy();
    pending.resolve();
    await Promise.resolve();

    expect(sdk.close).toHaveBeenCalledOnce();
    expect(service.getValueSync('enabled', false)).toBe(false);
  });
  it('retains ready flag values without identify or default flicker for an equivalent full context', () => {
    const sdk = client();
    sdk.set('enabled', true);
    const createClient = factoryFor(sdk);
    const service = new LaunchDarklyService(createClient);
    const values: boolean[] = [];
    service.isEnabled('enabled').subscribe(value => values.push(value));
    service.initialize({ ...loggedIn('same'), attributes: { region: 'test' } }, 'client-id');
    sdk.emit('ready');
    service.initialize({ attributes: { region: 'test' }, ...loggedIn('same') }, 'client-id');

    expect(createClient).toHaveBeenCalledTimes(1);
    expect(sdk.identify).not.toHaveBeenCalled();
    expect(values).toEqual([false, true]);
    expect(service.getValueSync('enabled', false)).toBe(true);
    let once: boolean | undefined;
    service.getValueOnce('enabled', false).subscribe(value => { once = value; });
    expect(once).toBe(true);
    service.ngOnDestroy();
  });

  it('does not identify an equivalent context again while the initial client is becoming ready', () => {
    const sdk = client();
    sdk.set('enabled', true);
    const createClient = factoryFor(sdk);
    const service = new LaunchDarklyService(createClient);
    service.initialize(undefined, 'client-id');
    service.initialize({ anonymous: true }, 'client-id');
    expect(createClient).toHaveBeenCalledTimes(1);
    expect(sdk.identify).not.toHaveBeenCalled();
    sdk.emit('ready');
    expect(service.getValueSync('enabled', false)).toBe(true);
    service.ngOnDestroy();
  });

  it('shares an equivalent in-flight identity request without invalidating its completion', async () => {
    const sdk = client();
    const pending = deferred<void>();
    sdk.identify.mockReturnValue(pending.promise);
    const service = new LaunchDarklyService(factoryFor(sdk));
    service.initialize(loggedIn('first'), 'client-id');
    sdk.emit('ready');
    service.initialize(loggedIn('next'), 'client-id');
    service.initialize(loggedIn('next'), 'client-id');
    expect(sdk.identify).toHaveBeenCalledTimes(1);
    sdk.set('enabled', true);
    pending.resolve();
    await Promise.resolve();
    expect(service.getValueSync('enabled', false)).toBe(true);
    service.ngOnDestroy();
  });

  for (const attribute of ['roles', 'orgId', 'custom'] as const) it(`re-identifies the same key when its ${attribute} context changes`, async () => {
    const sdk = client();
    sdk.set('enabled', true);
    const pending = deferred<void>();
    sdk.identify.mockReturnValue(pending.promise);
    const service = new LaunchDarklyService(factoryFor(sdk));
    service.initialize(loggedIn('same'), 'client-id');
    sdk.emit('ready');
    const values: boolean[] = [];
    service.isEnabled('enabled').subscribe(value => values.push(value));
    const changes = { roles: ['new-role'], orgId: 'new-org', custom: { region: 'new-region' } };
    service.initialize({ ...loggedIn('same'), [attribute]: changes[attribute] }, 'client-id');
    expect(sdk.identify).toHaveBeenCalledTimes(1);
    expect(values).toEqual([true, false]);
    expect(service.getValueSync('enabled', false)).toBe(false);
    pending.resolve();
    await Promise.resolve();
    expect(values).toEqual([true, false, true]);
    service.ngOnDestroy();
  });

  it('retries an identical context after identify fails without exposing the previous flags', async () => {
    const sdk = client();
    sdk.set('enabled', true);
    sdk.identify.mockRejectedValueOnce(new Error('synthetic identify failure'));
    const pending = deferred<void>();
    sdk.identify.mockReturnValueOnce(pending.promise);
    const loggedError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const service = new LaunchDarklyService(factoryFor(sdk));
    try {
      service.initialize(loggedIn('first'), 'client-id');
      sdk.emit('ready');
      service.initialize(loggedIn('next'), 'client-id');
      await vi.waitFor(() => expect(loggedError).toHaveBeenCalledTimes(1));
      expect(service.getValueSync('enabled', false)).toBe(false);
      service.initialize(loggedIn('next'), 'client-id');
      expect(sdk.identify).toHaveBeenCalledTimes(2);
      expect(service.getValueSync('enabled', false)).toBe(false);
      pending.resolve();
      await Promise.resolve();
      expect(service.getValueSync('enabled', false)).toBe(true);
    } finally { service.ngOnDestroy(); loggedError.mockRestore(); }
  });

  it('detects caller mutation of the original context instead of comparing a shared reference', async () => {
    const sdk = client();
    const pending = deferred<void>();
    sdk.identify.mockReturnValue(pending.promise);
    const service = new LaunchDarklyService(factoryFor(sdk));
    const context = loggedIn('same');
    service.initialize(context, 'client-id');
    sdk.emit('ready');
    context.roles.push('new-role');
    service.initialize(context, 'client-id');
    expect(sdk.identify).toHaveBeenCalledWith({ kind: 'user', ...context });
    expect(sdk.identify).toHaveBeenCalledTimes(1);
    pending.resolve();
    await Promise.resolve();
    service.ngOnDestroy();
  });

  it('rejects stale identify completion after an SDK error and a newer context', async () => {
    const sdk = client();
    sdk.set('enabled', true);
    const old = deferred<void>();
    const retry = deferred<void>();
    sdk.identify.mockReturnValueOnce(old.promise).mockReturnValueOnce(retry.promise);
    const loggedError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const service = new LaunchDarklyService(factoryFor(sdk));
    try {
      service.initialize(loggedIn('first'), 'client-id');
      sdk.emit('ready');
      service.initialize(loggedIn('next'), 'client-id');
      sdk.emit('error', new Error('synthetic SDK error'));
      service.initialize(loggedIn('newest'), 'client-id');
      expect(sdk.identify).toHaveBeenCalledTimes(2);
      expect(sdk.identify).toHaveBeenLastCalledWith({ kind: 'user', ...loggedIn('newest') });
      old.resolve();
      await Promise.resolve();
      expect(service.getValueSync('enabled', false)).toBe(false);
      retry.resolve();
      await Promise.resolve();
      expect(service.getValueSync('enabled', false)).toBe(true);
    } finally { service.ngOnDestroy(); loggedError.mockRestore(); }
  });

  it('supplies boolean and array defaults through the public convenience methods', () => {
    const sdk = client();
    const service = new LaunchDarklyService(factoryFor(sdk));
    const enabled: boolean[] = [];
    const roles: string[][] = [];
    service.isEnabled('enabled').subscribe(value => enabled.push(value));
    service.getArray<string>('roles').subscribe(value => roles.push(value));
    try {
      expect(enabled).toEqual([false]);
      expect(roles).toEqual([[]]);
      sdk.set('enabled', true);
      sdk.set('roles', ['caseworker']);
      service.initialize(undefined, 'client-id');
      sdk.emit('ready');
      expect(enabled).toEqual([false, true]);
      expect(roles).toEqual([[], ['caseworker']]);
      sdk.emit('change:enabled', false);
      sdk.emit('change:roles', []);
      expect(enabled).toEqual([false, true, false]);
      expect(roles).toEqual([[], ['caseworker'], []]);
    } finally { service.ngOnDestroy(); }
  });

});
