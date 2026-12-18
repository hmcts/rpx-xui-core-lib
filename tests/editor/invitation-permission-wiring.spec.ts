import { TestBed } from '@angular/core/testing';
import { FormControl, FormControlName, FormGroup, FormGroupName } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import {
  GovUkCheckboxComponent,
  GovUkFieldsetComponent,
  GovUkFormGroupWrapperComponent,
  InvitationModule,
  InviteUserPermissionComponent
} from '../../projects/core-lib/ui/invitation/public-api';
import { of } from 'rxjs';
import { afterEach, expect, it } from 'vitest';

afterEach(() => TestBed.resetTestingModule());

it('Invitation forwards permission errors and preselects each role independently', async () => {
  await TestBed.configureTestingModule({
    imports: [InvitationModule],
    providers: [{
      provide: RpxTranslationService,
      useValue: { getTranslation$: (phrase: string) => of(phrase) }
    }]
  }).compileComponents();

  const roles = new FormGroup({
    'pui-case-manager': new FormControl(false),
    'pui-user-manager': new FormControl(false),
    'pui-organisation-manager': new FormControl(false),
    'pui-finance-manager': new FormControl(false)
  });
  const error = { isInvalid: true, messages: ['Choose at least one permission'] };
  const fixture = TestBed.createComponent(InviteUserPermissionComponent);
  fixture.componentRef.setInput('inviteUserForm', new FormGroup({ roles }));
  fixture.componentRef.setInput('errorMessages', error);
  fixture.detectChanges();

  const wrapper = fixture.debugElement.query(By.directive(GovUkFormGroupWrapperComponent));
  expect(wrapper.nativeElement.getAttribute('data-rpx-xui-core-component')).toBe('gov-uk-form-group-wrapper');
  expect(wrapper.injector.get(FormGroupName).control).toBe(roles);
  const wrapperComponent = wrapper.componentInstance as GovUkFormGroupWrapperComponent;
  expect(wrapperComponent.error).toBe(error);
  expect(wrapperComponent.config).toMatchObject({
    key: 'roles',
    legend: 'Permissions',
    hint: 'Choose what the user will be able to do. You can change this later.'
  });

  const cases = [
    { input: 'isPuiCaseManager', role: 'pui-case-manager', label: 'Manage Cases' },
    { input: 'isPuiUserManager', role: 'pui-user-manager', label: 'Manage Users' },
    { input: 'isPuiOrganisationManager', role: 'pui-organisation-manager', label: 'Manage Organisation' }
  ];
  const fieldset = wrapper.query(By.directive(GovUkFieldsetComponent));
  expect(fieldset.nativeElement.getAttribute('data-rpx-xui-core-component')).toBe('gov-uk-fieldset');
  const checkboxes = fixture.debugElement.queryAll(By.directive(GovUkCheckboxComponent)).map(element => {
    const input = element.query(By.css('input[type="checkbox"]'));
    return {
      host: element.nativeElement as HTMLElement,
      component: element.componentInstance as GovUkCheckboxComponent,
      nativeInput: input.nativeElement as HTMLInputElement,
      formControl: input.injector.get(FormControlName).control
    };
  });
  expect(checkboxes.every(({ host }) => host.getAttribute('data-rpx-xui-core-component') === 'gov-uk-checkbox')).toBe(true);
  expect(checkboxes.map(({ component }) => [component.config.value, component.config.label]))
    .toEqual(cases.map(({ role, label }) => [role, label]));
  expect(checkboxes.every(({ component }) => component.group === roles)).toBe(true);
  checkboxes.forEach(({ formControl }, index) => {
    expect(formControl).toBe(roles.get(cases[index].role));
  });

  for (const { input, role } of cases) {
    fixture.componentRef.setInput(input, true);
    fixture.detectChanges();
    expect(checkboxes.filter(({ nativeInput }) => nativeInput.checked).map(({ component }) => component.config.value))
      .toEqual([role]);
    fixture.componentRef.setInput(input, false);
  }

  fixture.componentRef.setInput('isPuiCaseManager', true);
  fixture.componentRef.setInput('isPuiUserManager', true);
  fixture.componentRef.setInput('isPuiOrganisationManager', false);
  fixture.detectChanges();

  expect(checkboxes.map(({ component }) => component.isChecked)).toEqual([true, true, false]);
  expect(checkboxes.map(({ nativeInput }) => nativeInput.checked)).toEqual([true, true, false]);
  for (const { component } of checkboxes) expect(component.group).toBe(roles);
});
