import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { UserDetailsComponent, UserDetailsModule } from '@hmcts/rpx-xui-core-lib/ui/user-details';

export const registered = true;

describe('UserDetails component migration contract', () => {
  it('forwards the exact original user once from each rendered action', async () => {
    await TestBed.configureTestingModule({
      imports: [UserDetailsModule],
      providers: [{ provide: RpxTranslationService, useValue: { getTranslation$: (phrase: string) => of(phrase) } }]
    }).compileComponents();

    const fixture = TestBed.createComponent(UserDetailsComponent);
    const user = { fullName: 'Synthetic User', email: 'user@example.invalid', resendInvite: true };
    fixture.componentInstance.user = user;
    fixture.componentInstance.showSuspendUserButton = true;
    const reinviteEvents: unknown[] = [];
    const suspendEvents: unknown[] = [];
    fixture.componentInstance.reinvite.subscribe(value => reinviteEvents.push(value));
    fixture.componentInstance.suspendUserEvent.subscribe(value => suspendEvents.push(value));
    fixture.detectChanges();

    const reinviteButton = fixture.nativeElement.querySelector('#resend-invite-button') as HTMLButtonElement | null;
    const suspendButton = fixture.nativeElement.querySelector('button.govuk-button--warning') as HTMLButtonElement | null;
    expect(reinviteButton).not.toBeNull();
    expect(suspendButton).not.toBeNull();
    reinviteButton?.click();
    suspendButton?.click();

    expect(reinviteEvents).toHaveLength(1);
    expect(reinviteEvents[0]).toBe(user);
    expect(suspendEvents).toHaveLength(1);
    expect(suspendEvents[0]).toBe(user);
    fixture.destroy();
  });
});
