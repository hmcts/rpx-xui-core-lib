import '@angular/compiler';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Draft, DRAFT_PREFIX } from '@hmcts/rpx-xui-core-lib/case/models';
import { CaseReferencePipe, CaseReferenceModule } from '@hmcts/rpx-xui-core-lib/case/reference';
import { BadgeColour, ContactDetailsComponent, ContactDetailsModule } from '@hmcts/rpx-xui-core-lib/ui/contact-details';
import { LoadingSpinnerComponent, LoadingSpinnerModule } from '@hmcts/rpx-xui-core-lib/ui/loading-spinner';
import { DueDateComponent, DueDateModule, DateBadgeColour, SECONDS_IN_A_DAY } from '@hmcts/rpx-xui-core-lib/ui/due-date';
import {
  checkboxesBeCheckedValidator,
  dateValidator,
  radioGroupValidator,
} from '@hmcts/rpx-xui-core-lib/forms/validation';

assert.equal(DueDateComponent.name, 'DueDateComponent');
assert.ok(DueDateModule.ɵmod);
assert.equal(DateBadgeColour.RED, 'hmcts-badge--red');
assert.equal(SECONDS_IN_A_DAY, 86400);
assert.equal(BadgeColour.BADGE_BLUE, 'hmcts-badge--blue');
assert.equal(ContactDetailsComponent.name, 'ContactDetailsComponent');
assert.ok(ContactDetailsModule.ɵmod);
assert.equal(LoadingSpinnerComponent.name, 'LoadingSpinnerComponent');
assert.ok(LoadingSpinnerModule.ɵmod);

assert.equal(DRAFT_PREFIX, 'DRAFT');
assert.equal(Draft.isDraft('DRAFT123'), true);
assert.equal(Draft.isDraft('draft123'), false);
assert.equal(Draft.stripDraftId('DRAFT123'), '123');
const reference = new CaseReferencePipe();
assert.equal(reference.transform(null), '');
// @ts-expect-error Legacy runtime accepts non-string input.
assert.equal(reference.transform(0), '');
// @ts-expect-error Legacy runtime accepts non-string input.
assert.equal(reference.transform(1234), '1234');
assert.equal(reference.transform('1111222233334444 5555666677778888'), '1111-2222-3333-4444 5555-6666-7777-8888');
assert.equal(reference.transform('1234567890123456'), '1234-5678-9012-3456');
assert.equal(reference.transform('DRAFT123'), 'DRAFT');
assert.equal(reference.transform('Label [1234567890123456](/cases/1234567890123456)'), 'Label [1234-5678-9012-3456](/cases/1234567890123456)');
assert.ok(CaseReferenceModule.ɵmod);

const { XuiNode, xuiNode, getLogger } = await import('@hmcts/rpx-xui-core-lib/node/server');
const require = createRequire(import.meta.url);
assert.ok(xuiNode instanceof XuiNode);
assert.equal(typeof getLogger, 'function');
assert.ok(!Object.keys(require.cache).some(path => /node_modules\/(passport|openid-client|session-file-store|helmet)\//.test(path)), 'Importing the server facade must not load auth or session implementations');
const { OIDC, OAUTH2, S2S, oidc, oauth2, s2s } = await import('@hmcts/rpx-xui-core-lib/node/server/auth');
const { SESSION, fileStore, redisStore } = await import('@hmcts/rpx-xui-core-lib/node/server/session');
assert.ok(OIDC && oidc && OAUTH2 && oauth2 && S2S && s2s);
assert.ok(SESSION && fileStore && redisStore);
console.log('Installed Node runtime entries: selective server, auth and session loading passed');

const required = { requireOneCheckboxToBeChecked: true };
for (const { values, minimum, errors } of [
  { values: {}, errors: required },
  { values: { first: false, second: false }, errors: required },
  { values: { first: true, second: false }, errors: null },
  { values: { first: 'true', second: 1, third: {} }, errors: required },
  { values: { first: true, second: false }, minimum: 2, errors: required },
  { values: { first: true, second: true }, minimum: 2, errors: null },
  { values: {}, minimum: 0, errors: null },
]) {
  const controls = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, new FormControl(value)]));
  const form = new FormGroup(controls, checkboxesBeCheckedValidator(minimum));
  assert.deepEqual(form.errors, errors);
}
console.log('Installed validator: all seven contracts passed');

const dateForm = (day, month, year) => new FormGroup({
  day: new FormControl(day),
  month: new FormControl(month),
  year: new FormControl(year),
}, dateValidator());

assert.equal(dateForm('1', '1', '2026').errors, null, 'the installed date validator accepts an ordinary calendar date');
assert.equal(dateForm('29', '2', '2024').errors, null, 'the installed date validator accepts leap day in a leap year');
assert.deepEqual(dateForm('31', '2', '2026').errors, { dateIsInvalid: true }, 'Core intentionally rejects impossible calendar dates that the legacy validator normalized');
assert.deepEqual(dateForm('', '1', '2026').errors, { dateIsInvalid: true }, 'the installed date validator rejects a blank date part');

const radioForm = new FormGroup({ selected: new FormControl('', Validators.required) }, radioGroupValidator());
assert.deepEqual(radioForm.errors, { isRadioGroupInvalid: true }, 'the installed radio validator retains the legacy error key for invalid children');
radioForm.controls.selected.setValue('yes');
assert.equal(radioForm.errors, null, 'the installed radio validator accepts a selected valid child');
assert.equal(radioGroupValidator()(new FormGroup({})), null, 'the installed radio validator accepts an empty group as CommonLib does');
console.log('Installed validator: date and radio group runtime contracts passed');


const { SharedCaseErrorMessages } = await import('@hmcts/rpx-xui-core-lib/case/sharing');
assert.deepEqual(Object.values(SharedCaseErrorMessages), [
  'At least one case must be selected',
  'You have not requested any changes to case sharing',
  'At least one person must be assigned to each case'
]);

const accessibility = await import('@hmcts/rpx-xui-core-lib/ui/accessibility');
assert.equal(typeof accessibility.AccessibilityComponent, 'function');
assert.equal(typeof accessibility.AccessibilityModule, 'function');

const sessionDialog = await import('@hmcts/rpx-xui-core-lib/ui/session-dialog');
assert.equal(sessionDialog.HmctsSessionDialogComponent.name, 'HmctsSessionDialogComponent');
assert.equal(sessionDialog.SessionDialogModule.name, 'SessionDialogModule');

const banner = await import('@hmcts/rpx-xui-core-lib/ui/banner');
const formLabel = await import('@hmcts/rpx-xui-core-lib/ui/form-label');
assert.equal(banner.HmctsBannerComponent.name, 'HmctsBannerComponent');
assert.equal(banner.BannerModule.name, 'BannerModule');
assert.equal(formLabel.GovUkLabelComponent.name, 'GovUkLabelComponent');
assert.equal(formLabel.FormLabelModule.name, 'FormLabelModule');

const { LoadingService } = await import('@hmcts/rpx-xui-core-lib/ui/loading-state');
const service = new LoadingService();
let loadingState;
const loadingSubscription = service.isLoading.subscribe(value => { loadingState = value; });
assert.equal(loadingState, false);
loadingSubscription.unsubscribe();
