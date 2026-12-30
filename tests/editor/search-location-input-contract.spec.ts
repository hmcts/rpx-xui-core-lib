import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { LocationService } from '@hmcts/rpx-xui-core-lib/reference/locations';
import { RefDataService } from '@hmcts/rpx-xui-core-lib/reference/ref-data';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { SearchLocationComponent, SearchLocationModule } from '@hmcts/rpx-xui-core-lib/ui/search-location';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('SearchLocation rendered input contract', () => {
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('updates the control and emits both public search events from a real input event', async () => {
    await TestBed.configureTestingModule({
      imports: [NoopAnimationsModule, SearchLocationModule],
      providers: [
        { provide: LocationService, useValue: { getAllLocations: () => of([]) } },
        { provide: RefDataService, useValue: { getLocationsByServiceCodes: () => of([]) } },
        { provide: SessionStorageService, useValue: { getItem: (): string | null => null } },
        { provide: RpxTranslationService, useValue: { getTranslation$: (phrase: string) => of(phrase) } }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(SearchLocationComponent);
    const component = fixture.componentInstance;
    const terms: string[] = [];
    let changes = 0;
    component.locationTermSearchInputChanged.subscribe(term => terms.push(term));
    component.searchLocationChanged.subscribe(() => changes++);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    const legacyDigit = new KeyboardEvent('keydown', { bubbles: true, cancelable: true });
    Object.defineProperty(legacyDigit, 'key', { value: undefined });
    Object.defineProperty(legacyDigit, 'keyCode', { value: 49 });
    input.dispatchEvent(legacyDigit);
    expect(legacyDigit.defaultPrevented).toBe(true);

    const legacyLetter = new KeyboardEvent('keydown', { bubbles: true, cancelable: true });
    Object.defineProperty(legacyLetter, 'key', { value: undefined });
    Object.defineProperty(legacyLetter, 'keyCode', { value: 65 });
    input.dispatchEvent(legacyLetter);
    expect(legacyLetter.defaultPrevented).toBe(false);

    input.value = 'MARCUS';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(component.searchTermFormControl.value).toBe('MARCUS');
    expect(terms).toEqual(['MARCUS']);
    expect(changes).toBe(1);
  });

  it('waits 300ms before querying for a valid term', async () => {
    const getAllLocations = vi.fn(() => of([]));
    await TestBed.configureTestingModule({
      imports: [NoopAnimationsModule, SearchLocationModule],
      providers: [
        { provide: LocationService, useValue: { getAllLocations } },
        { provide: RefDataService, useValue: { getLocationsByServiceCodes: () => of([]) } },
        { provide: SessionStorageService, useValue: { getItem: (): string | null => null } },
        { provide: RpxTranslationService, useValue: { getTranslation$: (phrase: string) => of(phrase) } }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(SearchLocationComponent);
    fixture.detectChanges();
    const component = fixture.componentInstance;
    vi.useFakeTimers();

    try {
      component.searchTermFormControl.setValue('MARCUS');
      expect(getAllLocations).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(299);
      expect(getAllLocations).not.toHaveBeenCalled();

      await vi.advanceTimersByTimeAsync(1);
      expect(getAllLocations).toHaveBeenCalledOnce();
      expect(getAllLocations).toHaveBeenCalledWith(
        'api/locations/getLocations', '', '', 'MARCUS', undefined
      );
    } finally {
      fixture.destroy();
      vi.useRealTimers();
    }
  });
});
