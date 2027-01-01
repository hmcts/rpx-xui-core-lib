import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services';
import { UpdateFlagComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/update-flag/update-flag.component';
import {
  CaseFlagDisplayContextParameter, CaseFlagFormFields, CaseFlagStatus, UpdateFlagErrorMessage
} from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';

export const registered = true;

const translatedInputs: unknown[] = [];

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslateProbe implements PipeTransform {
  transform(value: unknown): unknown {
    translatedInputs.push(value);
    return value;
  }
}

@Pipe({ name: 'updateFlagTitleDisplay', standalone: false })
class UpdateFlagTitleDisplayStub implements PipeTransform {
  transform(value: unknown): unknown { return value; }
}

async function renderFlag(flagDetail: Record<string, unknown>): Promise<ComponentFixture<UpdateFlagComponent>> {
  const selectedFlag = {
    flagDetailDisplay: { visibility: 'Internal', flagDetail },
    pathToFlagsFormGroup: 'flags'
  };
  const formGroup = new FormGroup({ selectedManageCaseLocation: new FormControl(selectedFlag) });
  const fixture = TestBed.createComponent(UpdateFlagComponent);
  fixture.componentRef.setInput('formGroup', formGroup);
  fixture.componentRef.setInput('displayContextParameter', CaseFlagDisplayContextParameter.UPDATE_2_POINT_1);
  fixture.detectChanges();
  return fixture;
}

describe('Flag update dynamic display text', () => {
  let language: BehaviorSubject<'en' | 'cy'>;

  beforeEach(async () => {
    translatedInputs.length = 0;
    language = new BehaviorSubject<'en' | 'cy'>('en');
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule],
      declarations: [UpdateFlagComponent, TranslateProbe, UpdateFlagTitleDisplayStub],
      providers: [
        { provide: RpxTranslationService, useValue: {
          get language() { return language.value; },
          language$: language.asObservable()
        } },
        { provide: MultipageComponentStateService, useValue: { addTojourneyCollection: vi.fn(), setJourneyState: vi.fn() } }
      ],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
  });

  it('shows free-text language details without sending them through translation', async () => {
    const language = 'Klingon <img src=x onerror=alert(1)>';
    const fixture = await renderFlag({ name: 'Language interpreter', subTypeValue: language, status: CaseFlagStatus.ACTIVE });
    const title = fixture.nativeElement.querySelector('.govuk-label-wrapper label') as HTMLLabelElement;
    const statusHeading = (fixture.nativeElement as HTMLElement).querySelector('fieldset > legend #update-flag-status-heading');

    expect(title.textContent).toContain(language);
    expect(statusHeading?.textContent?.trim()).toBe(`Update flag "Language interpreter, ${language}" status`);
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(translatedInputs.some(value => typeof value === 'string' && value.includes(language))).toBe(false);
    fixture.destroy();
  });

  it('switches status reason languages in the open form and validates both ordinary drafts on Next', async () => {
    const savedWelshReason = 'e'.repeat(201);
    const fixture = await renderFlag({
      name: 'Support',
      status: CaseFlagStatus.ACTIVE,
      flagUpdateComment: 'Saved English reason',
      flagUpdateComment_cy: savedWelshReason
    });
    const component = fixture.componentInstance;
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const reason = () => (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLTextAreaElement>('#flagStatusReasonChange')!;
    const enterReason = (value: string) => {
      const input = reason();
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const switchLanguage = (next: 'en' | 'cy') => {
      language.next(next);
      fixture.detectChanges();
    };
    try {
      expect(reason().value).toBe('Saved English reason');
      const translationNeeded = component.formGroup.get(CaseFlagFormFields.IS_WELSH_TRANSLATION_NEEDED)!;
      translationNeeded.setValue(true);
      translationNeeded.markAsDirty();
      switchLanguage('cy');
      expect(reason().value).toBe(savedWelshReason);
      switchLanguage('en');
      component.next();
      expect(component.errorMessages).toEqual([]);

      const overlengthEnglish = 'x'.repeat(201);
      enterReason(overlengthEnglish);
      switchLanguage('cy');
      expect(reason().value).toBe(savedWelshReason);
      enterReason('Rheswm Cymraeg drafft');
      component.next();
      fixture.detectChanges();

      expect(component.errorMessages).toEqual([{
        title: '',
        description: UpdateFlagErrorMessage.STATUS_REASON_CHAR_LIMIT_EXCEEDED,
        fieldId: CaseFlagFormFields.STATUS_CHANGE_REASON
      }]);
      expect(reason().value).toBe(overlengthEnglish);
      expect(reason().lang).toBe('en');

      enterReason('Draft English reason');
      component.next();
      expect(component.errorMessages).toEqual([]);
      switchLanguage('en');
      expect(reason().value).toBe('Draft English reason');
      switchLanguage('cy');
      expect(reason().value).toBe('Rheswm Cymraeg drafft');

      const formGroup = component.formGroup;
      expect(formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.value).toBe('Draft English reason');
      expect(formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)?.value).toBe('Rheswm Cymraeg drafft');
      expect(formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON)?.dirty).toBe(true);
      expect(formGroup.get(CaseFlagFormFields.STATUS_CHANGE_REASON_WELSH)?.dirty).toBe(true);
    } finally {
      scroll.mockRestore();
      fixture.destroy();
    }
  });

  it('shows free-text flag descriptions without sending them through translation', async () => {
    const description = 'Private support note <img src=x onerror=alert(1)>';
    const fixture = await renderFlag({ name: 'Other', otherDescription: description, status: CaseFlagStatus.ACTIVE });
    const title = fixture.nativeElement.querySelector('.govuk-label-wrapper label') as HTMLLabelElement;
    const statusHeading = (fixture.nativeElement as HTMLElement).querySelector('fieldset > legend #update-flag-status-heading');

    expect(title.textContent).toContain(description);
    expect(statusHeading?.textContent?.trim()).toBe(`Update flag "Other, ${description}" status`);
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(translatedInputs.some(value => typeof value === 'string' && value.includes(description))).toBe(false);
    fixture.destroy();
  });
});
