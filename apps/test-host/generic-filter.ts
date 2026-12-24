import { JsonPipe } from '@angular/common';
import { Component, importProvidersFrom, signal, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { bootstrapApplication } from '@angular/platform-browser';
import { FormControl, FormGroup } from '@angular/forms';
import { RpxTranslationModule } from '@hmcts/rpx-xui-core-lib/i18n';
import { SessionStorageService } from '@hmcts/rpx-xui-core-lib/browser/session-storage';
import { BookingCheckType, LocationService, type LocationsByService } from '@hmcts/rpx-xui-core-lib/reference/locations';
import { RefDataService } from '@hmcts/rpx-xui-core-lib/reference/ref-data';
import { FilterService, type FilterConfig, type FilterError, type FilterFieldConfig, type FilterSetting } from '@hmcts/rpx-xui-core-lib/ui/filter-state';
import { FindAPersonService, PersonRole, type SearchOptions } from '@hmcts/rpx-xui-core-lib/ui/find-person';
import { createFindPersonServiceStub } from './find-person-service-stub';
import { GenericFilterComponent, GenericFilterModule } from '@hmcts/rpx-xui-core-lib/ui/generic-filter';
import { TaskService } from '@hmcts/rpx-xui-core-lib/ui/task-data';
import { defer, of } from 'rxjs';

const serviceA = { key: 'A', label: 'Alpha service' };
const serviceB = { key: 'B', label: 'Beta service' };
const all = { key: 'All', label: 'All', selectAll: true };
const workLocations = ['Alpha', 'Beta', 'Gamma'].map((name, index) => ({
  epimms_id: `work-${index + 1}`, site_name: `Court ${name}`,
}));
const staffVenue = { epimms_id: 'venue-1', site_name: 'A different site name', venue_name: 'Civic hall' };
const booking: LocationsByService[] = [{ service: 'A', locations: [] }];
const person = {
  domain: PersonRole.LEGAL_OPERATIONS, email: 'alex@example.com', id: 'person-1', name: 'Alex Example', knownAs: 'Alex',
};
const task = { task_type: { task_type_id: 'review', task_type_name: 'Review task' } };
const workType = { key: 'routine', label: 'Routine work' };
const workLookup = signal<{
  url: string; serviceIds: string; type: string; term: string; booking?: LocationsByService[];
} | null>(null);
const refCodes = signal<string[]>([]);
const personLookup = signal<SearchOptions | null>(null);
const taskService = signal<string | null>(null);

declare global {
  interface Window {
    genericFilterFixture: () => {
      form: Record<string, unknown>;
      valid: boolean;
      submitted: boolean;
      taskControlTypes: { task: boolean; taskTypeId: boolean; taskTypeName: boolean; taskNameInput: boolean };
    };
  }
}

function field(type: FilterFieldConfig['type'], name: string, title: string, options: Partial<FilterFieldConfig> = {}): FilterFieldConfig {
  return { name, title, type, minSelected: 0, maxSelected: 0, options: [], ...options };
}

function workFields(checkbox: boolean): FilterFieldConfig[] {
  return [
    checkbox
      ? field('checkbox', 'services', 'Services', { options: [{ ...all, key: 'services_all', label: 'All services' }, serviceA, serviceB] })
      : field('select', 'service', 'Service', { options: [serviceA, serviceB], minSelected: 1 }),
    field('radio', 'location-scope', 'Location scope', { options: [
      { key: 'location_all', label: 'All locations' }, { key: 'search', label: 'Search for a location' },
    ] }),
    field('find-location', 'location', 'Location', {
      findLocationField: checkbox ? 'services' : 'service',
      enableCondition: 'location-scope=search', radioSelectionChange: 'location-scope=search',
      locationTitle: 'Find a work location', maxSelected: checkbox ? 3 : 1, enableAddButton: checkbox,
      bookingCheckType: BookingCheckType.BOOKINGS_AND_BASE,
    }),
    ...(checkbox ? [] : [
      field('select', 'role', 'Role', { options: [{ key: PersonRole.LEGAL_OPERATIONS, label: 'Legal Ops' }] }),
      field('find-person', 'person', 'Person', { domainField: 'role', servicesField: 'service' }),
      field('find-task-name', 'task', 'Task', { servicesField: 'service' }),
      field('find-work-type', 'work-types', 'Work types', { enableAddButton: true, maxSelected: 3 }),
    ]),
  ];
}

function staffFields(): FilterFieldConfig[] {
  return [
    field('find-service', 'user-services', 'Service', {
      subTitle: 'Search for a service by name', options: [all, serviceA, serviceB], enableAddButton: true,
    }),
    field('find-location', 'user-location', 'Search by location', {
      servicesField: 'user-services', propertyNameFilter: 'venue_name', enableAddButton: true,
    }),
    field('group-select', 'user-skills', 'Skills', {
      defaultOption: all, groupOptions: [
        { group: 'a', options: [{ key: '1', label: 'Alpha skill' }] },
        { group: 'b', options: [{ key: '2', label: 'Beta skill' }] },
        { group: 'c', options: [{ key: '3', label: 'Unmatched skill' }] },
      ],
    }),
  ];
}

function validationFields(): FilterFieldConfig[] {
  return [
    field('group-title', 'validation FILTERS', ''),
    field('text-input', 'name', 'Name', {
      minSelected: 3, displayMinSelectedError: true, minSelectedError: 'Enter at least three characters',
    }),
    field('email-input', 'email', 'Email', { minSelected: 1, emailError: 'Enter an email address' }),
    field('checkbox-large', 'roles', 'Roles', {
      maxSelected: 1, displayMaxSelectedError: true, maxSelectedError: 'Select only one role',
      options: [{ key: 'caseworker', label: 'Caseworker' }, { key: 'admin', label: 'Administrator' }],
    }),
  ];
}

function sourceExampleFields(): FilterFieldConfig[] {
  return [
    field('checkbox', 'example1', 'Sample title', {
      subTitle: 'Sample subtitle', minSelected: 1, maxSelected: 1,
      options: ['Fernando Alonso', 'Sebastian Vettel', 'Lewis Hamilton', 'Mick Schumacher', 'Lando Norris'].map(key => ({ key, label: key })),
    }),
    field('radio', 'example2', 'Sample2 title', {
      subTitle: 'Sample2 subtitle', minSelected: 1, maxSelected: 1,
      options: ['Tinky Winky', 'Dipsy', 'Laa-Laa', 'Po', 'Noo-noo'].map(key => ({ key, label: key })),
    }),
    field('select', 'example3', 'Sample3 title', {
      subTitle: 'Sample3 subtitle', minSelected: 1, maxSelected: 1,
      options: ['yellow', 'green', 'red', 'blue', 'orange'].map(key => ({ key, label: key[0].toUpperCase() + key.slice(1) })),
    }),
  ];
}

function advancedFields(feature: string): FilterFieldConfig[] {
  const services = field('checkbox', 'user-services', 'Services', {
    options: [{ key: 'civil', label: 'Civil service' }, { key: 'family', label: 'Family service' }],
  });
  const groups = [
    { group: 'family', options: [{ key: '201', label: 'Hearings' }] },
    { group: 'civil', options: [{ key: '102', label: 'Case preparation' }, { key: '101', label: 'Appeals' }] },
  ];
  if (feature === 'person' || feature === 'person-hidden') return [
    field('select', 'service', 'Service', {
      options: [serviceA, serviceB],
      minSelected: 1,
      maxSelected: 1,
      changeResetFields: ['selectPerson', 'role', 'person', 'findPersonControl'],
    }),
    field('radio', 'selectPerson', 'Tasks', {
      options: [
        { key: 'All', label: 'All' },
        { key: 'None / Available tasks', label: 'Unassigned' },
        { key: 'Specific person', label: feature === 'person-hidden' ? 'Specific person' : 'Assigned to a person' },
      ],
      minSelected: 1,
      maxSelected: 1,
      changeResetFields: ['person', 'findPersonControl'],
      findPersonField: 'person',
    }),
    field('select', 'role', 'Role', {
      options: [
        { key: PersonRole.LEGAL_OPERATIONS, label: 'Legal Ops' },
        { key: PersonRole.ADMIN, label: 'Admin' },
      ],
      minSelected: 1,
      maxSelected: 1,
      enableCondition: 'selectPerson=Specific person',
      changeResetFields: ['person', 'findPersonControl'],
      findPersonField: 'person',
    }),
    field('find-person', 'person', 'Person', {
      domainField: 'role',
      servicesField: 'service',
      enableCondition: 'selectPerson=Specific person',
      radioSelectionChange: 'selectPerson=Specific person',
      ...(feature === 'person-hidden' ? { showCondition: 'selectPerson=Specific person' } : {}),
    }),
  ];
  if (feature === 'coverage') return [
    field('checkbox', 'services', 'Services', {
      minSelected: 1,
      maxSelected: 2,
      displayMinSelectedError: true,
      minSelectedError: 'Select a service',
      options: [{ key: 'civil', label: 'Civil' }, { key: 'family', label: 'Family' }],
    }),
    field('radio', 'urgency', 'Urgency', {
      options: [{ key: 'standard', label: 'Standard' }, { key: 'urgent', label: 'Urgent' }],
    }),
    field('select', 'region', 'Region', {
      options: [{ key: 'london', label: 'London' }, { key: 'south-west', label: 'South West' }],
    }),
  ];
  if (feature === 'text' || feature === 'text-defaults') return [
    field('text-input', 'name', 'Name', { minSelected: 3, displayMinSelectedError: true, minSelectedError: 'Enter at least three characters' }),
    field('email-input', 'email', 'Email', { minSelected: 1, displayMinSelectedError: true, minSelectedError: 'Enter an email', emailError: 'Enter a valid email' }),
  ];
  if (feature === 'conditional') return [
    field('radio', 'include', 'Include details', { options: [{ key: 'no', label: 'No detail' }, { key: 'yes', label: 'Include detail' }] }),
    field('text-input', 'detail', 'Detail', { showCondition: 'include=yes', minSelected: 0, displayMinSelectedError: true, minSelectedError: 'Enter a detail' }),
  ];
  if (feature === 'groups') return [services, field('group-select', 'user-skills', 'Skills', { groupOptions: groups, disabledText: 'Choose a skill' })];
  if (feature === 'nested') return [services, field('nested-checkbox', 'user-skills', 'Skills', { groupOptions: groups })];
  return [field('checkbox-large', 'categories', 'Categories', {
    maxSelected: feature === 'limits' ? 1 : 0,
    displayMaxSelectedError: true,
    maxSelectedError: 'Choose at most one category',
    options: feature === 'limits' ? [{ key: 'civil', label: 'Civil category' }, { key: 'family', label: 'Family category' }]
      : [{ key: 'all', label: 'All categories', selectAll: true }, { key: 'civil', label: 'Civil category' }, { key: 'family', label: 'Family category' }],
  })];
}

function setting(id: string, values: Record<string, unknown[]>): FilterSetting {
  return { id, fields: Object.entries(values).map(([name, value]) => ({ name, value })) };
}

@Component({
  selector: 'core-test-host',
  imports: [GenericFilterModule, JsonPipe],
  template: `
    <main>
      <h1>Generic filter</h1>
      @if (mode === 'staff') {
        <xuilib-generic-filter [config]="config"></xuilib-generic-filter>
      } @else {
        <xuilib-generic-filter [config]="config" [settings]="seed"></xuilib-generic-filter>
      }
      @if (mode === 'identity') {
        <button type="button" (click)="loadUserDetails()">Load user details</button>
        <button type="button" (click)="switchUser()">Switch user</button>
        <button type="button" (click)="clearUserDetails()">Clear user details</button>
        <output data-testid="identity-loaded">{{ userDetailsLoaded() }}</output>
      }
      @if (mode === 'advanced') {
        <button type="button" (click)="clearAdvancedSettings()">Clear</button>
      }
      <pre data-testid="persisted">{{ persisted() | json }}</pre>
      <pre data-testid="errors">{{ errors() | json }}</pre>
      <output data-testid="apply-count">{{ applyCount() }}</output>
      <output data-testid="cancel-count">{{ cancelCount() }}</output>
      <pre data-testid="work-lookup">{{ workLookup() | json }}</pre>
      <pre data-testid="reference-codes">{{ refCodes() | json }}</pre>
      <pre data-testid="person-lookup">{{ personLookup() | json }}</pre>
      <pre data-testid="task-service">{{ taskService() | json }}</pre>
    </main>
  `,
})
class GenericFilterGallery {
  @ViewChild(GenericFilterComponent) widget!: GenericFilterComponent;
  readonly mode = new URLSearchParams(window.location.search).get('mode') ?? 'work';
  readonly config: FilterConfig;
  readonly seed: FilterSetting;
  readonly persisted = signal<FilterSetting | null>(null);
  readonly userDetailsLoaded = signal(false);
  readonly errors = signal<FilterError[] | null>(null);
  readonly applyCount = signal(0);
  readonly cancelCount = signal(0);
  readonly workLookup = workLookup;
  readonly refCodes = refCodes;
  readonly personLookup = personLookup;
  readonly taskService = taskService;

  constructor(private readonly filters: FilterService) {
    const staff = this.mode === 'staff';
    const validation = this.mode === 'validation';
    const advanced = this.mode === 'advanced';
    const query = new URLSearchParams(window.location.search);
    const feature = query.get('feature') ?? 'default';
    const checkbox = this.mode === 'checkbox';
    const sourceExample = this.mode === 'source-example';
    const multipleServices = this.mode === 'services';
    const keySuffix = advanced && query.get('key') === 'alternate' ? '-alternate' : '';
    const id = sourceExample ? 'examples' : `core-generic-filter-${this.mode}-${feature}${keySuffix}`;
    const defaults: Record<string, unknown[]> = {};
    if (sourceExample) {
      defaults.example1 = ['Fernando Alonso'];
      window.sessionStorage.removeItem(id);
    } else if (advanced && feature === 'choices') {
      defaults.categories = ['civil'];
    } else if (advanced && (feature === 'person' || feature === 'person-hidden')) {
      defaults.service = ['A'];
      defaults.selectPerson = ['All'];
      defaults.role = [PersonRole.LEGAL_OPERATIONS];
    } else if (advanced && feature === 'text-defaults') {
      defaults.name = ['Default reviewer'];
      defaults.email = ['default@example.test'];
    } else if (staff) {
      defaults['user-skills'] = ['All'];
    } else if (validation) {
      defaults.name = ['Default name'];
      defaults.email = ['initial@example.com'];
    } else if (!multipleServices) {
      defaults['location-scope'] = ['location_all'];
      if (!checkbox) {
        defaults.service = ['A'];
        defaults.role = [PersonRole.LEGAL_OPERATIONS];
      }
    }
    this.config = {
      id, fields: sourceExample ? sourceExampleFields() : advanced ? advancedFields(feature) : multipleServices ? [
        field('find-service', 'primary-service', 'Primary service', { options: [serviceA], enableAddButton: true }),
        field('find-service', 'secondary-service', 'Secondary service', { options: [serviceB], enableAddButton: true }),
      ] : staff ? staffFields() : validation ? validationFields() : workFields(checkbox),
      persistence: sourceExample ? 'session' : advanced ? (query.get('persistence') as FilterConfig['persistence'] ?? 'local')
        : staff ? 'session' : validation ? 'memory' : 'local',
      applyButtonText: sourceExample ? 'apply' : staff ? 'Search' : advanced && feature === 'coverage' ? 'Apply filters' : 'Apply',
      cancelButtonText: sourceExample ? 'cancel' : advanced && feature === 'coverage' ? 'Cancel changes' : 'Reset to default',
      ...(advanced && feature === 'coverage' ? {} : { cancelSetting: setting(id, defaults) }),
      showCancelFilterButton: !staff,
      applyButtonCallback: () => this.applyCount.update(count => count + 1),
      cancelButtonCallback: () => this.cancelCount.update(count => count + 1),
    };
    this.seed = setting(id, sourceExample ? {} : advanced && feature === 'conditional' ? { include: ['no'], detail: [''] }
      : advanced && feature === 'choices' ? { categories: ['civil'] }
        : validation ? { name: ['Seed name'], email: ['seed@example.com'] } : defaults);
    if (this.config.persistence === 'local') {
      if (this.mode === 'identity') {
        window.sessionStorage.removeItem('userDetails');
        window.localStorage.setItem(id, JSON.stringify({
          id,
          fields: [{ name: 'service', value: ['B'] }],
          ownerHash: 'a'.repeat(64),
        }));
      } else if (query.get('identity') === 'missing') {
        window.sessionStorage.removeItem('userDetails');
      } else {
        const ownerHash = query.get('owner') === 'second' ? 'b'.repeat(64) : 'a'.repeat(64);
        window.sessionStorage.setItem('userDetails', JSON.stringify({ filterOwnerHash: ownerHash }));
      }
    }
    window.genericFilterFixture = () => ({
      form: this.widget.form.value,
      valid: this.widget.form.valid,
      submitted: this.widget.submitted,
      taskControlTypes: {
        task: this.widget.form.get('task') instanceof FormGroup,
        taskTypeId: this.widget.form.get('task.task_type_id') instanceof FormControl,
        taskTypeName: this.widget.form.get('task.task_type_name') instanceof FormControl,
        taskNameInput: this.widget.form.get('findTaskNameControl') instanceof FormControl,
      },
    });
    this.filters.getStream(id).pipe(takeUntilDestroyed()).subscribe(value => this.persisted.set(value));
    this.filters.givenErrors.pipe(takeUntilDestroyed()).subscribe(value => this.errors.set(value));
  }

  loadUserDetails(): void {
    this.setUserDetails('a'.repeat(64));
  }

  switchUser(): void {
    this.setUserDetails('b'.repeat(64));
  }

  clearUserDetails(): void {
    window.sessionStorage.removeItem('userDetails');
    this.userDetailsLoaded.set(false);
    this.filters.refreshStreams();
  }

  clearAdvancedSettings(): void {
    this.filters.clearSessionAndLocalPersistance(this.config.id);
  }

  private setUserDetails(filterOwnerHash: string): void {
    window.sessionStorage.setItem('userDetails', JSON.stringify({ filterOwnerHash }));
    this.userDetailsLoaded.set(true);
    this.filters.refreshStreams();
  }
}

export function startGenericFilterGallery() {
  return bootstrapApplication(GenericFilterGallery, { providers: [
    importProvidersFrom(RpxTranslationModule.forRoot({
      baseUrl: '/translations', debounceTimeMs: 20, validity: { days: 1 }, testMode: false,
    })),
    { provide: LocationService, useValue: {
      getAllLocations(url: string, serviceIds: string, type: string, term: string, userLocations?: LocationsByService[]) {
        return defer(() => {
          workLookup.set({ url, serviceIds, type, term, booking: userLocations });
          return of(workLocations.filter(location => location.site_name.toLowerCase().includes(term.toLowerCase())));
        });
      },
    } },
    { provide: RefDataService, useValue: {
      getLocationsByServiceCodes(codes: string[]) {
        return defer(() => {
          refCodes.set(codes);
          return of(codes.includes(serviceA.key) ? [staffVenue] : []);
        });
      },
    } },
    { provide: SessionStorageService, useValue: {
      getItem: (key: string) => key === 'userLocations' ? JSON.stringify(booking) : null,
    } },
    { provide: FindAPersonService, useValue: createFindPersonServiceStub({
      find: () => of([]),
      findCaseworkers(options: SearchOptions) {
        personLookup.set(options);
        return of([person]);
      },
    }) },
    { provide: TaskService, useValue: {
      getTaskName(service: string) {
        taskService.set(service);
        return of([task]);
      },
      searchWorkTypes(term: string) {
        return of(workType.label.toLowerCase().includes(term.toLowerCase()) ? [workType] : []);
      },
    } },
  ] });
}
