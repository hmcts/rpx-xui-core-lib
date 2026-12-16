import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { HttpError } from '@hmcts/rpx-xui-core-lib/case/notifier';

import { HttpErrorService } from '../../projects/core-lib/case/editor-source/lib/shared/services/http/http-error.service';

export const registered = true;

describe('Editor HTTP error contract', () => {
  it('preserves varied callback error payloads by reference', () => {
    const details = { field: 'invalid' };
    const callbackErrors = ['error'];
    const callbackWarnings = { warning: 'check' };
    const result = HttpError.from(new HttpErrorResponse({ error: { details, callbackErrors, callbackWarnings } }));
    expect(result.details).toBe(details);
    expect(result.callbackErrors).toBe(callbackErrors);
    expect(result.callbackWarnings).toBe(callbackWarnings);
  });
  it('maps supplied fields and retains defaults for empty values', () => {
    const response = new HttpErrorResponse({ status: 400, error: { status: 400, error: 'Bad request', message: '' } });
    const result = HttpError.from(response);
    expect(result.status).toBe(400);
    expect(result.error).toBe('Bad request');
    expect(result.message).toBe('Sorry, there is a problem with this service. Please try again later.');

    const partialBody = {
      status: 422,
      error: 'Unprocessable Entity',
      exception: 'ValidationException',
      path: '/synthetic-error'
    };
    const fullBody = {
      ...partialBody,
      timestamp: '2026-01-02T03:04:05.678+0000',
      message: 'Synthetic validation message'
    };
    const fullResponse = new HttpErrorResponse({ error: { ...fullBody, additionalContext: 'Synthetic extra field' } });
    expect(HttpError.from(fullResponse)).toStrictEqual(Object.assign(new HttpError(), fullBody));

    const partialResponse = new HttpErrorResponse({ error: partialBody });
    const expectedPartial = Object.assign(new HttpError(), partialBody, { timestamp: expect.any(String) });
    expect(HttpError.from(partialResponse)).toStrictEqual(expectedPartial);
  });
  it('uses the response status for forbidden errors', () => {
    const response = new HttpErrorResponse({ status: 403, statusText: 'Forbidden', error: { status: 400, message: 'body' } });
    const result = HttpError.from(response);
    expect(result.status).toBe(403);
    expect(result.error).toBe('Forbidden');
    expect(result.message).toBe(response.message);

    const emptyBody = new HttpErrorResponse({ status: 403, statusText: 'Forbidden', error: {}, url: '/synthetic-error' });
    expect(HttpError.from(emptyBody)).toStrictEqual(Object.assign(new HttpError(), {
      timestamp: expect.any(String),
      status: 403,
      error: 'Forbidden',
      message: 'Http failure response for /synthetic-error: 403 Forbidden'
    }));
  });
  it('provides the rate-limit message when no body overrides it', () => {
    const guidance = 'Your request was rate limited. Please wait a few seconds before retrying your document upload';
    const response = new HttpErrorResponse({ status: 429, statusText: 'Too Many Requests', error: guidance, url: '/documentsv2' });
    expect(HttpError.from(response)).toStrictEqual(Object.assign(new HttpError(), {
      timestamp: expect.any(String),
      status: 429,
      error: guidance,
      message: 'Http failure response for /documentsv2: 429 Too Many Requests'
    }));
  });

  it('converts a JSON error response with a charset parameter', () => {
    const service = new HttpErrorService(
      { signIn: vi.fn() } as unknown as ConstructorParameters<typeof HttpErrorService>[0],
      { hasSharedSpinner: () => false } as unknown as ConstructorParameters<typeof HttpErrorService>[1]
    );
    const response = new HttpErrorResponse({
      status: 422,
      headers: new HttpHeaders({ 'Content-Type': 'application/json;charset=UTF-8' }),
      error: { status: 422, error: 'Unprocessable Entity', message: 'Invalid event' }
    });
    let received: HttpError;
    service.handle(response).subscribe({ error: error => received = error });
    expect(received.status).toBe(422);
    expect(received.error).toBe('Unprocessable Entity');
    expect(received.message).toBe('Invalid event');
  });

  it('uses the message from an unknown object without an HTTP response', () => {
    const service = new HttpErrorService(
      { signIn: vi.fn() } as unknown as ConstructorParameters<typeof HttpErrorService>[0],
      { hasSharedSpinner: () => false } as unknown as ConstructorParameters<typeof HttpErrorService>[1]
    );
    let received: HttpError;
    service.handle({ message: 'Nein! Nein! Nein!' }).subscribe({ error: error => received = error });
    expect(received.error).toBe('Unknown error');
    expect(received.message).toBe('Nein! Nein! Nein!');
  });
});


describe('Editor HTTP error handler contract', () => {
  let service: HttpErrorService;
  let signIn: Mock;

  beforeEach(() => {
    signIn = vi.fn();
    service = new HttpErrorService(
      { signIn } as unknown as ConstructorParameters<typeof HttpErrorService>[0],
      { hasSharedSpinner: () => false } as unknown as ConstructorParameters<typeof HttpErrorService>[1]
    );
  });

  it('normalizes a headerless network failure to the legacy service-error status', () => {
    let received: HttpError;
    service.handle(new HttpErrorResponse({ status: 0 })).subscribe({ error: error => received = error });
    expect(received.status).toBe(500);
    expect(received.message).toContain('Sorry, there is a problem');
    expect(signIn).not.toHaveBeenCalled();
  });

  for (const contentType of ['absent', 'text/html', 'application/json']) {
    it(`keeps the legacy fallback for an unauthorised ${contentType} response without a body status`, () => {
      const headers = contentType === 'absent' ? new HttpHeaders() : new HttpHeaders({ 'Content-Type': contentType });
      let received: HttpError;
      service.handle(new HttpErrorResponse({ status: 401, headers, error: {} })).subscribe({ error: error => received = error });
      expect(received.status).toBe(500);
      expect(signIn).not.toHaveBeenCalled();
    });
  }

  it('keeps an explicit JSON body status and callback references', () => {
    const details = { field: 'invalid' };
    const response = new HttpErrorResponse({ status: 500, headers: new HttpHeaders({ 'Content-Type': 'application/json' }), error: { status: 400, details } });
    const result = HttpErrorService.convertToHttpError(response);
    expect(result.status).toBe(400);
    expect(result.details).toBe(details);
  });

  it('retains forbidden and rate-limit mappings during conversion', () => {
    const headers = new HttpHeaders({ 'Content-Type': 'application/json' });
    const forbidden = HttpErrorService.convertToHttpError(new HttpErrorResponse({ status: 403, statusText: 'Forbidden', headers, error: { status: 400 } }));
    const limited = HttpErrorService.convertToHttpError(new HttpErrorResponse({ status: 429, headers }));
    expect(forbidden.status).toBe(403);
    expect(forbidden.error).toBe('Forbidden');
    expect(limited.status).toBe(429);
    expect(limited.error).toContain('rate limited');
  });

  it('keeps the legacy default for status zero on a plain error object', () => {
    const result = HttpErrorService.convertToHttpError({ status: 0, message: 'Network unavailable' });
    expect(result.status).toBe(500);
    expect(result.message).toBe('Network unavailable');
  });

  it('retains the default status for missing errors and errors without status', () => {
    expect(HttpErrorService.convertToHttpError(undefined).status).toBe(500);
    expect(HttpErrorService.convertToHttpError(null).status).toBe(500);
    const result = HttpErrorService.convertToHttpError(new Error('Unavailable'));
    expect(result.status).toBe(500);
    expect(result.message).toBe('Unavailable');
  });

  it('passes an existing HTTP error through unchanged', () => {
    const error = new HttpError();
    expect(HttpErrorService.convertToHttpError(error)).toBe(error);
  });

  it('does not redirect when authentication recovery is disabled', () => {
    let received: HttpError;
    service.handle(new HttpErrorResponse({ status: 401, headers: new HttpHeaders({ 'Content-Type': 'application/json' }), error: { status: 401 } }), false).subscribe({ error: error => received = error });
    expect(received.status).toBe(401);
    expect(signIn).not.toHaveBeenCalled();
  });

  it('keeps the legacy default when direct model conversion has no body status', () => {
    expect(HttpError.from(new HttpErrorResponse({ status: 404, error: {} })).status).toBe(500);
    expect(HttpError.from(new HttpErrorResponse({ status: 0 })).status).toBe(500);

    const unexpectedOnly = new HttpErrorResponse({ error: { additionalContext: 'Synthetic extra field' } });
    const defaults = Object.assign(new HttpError(), { status: 500, timestamp: expect.any(String) });
    expect(HttpError.from(null)).toStrictEqual(defaults);
    expect(HttpError.from(unexpectedOnly)).toStrictEqual(defaults);
  });

  it('converts malformed JSON error bodies to the default HTTP error', () => {
    let received: HttpError;
    service.handle(new HttpErrorResponse({
      headers: new HttpHeaders({ 'Content-Type': 'application/json' }), error: '{notvalidjson}'
    })).subscribe({ error: error => received = error });
    expect(received.status).toBe(500);
    expect(received.error).toBe('Unknown error');
  });

  it('returns the stored error once and clears it for subsequent removals', () => {
    const stored = { status: 422, message: 'Invalid event' } as unknown as HttpError;
    service.setError(stored);
    expect(service.removeError()).toBe(stored);
    expect(service.removeError()).toBeNull();
  });
  for (const status of [404, 502]) for (const contentType of ['absent', 'text/html']) {
    it(`keeps the legacy service-error fallback for ${contentType} transport status ${status}`, () => {
      const headers = contentType === 'absent' ? new HttpHeaders() : new HttpHeaders({ 'Content-Type': contentType });
      let received: HttpError;
      service.handle(new HttpErrorResponse({ status, headers, error: '<html>Gateway failure</html>' }))
        .subscribe({ error: error => received = error });
      expect(received.status).toBe(500);
      expect(received.message).toBe('Sorry, there is a problem with this service. Please try again later.');
      expect(signIn).not.toHaveBeenCalled();
    });
  }

  it('maps the Node refresh rejection envelope to the legacy sign-in contract', () => {
    const headers = new HttpHeaders({ 'Content-Type': 'application/json' });
    let received: HttpError;
    service.handle(new HttpErrorResponse({ status: 401, headers, error: { status: 401, message: 'Unauthorized' } }))
      .subscribe({ error: error => received = error });
    expect(received.status).toBe(401);
    expect(received.message).toBe('Unauthorized');
    expect(signIn).toHaveBeenCalledTimes(1);
  });

  for (const status of [401, 403, 502]) it(`preserves a plain nonzero status ${status} and its message`, () => {
    let received: HttpError;
    service.handle({ status, message: 'Caller-owned failure' }).subscribe({ error: error => received = error });
    expect(received.status).toBe(status);
    expect(received.message).toBe('Caller-owned failure');
    expect(signIn).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
  });

});
