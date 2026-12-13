import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MockRpxTranslatePipe } from '../../projects/core-lib/case/editor-source/lib/shared/test/mock-rpx-translate.pipe';
import { FlagsWithFormGroupPath } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/domain';
import { SelectFlagLocationComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/case-flag/components/select-flag-location/select-flag-location.component';

export const registered = true;

let fixture: ComponentFixture<SelectFlagLocationComponent> | undefined;

function location(
  pathToFlagsFormGroup: string,
  partyName: string | null,
  options: { roleOnCase?: string; groupId?: string } = {}
): FlagsWithFormGroupPath {
  return {
    flags: {
      flagsCaseFieldId: pathToFlagsFormGroup,
      partyName,
      roleOnCase: options.roleOnCase,
      groupId: options.groupId
    },
    pathToFlagsFormGroup
  } as FlagsWithFormGroupPath;
}

describe('Case flag location rendered contracts', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule],
      declarations: [SelectFlagLocationComponent, MockRpxTranslatePipe]
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
  });

  it('renders one radio per party group plus the case-level option and selects the corresponding source entry', () => {
    const flagsData = [
      location('party-one.flags', 'Rose Bank'),
      location('party-two.internal-flags', 'Tom Atin', { roleOnCase: 'Claimant', groupId: 'party-two' }),
      location('party-two.external-flags', 'Tom Atin', { roleOnCase: 'Claimant', groupId: 'party-two' }),
      location('caseFlags', null)
    ];
    fixture = TestBed.createComponent(SelectFlagLocationComponent);
    fixture.componentInstance.formGroup = new FormGroup({});
    fixture.componentInstance.flagsData = flagsData;
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    const radios = Array.from(root.querySelectorAll<HTMLInputElement>('input.govuk-radios__input'));
    const labels = Array.from(root.querySelectorAll<HTMLLabelElement>('label.govuk-radios__label'));

    expect(fixture.componentInstance.filteredFlagsData).toEqual([flagsData[0], flagsData[1], flagsData[3]]);
    expect(radios).toHaveLength(3);
    expect(labels.map(label => label.textContent?.trim().replace(/\s+/g, ' '))).toEqual([
      'Rose Bank', 'Tom Atin (Claimant)', 'Case level'
    ]);
    expect(radios.map(radio => root.querySelector(`label[for="${radio.id}"]`)?.textContent?.trim().replace(/\s+/g, ' ')))
      .toEqual(['Rose Bank', 'Tom Atin (Claimant)', 'Case level']);

    for (const [index, expected] of [flagsData[0], flagsData[1], flagsData[3]].entries()) {
      radios[index].click();
      fixture.detectChanges();
      expect(fixture.componentInstance.formGroup.get('selectedLocation')?.value).toBe(expected);
    }
  });
});
