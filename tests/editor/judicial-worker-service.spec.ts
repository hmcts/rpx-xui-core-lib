import { firstValueFrom, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AbstractAppConfig, HttpErrorService, HttpService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { JudicialworkerService } from '@hmcts/rpx-xui-core-lib/case/editor-source';

const apiUrl = 'https://work-allocation.example.test';

describe('JudicialworkerService migration contract', () => {
  const post = vi.fn();
  const setError = vi.fn();
  const service = new JudicialworkerService(
    { post } as unknown as HttpService,
    { getWorkAllocationApiUrl: () => apiUrl } as AbstractAppConfig,
    { setError } as unknown as HttpErrorService
  );

  afterEach(() => {
    post.mockReset();
    setError.mockReset();
  });

  it('posts the requested judicial users and service to Work Allocation', async () => {
    const response = [{ sidam_id: 'judge-1', full_name: 'Alex Judge', email_id: 'alex@example.test', title: 'Judge', knownAs: 'Alex' }];
    post.mockReturnValue(of(response));

    await expect(firstValueFrom(service.getJudicialworkers(['judge-1'], 'IA'))).resolves.toEqual(response);
    expect(post).toHaveBeenCalledWith(`${apiUrl}/getJudicialUsers`, {
      userIds: ['judge-1'], services: ['IA']
    });
  });

  it('records and rethrows a failed judicial-user request', async () => {
    const failure = new Error('judicial user lookup failed');
    post.mockReturnValue(throwError(() => failure));

    await expect(firstValueFrom(service.getJudicialworkers(['judge-1'], 'IA'))).rejects.toBe(failure);
    expect(setError).toHaveBeenCalledWith(failure);
  });
});
