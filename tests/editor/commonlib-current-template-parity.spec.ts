import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterModule } from '@angular/router';
import { of } from 'rxjs';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { SharedCase, UserDetails } from '@hmcts/rpx-xui-core-lib/case/sharing';
import { CaseSharingStateService } from '@hmcts/rpx-xui-core-lib/case/sharing-state';
import {
  SelectedCaseComponent,
  SelectedCaseConfirmComponent,
  SelectedCaseModule
} from '@hmcts/rpx-xui-core-lib/case/selected-case';
import { HmctsPrimaryNavigationComponent, HmctsPrimaryNavigationModule } from '@hmcts/rpx-xui-core-lib/ui/hmcts-primary-navigation';
import { UserListComponent, UserListModule } from '@hmcts/rpx-xui-core-lib/ui/user-list';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const selectedUser: UserDetails = {
  email: 'alex@example.test',
  firstName: 'Alex',
  idamId: 'user-1',
  lastName: 'Example'
};

describe('CommonLib current-template parity', () => {
  let fixture:
    | ComponentFixture<SelectedCaseComponent>
    | ComponentFixture<SelectedCaseConfirmComponent>
    | ComponentFixture<UserListComponent>
    | ComponentFixture<HmctsPrimaryNavigationComponent>
    | undefined;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        CommonModule,
        RouterModule.forRoot([]),
        SelectedCaseModule,
        UserListModule,
        HmctsPrimaryNavigationModule
      ],
      providers: [{
        provide: RpxTranslationService,
        useValue: {
          getTranslation$: (value: string) => of(value),
          getTranslationWithReplacements$: (value: string) => of(value),
          getTranslationWithYesOrNo$: (value: string) => of(value)
        }
      }]
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    TestBed.resetTestingModule();
  });

  it('renders the selected-case access table with its hidden accessible caption', () => {
    const sharedCase: SharedCase = {
      caseId: 'case-1',
      caseTitle: 'Example case',
      sharedWith: [selectedUser],
      pendingShares: [],
      pendingUnshares: []
    };
    TestBed.inject(CaseSharingStateService).setCases([sharedCase]);
    const rendered = TestBed.createComponent(SelectedCaseComponent);
    fixture = rendered;
    rendered.componentRef.setInput('sharedCase', sharedCase);
    rendered.componentRef.setInput('caseCount', 1);
    rendered.detectChanges();

    const caption = rendered.nativeElement.querySelector('table.govuk-table caption') as HTMLTableCaptionElement;
    expect(caption.textContent?.trim()).toBe('Users with access to this case');
    expect(caption.classList.contains('govuk-visually-hidden')).toBe(true);
  });

  it('renders the selected-case confirmation table with its hidden accessible caption', () => {
    const sharedCase: SharedCase = {
      caseId: 'case-2',
      caseTitle: 'Pending case',
      sharedWith: [],
      pendingShares: [selectedUser],
      pendingUnshares: []
    };
    const rendered = TestBed.createComponent(SelectedCaseConfirmComponent);
    fixture = rendered;
    rendered.componentRef.setInput('sharedCase', sharedCase);
    rendered.detectChanges();

    const caption = rendered.nativeElement.querySelector('table.govuk-table caption') as HTMLTableCaptionElement;
    expect(caption.textContent?.trim()).toBe('Pending case access changes');
    expect(caption.classList.contains('govuk-visually-hidden')).toBe(true);
  });

  it('renders the GOV.UK table-head class on the user-list header', () => {
    const rendered = TestBed.createComponent(UserListComponent);
    fixture = rendered;
    rendered.componentRef.setInput('users', [{ fullName: 'Alex Example', email: 'alex@example.test', status: 'Active' }]);
    rendered.componentRef.setInput('currentPageNumber', 1);
    rendered.componentRef.setInput('pageTotalSize', 1);
    rendered.detectChanges();

    const head = rendered.nativeElement.querySelector('thead') as HTMLTableSectionElement;
    expect(head.classList.contains('govuk-table__head')).toBe(true);
  });

  it('renders markup-like primary-navigation labels as literal text', () => {
    const rendered = TestBed.createComponent(HmctsPrimaryNavigationComponent);
    fixture = rendered;
    rendered.componentRef.setInput('userLoggedIn', true);
    rendered.componentRef.setInput('items', [{ active: true, href: '/cases', text: '<strong>Cases</strong>' }]);
    rendered.detectChanges();

    const link = rendered.nativeElement.querySelector('.hmcts-primary-navigation__link') as HTMLAnchorElement;
    expect(link.textContent?.trim()).toBe('<strong>Cases</strong>');
    expect(link.querySelector('strong')).toBeNull();
  });
});
