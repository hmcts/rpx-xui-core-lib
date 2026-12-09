import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { firstValueFrom, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { HttpErrorService, HttpService, type OptionsType } from '@hmcts/rpx-xui-core-lib/case/notifier';

export const registered = true;

describe('Toolkit HttpService parity', () => {
  it('forwards synthetic GET, POST, PUT and DELETE requests with their options and bodies', async () => {
    const response = { result: 'synthetic' };
    const http = {
      get: vi.fn(() => of(response)),
      post: vi.fn(() => of(response)),
      put: vi.fn(() => of(response)),
      delete: vi.fn(() => of(response))
    } as unknown as HttpClient;
    const service = new HttpService(http, {} as HttpErrorService);
    const makeOptions = (): OptionsType => ({
      observe: 'body',
      headers: new HttpHeaders({ Accept: 'application/problem+json', 'Content-Type': 'application/vnd.example+json', 'X-Fixture': 'synthetic' }),
      params: new HttpParams().set('page', '2'),
      withCredentials: false
    });
    const getOptions = makeOptions();
    const postOptions = makeOptions();
    const putOptions = makeOptions();
    const deleteOptions = makeOptions();
    const body = { selected: ['synthetic'] };

    await expect(firstValueFrom(service.get('/fixture/get', getOptions))).resolves.toBe(response);
    await expect(firstValueFrom(service.post('/fixture/post', body, postOptions))).resolves.toBe(response);
    await expect(firstValueFrom(service.put('/fixture/put', body, putOptions))).resolves.toBe(response);
    await expect(firstValueFrom(service.delete('/fixture/delete', deleteOptions))).resolves.toBe(response);

    expect(http.get).toHaveBeenCalledExactlyOnceWith('/fixture/get', getOptions);
    expect(http.post).toHaveBeenCalledExactlyOnceWith('/fixture/post', body, postOptions);
    expect(http.put).toHaveBeenCalledExactlyOnceWith('/fixture/put', body, putOptions);
    expect(http.delete).toHaveBeenCalledExactlyOnceWith('/fixture/delete', deleteOptions);
    for (const options of [getOptions, postOptions, putOptions, deleteOptions]) {
      expect(options.withCredentials).toBe(true);
      expect(options.headers?.get('Accept')).toBe('application/problem+json');
      expect(options.headers?.get('Content-Type')).toBe('application/vnd.example+json');
      expect(options.headers?.get('X-Fixture')).toBe('synthetic');
    }
  });

  it('applies body observation, credentials and JSON headers to every method when options are absent', async () => {
    type CapturedOptions = { observe?: 'body'; withCredentials?: boolean; headers?: HttpHeaders };
    const requests = {
      get: vi.fn((_url: string, options?: CapturedOptions) => of(options)),
      post: vi.fn((_url: string, _body: unknown, options?: CapturedOptions) => of(options)),
      put: vi.fn((_url: string, _body: unknown, options?: CapturedOptions) => of(options)),
      delete: vi.fn((_url: string, options?: CapturedOptions) => of(options))
    };
    const http = requests as unknown as HttpClient;
    const service = new HttpService(http, {} as HttpErrorService);

    await firstValueFrom(service.get('/fixture/get'));
    await firstValueFrom(service.post('/fixture/post', {}));
    await firstValueFrom(service.put('/fixture/put', {}));
    await firstValueFrom(service.delete('/fixture/delete'));

    const optionsByMethod = [
      requests.get.mock.calls[0][1],
      requests.post.mock.calls[0][2],
      requests.put.mock.calls[0][2],
      requests.delete.mock.calls[0][1]
    ];
    for (const options of optionsByMethod) {
      expect(options).toBeDefined();
      expect(options?.observe).toBe('body');
      expect(options?.withCredentials).toBe(true);
      expect(options?.headers?.get('Accept')).toBe('application/json');
      expect(options?.headers?.get('Content-Type')).toBe('application/json');
    }
  });

  it('maps GET errors with the supplied handler and honours disabled sign-in recovery', async () => {
    const response = new HttpErrorResponse({ status: 403, statusText: 'Synthetic forbidden' });
    const mapped = { status: 403, message: 'mapped synthetic error' };
    const http = { get: vi.fn(() => throwError(() => response)) } as unknown as HttpClient;
    const errors = { handle: vi.fn(() => throwError(() => mapped)) } as unknown as HttpErrorService;
    const service = new HttpService(http, errors);
    const handler = vi.fn(() => mapped as never);

    await expect(firstValueFrom(service.get('/fixture/get-error', undefined, false, handler))).rejects.toBe(mapped);
    expect(handler).toHaveBeenCalledExactlyOnceWith(response);
    expect(errors.handle).toHaveBeenCalledExactlyOnceWith(mapped, false);
  });

  it('routes POST failures through the shared handler with the caller redirect choice', async () => {
    const response = new HttpErrorResponse({ status: 401, statusText: 'Synthetic unauthorized' });
    const http = { post: vi.fn(() => throwError(() => response)) } as unknown as HttpClient;
    const errors = { handle: vi.fn((error: unknown) => throwError(() => error)) } as unknown as HttpErrorService;
    const service = new HttpService(http, errors);

    await expect(firstValueFrom(service.post('/fixture/post-error', {}, undefined, false))).rejects.toBe(response);
    expect(errors.handle).toHaveBeenCalledExactlyOnceWith(response, false);
  });

  it('routes PUT failures through the shared handler with its default recovery behavior', async () => {
    const response = new HttpErrorResponse({ status: 500, statusText: 'Synthetic failure' });
    const http = { put: vi.fn(() => throwError(() => response)) } as unknown as HttpClient;
    const errors = { handle: vi.fn((error: unknown) => throwError(() => error)) } as unknown as HttpErrorService;
    const service = new HttpService(http, errors);

    await expect(firstValueFrom(service.put('/fixture/put-error', {}))).rejects.toBe(response);
    expect(errors.handle).toHaveBeenCalledExactlyOnceWith(response);
  });

  it('routes DELETE failures through shared recovery and preserves caller-owned loading when requested', async () => {
    const response = new HttpErrorResponse({ status: 401, statusText: 'Synthetic unauthorized' });
    const http = { delete: vi.fn(() => throwError(() => response)) } as unknown as HttpClient;
    const errors = { handle: vi.fn((error: unknown) => throwError(() => error)) } as unknown as HttpErrorService;
    const service = new HttpService(http, errors);

    await expect(firstValueFrom(service.delete('/fixture/delete-error', undefined, 'caller'))).rejects.toBe(response);
    expect(errors.handle).toHaveBeenCalledExactlyOnceWith(response, true, 'caller');
  });
});
