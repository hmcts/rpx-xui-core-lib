import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatInputModule } from '@angular/material/input';
import { BehaviorSubject } from 'rxjs';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { describe, expect, it, vi } from 'vitest';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services';
import { SearchLanguageInterpreterComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/search-language-interpreter/search-language-interpreter.component';

export const registered = true;

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: unknown): unknown { return value; }
}

@Pipe({ name: 'flagFieldDisplay', standalone: false })
class FlagFieldDisplayStub implements PipeTransform {
  transform(value: unknown): unknown { return value; }
}

@Pipe({ name: 'languageInterpreterDisplay', standalone: false })
class LanguageInterpreterDisplayStub implements PipeTransform {
  transform(value: unknown): unknown { return value; }
}

describe('Manual language entry re-entry', () => {
  it('restores the checked toggle and input value when the language page is recreated', async () => {
    const locale = new BehaviorSubject('cy');
    const mainJourney = {};
    const journeyState = {
      addTojourneyCollection: vi.fn(),
      getJourneyCollectionMainObject: () => mainJourney,
      setJourneyState: vi.fn()
    };
    await TestBed.configureTestingModule({
      imports: [CommonModule, MatAutocompleteModule, MatInputModule, ReactiveFormsModule],
      declarations: [SearchLanguageInterpreterComponent, TranslateStub, FlagFieldDisplayStub, LanguageInterpreterDisplayStub],
      providers: [
        { provide: RpxTranslationService, useValue: { get language() { return locale.value; }, language$: locale.asObservable() } },
        { provide: MultipageComponentStateService, useValue: journeyState }
      ],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();

    const formGroup = new FormGroup({ manualLanguageEntry: new FormControl<string | null>(null) });
    const createFixture = (): ComponentFixture<SearchLanguageInterpreterComponent> => {
      const fixture = TestBed.createComponent(SearchLanguageInterpreterComponent);
      fixture.componentRef.setInput('formGroup', formGroup);
      fixture.componentRef.setInput('flagType', { flagCode: 'LANGUAGE', listOfValues: [] });
      fixture.detectChanges();
      return fixture;
    };

    const firstVisit = createFixture();
    (firstVisit.nativeElement.querySelector('#enter-language-manually') as HTMLInputElement).click();
    firstVisit.detectChanges();
    formGroup.get('manualLanguageEntry')?.setValue('Klingon');
    firstVisit.destroy();

    const reentered = createFixture();
    const toggle = reentered.nativeElement.querySelector('#enter-language-manually') as HTMLInputElement;
    const manualInput = reentered.nativeElement.querySelector('#manual-language-entry') as HTMLInputElement;
    expect(toggle.checked).toBe(true);
    expect(manualInput.value).toBe('Klingon');

    toggle.click();
    reentered.detectChanges();
    expect(formGroup.get('manualLanguageEntry')?.value).toBeNull();
    reentered.destroy();
  });
});
