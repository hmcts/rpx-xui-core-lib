import { firstValueFrom, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { BannersService } from '../../projects/core-lib/case/editor-source/lib/shared/services/banners/banners.service';

describe('BannersService migrated HTTP contracts', () => {
  it('retains repeated jurisdiction ids and CCD media headers and unwraps the returned banners', async () => {
    const banners = [{ bannerDescription: 'Synthetic service notice' }];
    const get = vi.fn(() => of({ banners }));
    const service = new BannersService({ get } as never, { getBannersUrl: () => '/fixture/banners' } as never);
    const result = await firstValueFrom(service.getBanners(['Family', 'A&B', 'Family']));
    expect(result).toBe(banners);
    expect(get).toHaveBeenCalledOnce();
    const [url, options] = get.mock.calls[0] as unknown as [string, { params: URLSearchParams; headers: Headers; observe: string }];
    expect(url).toBe('/fixture/banners');
    expect(options.params.getAll('ids')).toEqual(['Family', 'A&B', 'Family']);
    expect(options.params.toString()).toBe('ids=Family&ids=A%26B&ids=Family');
    expect(options.headers.get('experimental')).toBe('true');
    expect(options.headers.get('Accept')).toBe(BannersService.V2_MEDIATYPE_BANNERS);
    expect(options.headers.get('Content-Type')).toBe('application/json');
    expect(options.observe).toBe('body');
  });

  it('supports an empty jurisdiction selection and an empty banner result', async () => {
    const get = vi.fn(() => of({ banners: [] }));
    const service = new BannersService({ get } as never, { getBannersUrl: () => '/fixture/banners' } as never);
    await expect(firstValueFrom(service.getBanners([]))).resolves.toEqual([]);
    const options = (get.mock.calls[0] as unknown as [string, { params: URLSearchParams }])[1];
    expect(options.params.has('ids')).toBe(false);
  });

  it('preserves transport failures for the caller rather than reporting a successful empty list', async () => {
    const error = new Error('Synthetic banner request failure');
    const get = vi.fn(() => throwError(() => error));
    const service = new BannersService({ get } as never, { getBannersUrl: () => '/fixture/banners' } as never);
    await expect(firstValueFrom(service.getBanners(['Family']))).rejects.toBe(error);
  });
});
