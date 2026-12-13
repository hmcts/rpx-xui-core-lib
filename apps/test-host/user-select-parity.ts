import { Component, importProvidersFrom } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { UserDetails } from '@hmcts/rpx-xui-core-lib/case/sharing';
import { ShareCaseModule } from '@hmcts/rpx-xui-core-lib/case/share-case';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';

@Component({
  selector: 'core-test-host',
  imports: [ShareCaseModule],
  template: `<main>
    <h1>CommonLib user selection</h1>
    <label for="add-user-control" class="govuk-label">Select a user</label>
    <p id="add-user-hint" class="govuk-hint">Start typing a name or email address</p>
    <xuilib-user-select [users]="users" label="Select a user" (selected)="selectedUser = $event" />
    <output data-testid="selected-user">{{ selectedUser?.email ?? 'No user selected' }}</output>
  </main>`,
})
class UserSelectParityGallery {
  readonly users: UserDetails[] = [
    { idamId: 'synthetic-alex', firstName: 'Alex', lastName: 'Taylor', email: 'alex@example.test' },
    { idamId: 'synthetic-sam', firstName: 'Sam', lastName: 'Morgan', email: 'sam@example.test' },
  ];
  selectedUser: UserDetails | null = null;
}

export function startUserSelectParityGallery() {
  return bootstrapApplication(UserSelectParityGallery, {
    providers: [importProvidersFrom(RpxTranslationModule.forRoot({
      baseUrl: '/translations',
      debounceTimeMs: 20,
      validity: { days: 1 },
      testMode: false,
    }))],
  });
}
