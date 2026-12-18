import { Component, Input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { InviteUserFormComponent } from '../../projects/core-lib/ui/invitation/public-api';
import { afterEach, expect, it } from 'vitest';

@Component({ selector: 'xuilib-gov-uk-input', template: '', standalone: false })
class GovUkInputStubComponent {
  @Input() public config: unknown;
  @Input() public errorMessage: unknown;
  @Input() public group: FormGroup;
}

@Component({ selector: 'xuilib-invite-permission-form', template: '', standalone: false })
class InvitePermissionStubComponent {
  @Input() public inviteUserForm: FormGroup;
  @Input() public errorMessages: unknown;
}

afterEach(() => TestBed.resetTestingModule());

async function createForm(): Promise<{ fixture: ComponentFixture<InviteUserFormComponent>; form: FormGroup; errors: Record<string, unknown> }> {
  await TestBed.configureTestingModule({
    imports: [ReactiveFormsModule],
    declarations: [InviteUserFormComponent, GovUkInputStubComponent, InvitePermissionStubComponent]
  }).compileComponents();

  const fixture = TestBed.createComponent(InviteUserFormComponent);
  const form = new FormGroup({
    firstName: new FormControl(''),
    lastName: new FormControl(''),
    email: new FormControl(''),
    roles: new FormGroup({})
  });
  const errors = {
    firstName: 'First name error',
    lastName: 'Last name error',
    email: 'Email error',
    roles: { isInvalid: true, messages: ['Roles error'] }
  };
  fixture.componentInstance.inviteUserForm = form;
  fixture.componentInstance.errorMessages = errors;
  fixture.detectChanges();
  return { fixture, form, errors };
}

it('Invitation form forwards exact input configuration, validation messages and form group to each child input', async () => {
  const { fixture, form } = await createForm();
  expect(fixture.nativeElement.getAttribute('data-rpx-xui-core-component')).toBe('invite-user-form');
  const inputs = fixture.debugElement.queryAll(By.directive(GovUkInputStubComponent))
    .map(element => element.componentInstance as GovUkInputStubComponent);

  expect(inputs).toHaveLength(3);
  expect(inputs.map(input => input.config)).toEqual([
    {
      label: 'First name',
      hint: 'Include all middle names.',
      name: 'firstName',
      id: 'firstName',
      type: 'text',
      classes: 'testClass'
    },
    { label: 'Last name', name: 'lastName', id: 'lastName', type: 'text' },
    { label: 'Email address', name: 'email', id: 'email', type: 'email' }
  ]);
  expect(inputs.map(input => input.errorMessage)).toEqual([
    'First name error',
    'Last name error',
    'Email error'
  ]);
  expect(inputs.every(input => input.group === form)).toBe(true);
});

it('Invitation form forwards the roles form and role error to the permission child', async () => {
  const { fixture, form, errors } = await createForm();
  const permission = fixture.debugElement.query(By.directive(InvitePermissionStubComponent))
    .componentInstance as InvitePermissionStubComponent;

  expect(permission.inviteUserForm).toBe(form);
  expect(permission.errorMessages).toBe(errors.roles);
});
