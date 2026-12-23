import { CommonModule } from '@angular/common';
import { Component, Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule, FormGroup } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatInputModule } from '@angular/material/input';
import { BehaviorSubject, of } from 'rxjs';
import { vi } from 'vitest';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { FlagFieldDisplayPipe } from '../../projects/core-lib/case/flags-read/lib/case-flag/pipes/flag-field-display.pipe';
import { LanguageInterpreterDisplayPipe } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/pipes/language-interpreter-display.pipe';
import { SearchLanguageInterpreterComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/search-language-interpreter/search-language-interpreter.component';
import { SelectFlagTypeComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/select-flag-type/select-flag-type.component';
import type { CaseFlagState } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/domain';
import { CaseFlagRefdataService, MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services';

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateStub implements PipeTransform {
  transform(value: unknown): unknown { return value; }
}

export type FlagParityLocale = 'en' | 'cy';

@Component({
  standalone: false,
  template: `<ccd-select-flag-type #selection [formGroup]="formGroup" [jurisdiction]="'TEST'"
      [caseTypeId]="'case-type'" [hmctsServiceId]="'service-1'" (caseFlagStateEmitter)="lastFlagState = $event"
      [selectedFlagsLocation]="selectedFlagsLocation">
    </ccd-select-flag-type>
    <button id="continue-flag-selection" type="button" (click)="selection.next()">Continue</button>`
})
class FlagSelectionEventHost {
  public lastFlagState?: CaseFlagState;
  public formGroup = new FormGroup({});
  public selectedFlagsLocation = { flags: { flagsCaseFieldId: 'partyFlags' } } as never;
}

export async function createFlagSelectionEventHost() {
  const getCaseFlagsRefdata = vi.fn(() => of([{ name: 'Root', childFlags: [
    { name: 'Reasonable adjustment', name_cy: 'Addasiad rhesymol', flagCode: 'RA', isParent: true,
      flagComment: false, Path: ['Root'], childFlags: [{ name: 'Child', flagCode: 'CHILD', isParent: false, Path: ['Root', 'Reasonable adjustment'] }] },
    { name: 'Potentially suicidal', name_cy: 'Potensial hunanladdol', flagCode: 'PF0003', isParent: false,
      flagComment: false, Path: ['Root'] },
    { name: 'Other', name_cy: 'Arall', flagCode: 'OT0001', isParent: false, flagComment: true, Path: ['Root'] }
  ] }]));
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [ReactiveFormsModule],
    declarations: [FlagSelectionEventHost, SelectFlagTypeComponent, FlagFieldDisplayPipe, TranslateStub],
    providers: [
      { provide: CaseFlagRefdataService, useValue: {
        getCaseFlagsRefdata,
        getHmctsServiceDetailsByCaseType: vi.fn(() => of([{ service_code: 'resolved-service' }])),
        getHmctsServiceDetailsByServiceName: vi.fn(() => of([{ service_code: 'resolved-service' }]))
      } },
      { provide: MultipageComponentStateService, useValue: {
        getJourneyCollection: () => [{ journeyPreviousPageNumber: 1, journeyPageNumber: 2 }],
        addTojourneyCollection: vi.fn()
      } },
      { provide: RpxTranslationService, useValue: { language$: of('en'), language: 'en' } }
    ]
  }).compileComponents();
  const fixture = TestBed.createComponent(FlagSelectionEventHost);
  fixture.detectChanges();
  return { fixture };
}

export function createFlagSelectionHost(options: {
  external?: boolean;
  caseLevel?: boolean;
  visibilityFeature?: boolean;
  locale?: FlagParityLocale;
  useCaseTypeLookup?: boolean;
} = {}): Promise<{
  fixture: ComponentFixture<SelectFlagTypeComponent>;
  component: SelectFlagTypeComponent;
  language: BehaviorSubject<FlagParityLocale>;
  refdata: ReturnType<typeof vi.fn>;
  serviceLookup: ReturnType<typeof vi.fn>;
}> {
  return createSelectFlagHost(options);
}

async function createSelectFlagHost(options: {
  external?: boolean;
  caseLevel?: boolean;
  visibilityFeature?: boolean;
  locale?: FlagParityLocale;
  useCaseTypeLookup?: boolean;
}): Promise<{
  fixture: ComponentFixture<SelectFlagTypeComponent>;
  component: SelectFlagTypeComponent;
  language: BehaviorSubject<FlagParityLocale>;
  refdata: ReturnType<typeof vi.fn>;
  serviceLookup: ReturnType<typeof vi.fn>;
}> {
  const language = new BehaviorSubject<FlagParityLocale>(options.locale ?? 'en');
  const getCaseFlagsRefdata = vi.fn(() => of([{ name: 'Root', childFlags: [
    { name: 'Reasonable adjustment', name_cy: 'Addasiad rhesymol', flagCode: 'RA', isParent: true,
      flagComment: false, Path: ['Root'], childFlags: [{ name: 'Child', flagCode: 'CHILD', isParent: false, Path: ['Root', 'Reasonable adjustment'] }] },
    { name: 'Potentially suicidal', name_cy: 'Potensial hunanladdol', flagCode: 'PF0003', isParent: false,
      flagComment: false, Path: ['Root'] },
    { name: 'Other', name_cy: 'Arall', flagCode: 'OT0001', isParent: false, flagComment: true, Path: ['Root'] }
  ] }]));
  const getHmctsServiceDetailsByCaseType = vi.fn(() => of([{ service_code: 'resolved-service' }]));
  const multipageState = {
    getJourneyCollection: () => [{ journeyPreviousPageNumber: 1, journeyPageNumber: 2 }],
    addTojourneyCollection: vi.fn()
  };
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [ReactiveFormsModule],
    declarations: [SelectFlagTypeComponent, FlagFieldDisplayPipe, TranslateStub],
    providers: [
      { provide: CaseFlagRefdataService, useValue: {
        getCaseFlagsRefdata,
        getHmctsServiceDetailsByCaseType,
        getHmctsServiceDetailsByServiceName: vi.fn(() => of([{ service_code: 'resolved-service' }]))
      } },
      { provide: MultipageComponentStateService, useValue: multipageState },
      { provide: RpxTranslationService, useValue: { language$: language.asObservable(), get language() { return language.value; } } }
    ]
  }).compileComponents();
  const fixture = TestBed.createComponent(SelectFlagTypeComponent);
  const component = fixture.componentInstance;
  component.formGroup = new FormGroup({});
  component.jurisdiction = 'TEST';
  component.caseTypeId = 'case-type';
  component.hmctsServiceId = options.useCaseTypeLookup ? undefined : 'service-1';
  component.isDisplayContextParameterExternal = options.external ?? false;
  component.isDisplayContextParameter2Point1Enabled = options.visibilityFeature ?? false;
  component.selectedFlagsLocation = { flags: { flagsCaseFieldId: options.caseLevel ? 'caseFlags' : 'partyFlags' } } as never;
  vi.spyOn(component, 'addState').mockImplementation(() => undefined);
  fixture.detectChanges();
  return { fixture, component, language, refdata: getCaseFlagsRefdata, serviceLookup: getHmctsServiceDetailsByCaseType };
}

export async function createInterpreterHost(options: {
  locale?: FlagParityLocale;
  languages?: Array<{ key: string; value: string; value_cy?: string }>;
} = {}): Promise<{
  fixture: ComponentFixture<SearchLanguageInterpreterComponent>;
  component: SearchLanguageInterpreterComponent;
  language: BehaviorSubject<FlagParityLocale>;
}> {
  const language = new BehaviorSubject<FlagParityLocale>(options.locale ?? 'en');
  const multipageState = {
    addTojourneyCollection: vi.fn(),
    getJourneyCollectionMainObject: () => ({}),
    setJourneyState: vi.fn()
  };
  TestBed.resetTestingModule();
  await TestBed.configureTestingModule({
    imports: [CommonModule, MatAutocompleteModule, MatInputModule, ReactiveFormsModule],
    declarations: [SearchLanguageInterpreterComponent, FlagFieldDisplayPipe, LanguageInterpreterDisplayPipe, TranslateStub],
    providers: [
      { provide: MultipageComponentStateService, useValue: multipageState },
      { provide: RpxTranslationService, useValue: { language$: language.asObservable(), get language() { return language.value; } } }
    ]
  }).compileComponents();
  const fixture = TestBed.createComponent(SearchLanguageInterpreterComponent);
  const component = fixture.componentInstance;
  component.formGroup = new FormGroup({});
  component.flagType = {
    name: 'Language Interpreter', name_cy: 'Cyfieithydd', flagCode: 'PF0015', listOfValues: options.languages ?? []
  } as never;
  fixture.detectChanges();
  return { fixture, component, language };
}

export function typeInterpreterSearch(host: Awaited<ReturnType<typeof createInterpreterHost>>, value: string): void {
  const input = host.fixture.nativeElement.querySelector('.search-language__input') as HTMLInputElement;
  input.dispatchEvent(new Event('focusin'));
  input.value = value;
  input.dispatchEvent(new Event('input'));
  host.fixture.detectChanges();
}
