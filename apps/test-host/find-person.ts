import { JsonPipe } from '@angular/common';
import { provideHttpClient, withInterceptors, type HttpInterceptorFn } from '@angular/common/http';
import { ChangeDetectorRef, Component, importProvidersFrom, signal } from '@angular/core';
import { FormGroup, type FormControl } from '@angular/forms';
import { bootstrapApplication } from '@angular/platform-browser';
import { of, Subject, tap } from 'rxjs';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import { RpxTranslationModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { FindAPersonService, FindPersonModule, Person, PersonRole } from '@hmcts/rpx-xui-core-lib/ui/find-person';
import { createFindPersonServiceStub } from './find-person-service-stub';

const pending: Subject<Person[]>[] = [];
const caseworkerServiceMode = new URLSearchParams(window.location.search).has('caseworker-service');
const judicialMode = new URLSearchParams(window.location.search).has('judicial');
const allRolesMode = new URLSearchParams(window.location.search).has('all-roles');
const httpMode = allRolesMode || new URLSearchParams(window.location.search).has('http');
const caseworkerLookupCompleted = signal(false);
const observeCaseworkerLookup: HttpInterceptorFn = (request, next) => {
  const response = next(request);
  if (request.url !== '/workallocation/caseworker/getUsersByServiceName') return response;
  // The response body has already reached downstream subscribers when it completes.
  return response.pipe(tap({ complete: () => caseworkerLookupCompleted.set(true) }));
};

declare global { interface Window { personHarness: { count(): number; answer(index: number, people: Person[]): void } } }
window.personHarness = { count: () => pending.length, answer: (index, people) => pending[index].next(people) };
@Component({
  selector: 'core-find-person-host',
  imports: [JsonPipe, FindPersonModule],
  template: `@if (caseworkerServiceMode) {
    <main><h1>Caseworker service</h1>
      <button type="button" (click)="findPeople()">Find people</button>
      <output data-testid="caseworker-state">{{ caseworkerState }}</output>
      <pre data-testid="caseworker-results">{{ caseworkerResults | json }}</pre>
    </main>
  } @else if (remountMode) {
    <main><h1>Find person remount compatibility</h1>
      @if (showPrior) { <xuilib-find-person title="Previous picker" [findPersonGroup]="prior"></xuilib-find-person> }
      @if (showTarget) { <xuilib-find-person title="Target picker" [findPersonGroup]="target"></xuilib-find-person> }
      <button type="button" (click)="showPrior = false">Remove previous picker</button>
      <button type="button" (click)="showTarget = true">Mount target picker</button>
      <button type="button" (click)="focusLegacyPersonField()">Focus person field</button>
    </main>
  } @else { <main><h1>Find person</h1>
    <xuilib-find-person [idValue]="firstId" [disabled]="false" [submitted]="false" [subTitle]="hint" [domain]="role" [assignedUser]="httpMode ? 'demo-assigned' : undefined"
      [selectedPersons]="excludeSelected ? selectedHistory : []" [findPersonGroup]="first" (personSelected)="select($event)"></xuilib-find-person>
    <xuilib-find-person idValue="second" [subTitle]="hint" [domain]="role" [findPersonGroup]="second"></xuilib-find-person>
    <xuilib-find-person title="First default" [idValue]="singleDefault ? '' : 'third'" [subTitle]="hint" [domain]="role" [findPersonGroup]="third"></xuilib-find-person>
    @if (!singleDefault) { <xuilib-find-person title="Additional picker" idValue="fourth" [subTitle]="hint" [domain]="role" [findPersonGroup]="fourth"></xuilib-find-person> }
    <a [href]="singleDefault ? '/find-person?unique#inputSelectPerson' : '/find-person#inputSelectPerson'">Go to default person</a>
    <button type="button" (click)="translation.language = 'cy'">Welsh</button>
    <button type="button" (click)="translation.language = 'en'">English</button>
    <button type="button" (click)="firstId = 'renamed'">Change first ID</button>
    <button type="button" (click)="markChildren()">Mark children invalid</button>
    <button type="button" (click)="submitPersonForm()">Submit person form</button>
    @if (assignmentMode) {
      <button type="button" (click)="continueAssignment()">Continue</button>
      <pre data-testid="assignment-form-value">{{first.value.findPersonControl | json}}</pre>
      <output data-testid="assignment-result">{{assignmentResult | json}}</output>
    }
    <button type="button" (click)="markErrors()">Show errors</button>
    <button type="button" (click)="clearErrors()">Clear errors</button>
    <button type="button" (click)="hint = ''">Hide hints</button>
    @if (allRolesMode) {
      <span data-testid="caseworker-lookup-completed" hidden>{{caseworkerLookupCompleted()}}</span>
    }
    <p data-testid="selected">{{selected}}</p>
    <pre data-testid="selected-person">{{selectedPerson | json}}</pre>
    <pre data-testid="selected-history">{{selectedHistory | json}}</pre>
  </main> }`
})
class FindPersonGallery {
  constructor(public translation: RpxTranslationService, private readonly findPersonService: FindAPersonService,
    private readonly changeDetectorRef: ChangeDetectorRef) {}
  readonly caseworkerServiceMode = caseworkerServiceMode;
  caseworkerState = 'idle';
  caseworkerResults: Person[] = [];
  readonly first = new FormGroup<{ findPersonControl?: FormControl<Person | string | null> }>({});
  readonly assignmentMode = new URLSearchParams(window.location.search).has('assignment');
  readonly excludeSelected = new URLSearchParams(window.location.search).has('exclude-selected');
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
  markChildren() {
    const groups: FormGroup[] = [this.first, this.second, this.third, this.fourth];
    for (const group of groups) group.get("findPersonControl")?.setErrors({ required: true });
  }
  markErrors() {
    for (const group of [this.first, this.second, this.third, this.fourth]) group.setErrors({ error: "Example error" });
    this.changeDetectorRef.detectChanges();
  }
  submitPersonForm() { if (!this.selectedPerson) this.first.setErrors({ error: 'Choose a demo person' }); }
  clearErrors() {
    for (const group of [this.first, this.second, this.third, this.fourth]) group.setErrors(null);
    this.changeDetectorRef.detectChanges();
  }
  focusLegacyPersonField() { document.getElementById('inputSelectPerson')?.focus(); }
  readonly allRolesMode = allRolesMode;
  readonly caseworkerLookupCompleted = caseworkerLookupCompleted;
  readonly role = allRolesMode ? PersonRole.ALL : judicialMode ? PersonRole.JUDICIAL : PersonRole.ADMIN;
  readonly httpMode = httpMode;
  selected = '';
  selectedPerson: Person | null = null;
  selectedHistory: Person[] = [];
  assignmentResult: Person | 'blocked' | null = null;

  continueAssignment(): void {
    const person = this.first.value.findPersonControl;
    this.assignmentResult = typeof person === 'object' && person?.email ? this.selectedPerson : 'blocked';
  }

  findPeople(): void {
    this.caseworkerState = 'loading';
    this.findPersonService.findCaseworkers({
      searchTerm: 'Alex',
      userRole: PersonRole.ALL,
      services: ['CIVIL'],
      assignedUser: 'demo-assigned'
    }).subscribe({
      next: (people) => {
        this.caseworkerResults = people;
        this.caseworkerState = 'ready';
        this.changeDetectorRef.markForCheck();
      },
      error: () => {
        this.caseworkerResults = [];
        this.caseworkerState = 'error';
        this.changeDetectorRef.markForCheck();
      }
    });
  }

  select(person: Person | null) {
    this.selected = person?.name ?? '';
    this.selectedPerson = person;
    if (person) this.selectedHistory.push(person);
  }
}
export function startFindPersonGallery() {
  const request = () => { const result = new Subject<Person[]>(); pending.push(result); return result; };
  const ignore = () => of([]);
  const httpClient = allRolesMode ? provideHttpClient(withInterceptors([observeCaseworkerLookup])) : provideHttpClient();
  return bootstrapApplication(FindPersonGallery, { providers: [
    importProvidersFrom(RpxTranslationModule.forRoot({baseUrl:'/translations', debounceTimeMs:20, validity:{days:1}, testMode:false})),
    ...(httpMode || caseworkerServiceMode ? [httpClient, SessionStorageService] : [
      {provide:FindAPersonService, useValue:createFindPersonServiceStub({find:judicialMode ? request : ignore, findCaseworkers:judicialMode ? ignore : request})}
    ])
  ] });
}
