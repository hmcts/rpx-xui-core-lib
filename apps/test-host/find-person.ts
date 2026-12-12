import { JsonPipe } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { Component, importProvidersFrom } from '@angular/core';
import { FormGroup } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { of, Subject } from 'rxjs';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import { RpxTranslationModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { FindAPersonService, FindPersonModule, Person, PersonRole } from '@hmcts/rpx-xui-core-lib/ui/find-person';

const pending: Subject<Person[]>[] = [];
const judicialMode = new URLSearchParams(window.location.search).has('judicial');
const httpMode = new URLSearchParams(window.location.search).has('http');
declare global { interface Window { personHarness: { count(): number; answer(index: number, people: Person[]): void } } }
window.personHarness = { count: () => pending.length, answer: (index, people) => pending[index].next(people) };
@Component({
  selector: 'core-find-person-host',
  imports: [JsonPipe, FindPersonModule],
  template: `@if (remountMode) {
    <main><h1>Find person remount compatibility</h1>
      @if (showPrior) { <xuilib-find-person title="Previous picker" [findPersonGroup]="prior"></xuilib-find-person> }
      @if (showTarget) { <xuilib-find-person title="Target picker" [findPersonGroup]="target"></xuilib-find-person> }
      <button type="button" (click)="showPrior = false">Remove previous picker</button>
      <button type="button" (click)="showTarget = true">Mount target picker</button>
      <button type="button" (click)="focusLegacyPersonField()">Focus person field</button>
    </main>
  } @else { <main><h1>Find person</h1>
    <xuilib-find-person [idValue]="firstId" [disabled]="false" [submitted]="false" [subTitle]="hint" [domain]="role" [assignedUser]="httpMode ? 'demo-assigned' : undefined" [findPersonGroup]="first" (personSelected)="select($event)"></xuilib-find-person>
    <xuilib-find-person idValue="second" [subTitle]="hint" [domain]="role" [findPersonGroup]="second"></xuilib-find-person>
    <xuilib-find-person title="First default" [idValue]="singleDefault ? '' : 'third'" [subTitle]="hint" [domain]="role" [findPersonGroup]="third"></xuilib-find-person>
    @if (!singleDefault) { <xuilib-find-person title="Additional picker" idValue="fourth" [subTitle]="hint" [domain]="role" [findPersonGroup]="fourth"></xuilib-find-person> }
    <a [href]="singleDefault ? '/find-person?unique#inputSelectPerson' : '/find-person#inputSelectPerson'">Go to default person</a>
    <button type="button" (click)="translation.language = 'cy'">Welsh</button>
    <button type="button" (click)="translation.language = 'en'">English</button>
    <button type="button" (click)="firstId = 'renamed'">Change first ID</button>
    <button type="button" (click)="markChildren()">Mark children invalid</button>
    <button type="button" (click)="submitPersonForm()">Submit person form</button>
    <button type="button" (click)="markErrors()">Show errors</button>
    <button type="button" (click)="clearErrors()">Clear errors</button>
    <button type="button" (click)="hint = ''">Hide hints</button>
    <p data-testid="selected">{{selected}}</p>
    <pre data-testid="selected-person">{{selectedPerson | json}}</pre>
    <pre data-testid="selected-history">{{selectedHistory | json}}</pre>
  </main> }`
})
class FindPersonGallery {
  constructor(public translation: RpxTranslationService) {}
  readonly first = new FormGroup({});
  readonly second = new FormGroup({});
  readonly third = new FormGroup({});
  readonly fourth = new FormGroup({});
  readonly singleDefault = new URLSearchParams(window.location.search).has('unique');
  readonly remountMode = new URLSearchParams(window.location.search).has('legacy-remount');
  readonly prior = new FormGroup({});
  readonly target = new FormGroup({});
  showPrior = true;
  showTarget = false;
  firstId = "first";
  hint = "Type the name of the person and select them.";
  markChildren() { for (const group of [this.first, this.second, this.third, this.fourth]) group.get("findPersonControl")?.setErrors({ required: true }); }
  markErrors() { for (const group of [this.first, this.second, this.third, this.fourth]) group.setErrors({ error: "Example error" }); }
  submitPersonForm() { if (!this.selectedPerson) this.first.setErrors({ error: 'Choose a demo person' }); }
  clearErrors() { for (const group of [this.first, this.second, this.third, this.fourth]) group.setErrors(null); }
  focusLegacyPersonField() { document.getElementById('inputSelectPerson')?.focus(); }
  readonly role = judicialMode ? PersonRole.JUDICIAL : PersonRole.ADMIN;
  readonly httpMode = httpMode;
  selected = '';
  selectedPerson: Person | null = null;
  selectedHistory: Person[] = [];
  select(person: Person | null) {
    this.selected = person?.name ?? '';
    this.selectedPerson = person;
    if (person) this.selectedHistory.push(person);
  }
}
export function startFindPersonGallery() {
  const request = () => { const result = new Subject<Person[]>(); pending.push(result); return result; };
  const ignore = () => of([]);
  return bootstrapApplication(FindPersonGallery, { providers: [
    importProvidersFrom(RpxTranslationModule.forRoot({baseUrl:'/translations', debounceTimeMs:20, validity:{days:1}, testMode:false})),
    ...(httpMode ? [provideHttpClient(), SessionStorageService] : [
      {provide:FindAPersonService, useValue:{find:judicialMode ? request : ignore, findCaseworkers:judicialMode ? ignore : request}}
    ])
  ] });
}
