import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA, Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { MultipageComponentStateService } from '../../projects/core-lib/case/editor-source/lib/shared/services';
import { UpdateFlagComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/update-flag/update-flag.component';
import { CaseFlagDisplayContextParameter, CaseFlagStatus } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/enums';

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
  beforeEach(async () => {
    translatedInputs.length = 0;
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule],
      declarations: [UpdateFlagComponent, TranslateProbe, UpdateFlagTitleDisplayStub],
      providers: [
        { provide: RpxTranslationService, useValue: { language: 'en' } },
        { provide: MultipageComponentStateService, useValue: { addTojourneyCollection: vi.fn(), setJourneyState: vi.fn() } }
      ],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
  });

  it('shows free-text language details without sending them through translation', async () => {
    const language = 'Klingon <img src=x onerror=alert(1)>';
    const fixture = await renderFlag({ name: 'Language interpreter', subTypeValue: language, status: CaseFlagStatus.ACTIVE });
    const title = fixture.nativeElement.querySelector('.govuk-label-wrapper label') as HTMLLabelElement;

    expect(title.textContent).toContain(language);
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(translatedInputs.some(value => typeof value === 'string' && value.includes(language))).toBe(false);
    fixture.destroy();
  });

  it('shows free-text flag descriptions without sending them through translation', async () => {
    const description = 'Private support note <img src=x onerror=alert(1)>';
    const fixture = await renderFlag({ name: 'Other', otherDescription: description, status: CaseFlagStatus.ACTIVE });
    const title = fixture.nativeElement.querySelector('.govuk-label-wrapper label') as HTMLLabelElement;

    expect(title.textContent).toContain(description);
    expect(fixture.nativeElement.querySelector('img')).toBeNull();
    expect(translatedInputs.some(value => typeof value === 'string' && value.includes(description))).toBe(false);
    fixture.destroy();
  });
});
