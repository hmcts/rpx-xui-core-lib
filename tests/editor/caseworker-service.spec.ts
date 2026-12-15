import { firstValueFrom, of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AbstractAppConfig, HttpErrorService, HttpService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { CaseworkerService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { Caseworker } from '../../projects/core-lib/case/read-fields/lib/shared/domain/work-allocation/case-worker.model';

const apiUrl = 'https://work-allocation.example.test';
const worker = (overrides: Partial<Caseworker> = {}): Caseworker => ({
  idamId: 'staff-1', firstName: 'Alex', lastName: 'Admin', email: 'alex@example.test',
  location: null, roleCategories: ['ADMIN'], ...overrides
});

describe('CaseworkerService migration contract', () => {
  const post = vi.fn();
  const setError = vi.fn();
  const service = new CaseworkerService(
    { post } as unknown as HttpService,
    { getWorkAllocationApiUrl: () => apiUrl } as AbstractAppConfig,
    { setError } as unknown as HttpErrorService
  );

  afterEach(() => {
    post.mockReset();
    setError.mockReset();
  });

  it('looks up a caseworker by IDAM id using the Work Allocation endpoint', async () => {
    const result = worker();
    post.mockReturnValue(of(result));

    await expect(firstValueFrom(service.getUserByIdamId(result.idamId))).resolves.toEqual(result);
    expect(post).toHaveBeenCalledWith(`${apiUrl}/caseworker/getUserByIdamId`, { idamId: result.idamId });
  });

  it('records and rethrows a failed caseworker lookup', async () => {
    const failure = new Error('lookup failed');
    post.mockReturnValue(throwError(() => failure));

    await expect(firstValueFrom(service.getUserByIdamId('staff-1'))).rejects.toBe(failure);
    expect(setError).toHaveBeenCalledWith(failure);
  });

  it('posts the requested services and search term when searching staff', async () => {
    post.mockReturnValue(of([]));

    await expect(firstValueFrom(service.searchStaffUsers(['service-a', 'service-b'], 'alex', ['ADMIN'])))
      .resolves.toEqual([]);
    expect(post).toHaveBeenCalledWith(`${apiUrl}/caseworker/getUsersByServiceName`, {
      services: ['service-a', 'service-b'], term: 'alex'
    });
  });

  it('returns staff in the requested role category with the Core display shape', async () => {
    post.mockReturnValue(of([
      worker(),
      worker({ idamId: 'staff-2', firstName: 'Casey', lastName: 'CTSC', roleCategories: ['CTSC'] }),
      worker({ idamId: 'staff-3', firstName: 'Morgan', lastName: 'Both', roleCategories: ['ADMIN', 'CTSC'] })
    ]));

    await expect(firstValueFrom(service.searchStaffUsers(['service-a'], '', ['CTSC'])))
      .resolves.toEqual([
        { idamId: 'staff-2', displayName: 'Casey CTSC', emailId: 'alex@example.test' },
        { idamId: 'staff-3', displayName: 'Morgan Both', emailId: 'alex@example.test' }
      ]);
  });

  it('includes a user once when matching multiple requested role categories', async () => {
    post.mockReturnValue(of([
      worker({ roleCategories: ['ADMIN', 'CTSC'] }),
      worker({ idamId: 'staff-2', roleCategories: ['LEGAL_OPERATIONS'] })
    ]));

    await expect(firstValueFrom(service.searchStaffUsers(['service-a'], '', ['ADMIN', 'CTSC'])))
      .resolves.toEqual([{ idamId: 'staff-1', displayName: 'Alex Admin', emailId: 'alex@example.test' }]);
  });

  it('filters names case-insensitively after role filtering', async () => {
    post.mockReturnValue(of([
      worker(),
      worker({ idamId: 'staff-2', firstName: 'Alex', lastName: 'Other', roleCategories: ['CTSC'] }),
      worker({ idamId: 'staff-3', firstName: 'Jordan', lastName: 'Admin' })
    ]));

    await expect(firstValueFrom(service.searchStaffUsers(['service-a'], 'aLeX', ['ADMIN'])))
      .resolves.toEqual([{ idamId: 'staff-1', displayName: 'Alex Admin', emailId: 'alex@example.test' }]);
  });

  it('trims display names and omits absent email values', async () => {
    post.mockReturnValue(of([worker({ firstName: ' Alex ', lastName: ' ', email: undefined as unknown as string })]));

    await expect(firstValueFrom(service.searchStaffUsers(['service-a'], 'alex', ['ADMIN'])))
      .resolves.toEqual([{ idamId: 'staff-1', displayName: 'Alex' }]);
  });

  it('returns no users when the role and name filters do not match', async () => {
    post.mockReturnValue(of([worker()]));

    await expect(firstValueFrom(service.searchStaffUsers(['service-a'], 'nobody', ['LEGAL_OPERATIONS'])))
      .resolves.toEqual([]);
  });

  it('returns only ADMIN users for an ADMIN-only search, including users with multiple roles', async () => {
    post.mockReturnValue(of([
      worker({ idamId: 'admin-only', roleCategories: ['ADMIN'] }),
      worker({ idamId: 'ctsc-only', roleCategories: ['CTSC'] }),
      worker({ idamId: 'admin-and-ctsc', roleCategories: ['ADMIN', 'CTSC'] })
    ]));

    await expect(firstValueFrom(service.searchStaffUsers(['service-a'], '', ['ADMIN'])))
      .resolves.toEqual([
        { idamId: 'admin-only', displayName: 'Alex Admin', emailId: 'alex@example.test' },
        { idamId: 'admin-and-ctsc', displayName: 'Alex Admin', emailId: 'alex@example.test' }
      ]);
  });

  it('returns an empty list when the staff cache has no users', async () => {
    post.mockReturnValue(of([]));

    await expect(firstValueFrom(service.searchStaffUsers(['service-a'], 'alex', ['ADMIN'])))
      .resolves.toEqual([]);
  });

  it('records and rethrows a failed staff search', async () => {
    const failure = new Error('staff search failed');
    post.mockReturnValue(throwError(() => failure));

    await expect(firstValueFrom(service.searchStaffUsers(['service-a'], 'alex', ['ADMIN'])))
      .rejects.toBe(failure);
    expect(setError).toHaveBeenCalledWith(failure);
  });
});
