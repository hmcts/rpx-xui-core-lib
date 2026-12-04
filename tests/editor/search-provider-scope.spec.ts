import { createEnvironmentInjector, EnvironmentInjector, importProvidersFrom, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { Store, StoreModule } from '@ngrx/store';
import { EffectsModule } from '@ngrx/effects';
import { connectFixtureViewer } from './search-viewer-session';
import { provideHttpClient } from '@angular/common/http';
import { CaseNotifier, CasesService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { SearchFiltersModule } from '../../projects/core-lib/case/editor-source/lib/shared/components/search-filters/search-filters.module';
import { ProfileNotifier } from '../../projects/core-lib/case/editor-source/lib/shared/services/profile/profile.notifier';
import { ProfileService } from '../../projects/core-lib/case/editor-source/lib/shared/services/profile/profile.service';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services/journey/multipage-component-state.service';

export const registered = true;

describe('Search filters provider scope', () => {
  it('reuses application-owned editor state in a child injector', () => {
    TestBed.configureTestingModule({
      imports: [StoreModule.forRoot({}), EffectsModule.forRoot([])],
      providers: [provideHttpClient(), { provide: CasesService, useValue: {} }]
    });
    const tokens: Type<unknown>[] = [CaseNotifier, ProfileNotifier, ProfileService, MultipageComponentStateService];
    const parent = createEnvironmentInjector(tokens.map(provide => ({ provide, useValue: { applicationState: provide.name } })), TestBed.inject(EnvironmentInjector));
    const child = createEnvironmentInjector([importProvidersFrom(SearchFiltersModule)], parent);
    connectFixtureViewer(child.get(Store));
    try {
      for (const token of tokens) expect(child.get(token)).toBe(parent.get(token));
    } finally {
      child.destroy();
      parent.destroy();
      vi.unstubAllGlobals();
    }
  });
});
