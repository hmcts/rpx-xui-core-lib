import { CommonModule } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { afterEach, describe, expect, it } from 'vitest';

export const registered = true;
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { ReadEmailFieldComponent } from '@hmcts/rpx-xui-core-lib/case/read-fields';

const DEFAULT_EMAIL = Symbol('default email');
type EmailValue = string | null | undefined | typeof DEFAULT_EMAIL;
const fixtures: Array<{ destroy: () => void }> = [];

function caseField(value: EmailValue): CaseField {
  return Object.assign(new CaseField(), {
    id: 'ReadOnlyFieldId',
    label: 'Email address',
    display_context: 'OPTIONAL',
    field_type: { id: 'Email', type: 'Email' },
    value: value === DEFAULT_EMAIL ? 'ccd@hmcts.net' : value
  });
}

async function render(...args: [EmailValue?, FormGroup?]) {
  const value = args.length === 0 ? DEFAULT_EMAIL : args[0];
  const formGroup = args[1];
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule],
    declarations: [ReadEmailFieldComponent]
  }).compileComponents();
  const fixture = TestBed.createComponent(ReadEmailFieldComponent);
  fixtures.push(fixture);
  fixture.componentInstance.caseField = caseField(value);
  fixture.componentInstance.formGroup = formGroup;
  fixture.detectChanges();
  return fixture;
}

describe('Email read-only field migration contracts', () => {
  afterEach(() => {
    try {
      for (const fixture of fixtures.splice(0)) fixture.destroy();
    } finally {
      TestBed.resetTestingModule();
    }
  });

  it('renders the supplied address as a mailto link', async () => {
    const fixture = await render();
    const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement | null;
    expect(link?.getAttribute('href')).toBe('mailto:ccd@hmcts.net');
    expect(link?.textContent).toBe('ccd@hmcts.net');
  });

  it('renders an empty value for undefined', async () => {
    const fixture = await render(undefined);
    expect(fixture.nativeElement.textContent).toBe('');
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
  });

  it('renders an empty value for null', async () => {
    const fixture = await render(null);
    expect(fixture.nativeElement.textContent).toBe('');
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
  });

  it('registers readonly case field value with form group', async () => {
    const formGroup = new FormGroup({});
    const fixture = await render('ccd@hmcts.net', formGroup);

    expect(formGroup.get('ReadOnlyFieldId')?.value).toBe('ccd@hmcts.net');
    expect(fixture.componentInstance.caseField.value).toBe('ccd@hmcts.net');
  });
});
