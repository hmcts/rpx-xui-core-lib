import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { LocationService } from '@hmcts/rpx-xui-core-lib/reference/locations';
import { RefDataService } from '@hmcts/rpx-xui-core-lib/reference/ref-data';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { SearchLocationComponent, SearchLocationModule } from '@hmcts/rpx-xui-core-lib/ui/search-location';
import { afterEach, describe, expect, it } from 'vitest';

describe('SearchLocation rendered input contract', () => {
  afterEach(() => TestBed.resetTestingModule());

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
    input.value = 'MARCUS';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(component.searchTermFormControl.value).toBe('MARCUS');
    expect(terms).toEqual(['MARCUS']);
    expect(changes).toBe(1);
  });
});
