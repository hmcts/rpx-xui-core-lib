import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AbstractControl, FormArray, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import {
  AddressModel, AddressesService, CaseFieldService, FieldWriteComponent, FocusElementModule,
  FormValidatorsService, LabelSubstitutorModule, PaletteService, PaletteUtilsModule,
  WriteAddressFieldComponent, WriteComplexFieldComponent, WriteTextFieldComponent
} from '@hmcts/rpx-xui-core-lib/case/editor-source';
import {
  FieldReadModule, FieldTypeSanitiser, FormValueService, IsCompoundPipe, PALETTE_REGISTRY, provideCoreMarkdown
} from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { RpxTranslationPipeModule, RpxTranslationService } from '@hmcts/rpx-xui-core-lib/i18n';
import { BehaviorSubject, Observable, Subject, of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';

export const registered = true;

const address = (line = '10 Test Street'): AddressModel => Object.assign(new AddressModel(), {
  AddressLine1: line, PostTown: 'Caerdydd', PostCode: 'SW1A 1AA', Country: 'United Kingdom'
});

function addressField(): CaseField {
  const value = address();
  const children = Object.keys(value).map(id => Object.assign(new CaseField(), {
    id, label: id, display_context: 'OPTIONAL',
    field_type: { type: 'Text', id: id === 'AddressLine1' ? 'TextMax150' : 'Text' }
  }));
  return Object.assign(new CaseField(), {
    id: 'home', label: 'Home address', display_context: 'OPTIONAL', value,
    field_type: { type: 'Complex', id: 'AddressUK', complex_fields: children }
  });
}

@Component({ standalone: false, template:
  '<ccd-field-write *ngIf="firstVisible && !direct" [caseField]="field" [formGroup]="form" [parent]="parent" idPrefix="home_" />' +
  '<ccd-write-address-field *ngIf="firstVisible && direct" [caseField]="field" [formGroup]="form" [parent]="parent" idPrefix="home_" />' +
  '<ccd-field-write *ngIf="secondField" [caseField]="secondField" [formGroup]="form" idPrefix="work_" />'
})
class AddressWriterHost {
  direct = false;
  firstVisible = true;
  field = addressField();
  secondField?: CaseField;
  parent?: FormGroup;
  form = new FormGroup<Record<string, AbstractControl>>({ safe: new FormControl('Cadw’r testun') });
}

async function mount(options: {
  direct?: boolean; empty?: boolean; configure?: (host: AddressWriterHost) => void
} = {}) {
  const mandatory = new BehaviorSubject(false);
  let mandatorySubscribers = 0;
  let pendingLookups = 0;
  const requests: { postcode: string; response: Subject<AddressModel[]> }[] = [];
  const transport = {
    getMandatoryError: () => new Observable<boolean>(observer => {
      mandatorySubscribers++;
      const subscription = mandatory.subscribe(observer);
      return () => { mandatorySubscribers--; subscription.unsubscribe(); };
    }),
    getAddressesForPostcode: (postcode: string) => {
      const response = new Subject<AddressModel[]>();
      requests.push({ postcode, response });
      return new Observable<AddressModel[]>(observer => {
        pendingLookups++;
        const subscription = response.subscribe(observer);
        return () => { pendingLookups--; subscription.unsubscribe(); };
      });
    }
  };
  await TestBed.configureTestingModule({
    imports: [CommonModule, ReactiveFormsModule, FieldReadModule, PaletteUtilsModule,
      LabelSubstitutorModule, FocusElementModule, RpxTranslationPipeModule],
    declarations: [AddressWriterHost, WriteAddressFieldComponent, WriteComplexFieldComponent,
      FieldWriteComponent, WriteTextFieldComponent],
    providers: [provideRouter([]), provideCoreMarkdown(), FormValidatorsService, CaseFieldService,
      PaletteService, { provide: PALETTE_REGISTRY, useValue: PaletteService },
      { provide: AddressesService, useValue: transport },
      { provide: RpxTranslationService, useValue: {
        language$: new BehaviorSubject('en'), language: 'en', getTranslation$: (value: string) => of(value)
      } }]
  }).compileComponents();
  const fixture = TestBed.createComponent(AddressWriterHost);
  fixture.componentInstance.direct = options.direct ?? false;
  if (options.empty) fixture.componentInstance.field.value = new AddressModel();
  options.configure?.(fixture.componentInstance);
  fixture.detectChanges();
  await fixture.whenStable();
  const writer = fixture.debugElement.query(By.directive(WriteAddressFieldComponent))
    .componentInstance as WriteAddressFieldComponent;
  return { fixture, writer, mandatory, requests,
    counts: () => ({ mandatorySubscribers, pendingLookups }) };
}

function render(fixture: ComponentFixture<AddressWriterHost>): void {
  for (const writer of fixture.debugElement.queryAll(By.directive(WriteAddressFieldComponent))) {
    writer.injector.get(ChangeDetectorRef).markForCheck();
  }
  fixture.componentRef.changeDetectorRef.detectChanges();
}

function lookup(fixture: ComponentFixture<AddressWriterHost>, postcode: string, index = 0): void {
  const input = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('input.postcodeinput')[index];
  input.value = postcode;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.postcodeLookup button')[index].click();
  render(fixture);
}

function serialise(host: AddressWriterHost): Record<string, unknown> {
  const payload = { data: structuredClone(host.form.getRawValue()) };
  new FormValueService(new FieldTypeSanitiser()).sanitiseDynamicLists([host.field], payload);
  return payload.data;
}

describe('Address writer real form contracts', () => {
  afterEach(() => TestBed.resetTestingModule());

  it('mounts through the real palette and preserves the initial address and sibling', async () => {
    const { fixture } = await mount();
    expect(serialise(fixture.componentInstance)).toEqual({
      safe: 'Cadw’r testun', home: { ...address(), AddressLine2: null, AddressLine3: null, County: null }
    });
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector<HTMLInputElement>('input[id$="AddressLine1"]')!.value).toBe('10 Test Street');
    expect(element.querySelector('h2.heading-h2')?.textContent).toContain('Home address');
    expect(element.querySelector('.postcodeLookup')).not.toBeNull();
    expect(element.querySelector('#selectAddress')).toBeNull();
    expect(element.querySelector<HTMLElement>('ccd-write-complex-type-field')!.hidden).toBe(false);
  });

  it('accepts the public component input before its child view exists', async () => {
    const { fixture } = await mount({ direct: true });
    expect(serialise(fixture.componentInstance)).toEqual({
      safe: 'Cadw’r testun', home: { ...address(), AddressLine2: null, AddressLine3: null, County: null }
    });
  });

  it('keeps an initially empty address collapsed with its lookup available', async () => {
    const { fixture, writer } = await mount({ empty: true });
    expect(writer.shouldShowDetailFields()).toBe(false);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h2.heading-h2')?.textContent).toContain('Home address');
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input.postcodeinput')!.hidden).toBe(false);
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('ccd-write-complex-type-field')!.hidden).toBe(true);
    expect(element.querySelector<HTMLAnchorElement>('a.manual-link')).not.toBeNull();
    expect(fixture.componentInstance.form.controls.safe.value).toBe('Cadw’r testun');
  });

  it('omits address guidance when the field has no hint text', async () => {
    const { fixture } = await mount({ empty: true });
    expect((fixture.nativeElement as HTMLElement).querySelector('.form-hint')).toBeNull();
  });

  it('renders address guidance after the heading with Markdown formatting', async () => {
    const { fixture } = await mount({ empty: true, configure: host => {
      host.field.hint_text = '**Please enter address details**';
    } });
    await fixture.whenStable();
    render(fixture);
    const element = fixture.nativeElement as HTMLElement;
    const heading = element.querySelector('h2.heading-h2')!;
    const hint = element.querySelector('.form-hint')!;
    expect(hint.textContent).toContain('Please enter address details');
    expect(hint.querySelector('strong')?.textContent).toBe('Please enter address details');
    expect(heading.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('renders address details without postcode lookup controls in expanded search mode', async () => {
    const { fixture, writer } = await mount({ empty: true });
    writer.isExpanded = true;
    render(fixture);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h2.heading-h2')).not.toBeNull();
    expect(element.querySelector('.postcodeLookup')).toBeNull();
    expect(element.querySelector('#selectAddress')).toBeNull();
    expect(element.querySelector('a.manual-link')).toBeNull();
    expect(element.querySelector<HTMLElement>('ccd-write-complex-type-field')!.hidden).toBe(false);
  });

  it('keeps lookup and manual entry visible when the public child reference is absent', async () => {
    const { fixture, writer } = await mount({ empty: true });
    writer.writeComplexFieldComponent = null!;
    render(fixture);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h2.heading-h2')?.textContent).toContain('Home address');
    expect(element.querySelector('.postcodeLookup')).not.toBeNull();
    expect(element.querySelector('#selectAddress')).toBeNull();
    expect(element.querySelector('a.manual-link')).not.toBeNull();
    expect(element.querySelector<HTMLElement>('ccd-write-complex-type-field')!.hidden).toBe(true);
  });

  it('renders a metadata default through the real child without a view-check error', async () => {
    const { fixture, writer } = await mount({ empty: true, configure: host => {
      host.field.field_type.complex_fields[0].value = 'Definition default';
    } });
    expect(writer.shouldShowDetailFields()).toBe(true);
    expect(fixture.componentInstance.form.get('home.AddressLine1')!.value).toBe('Definition default');
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[id$="AddressLine1"]')!.value)
      .toBe('Definition default');
  });

  it('retains an existing collection row group and its control values ahead of metadata defaults', async () => {
    const { fixture, writer } = await mount({ configure: host => {
      host.field.field_type.complex_fields[0].value = 'Different default';
      const controls = Object.fromEntries(Object.keys(address()).map(key =>
        [key, new FormControl(key === 'AddressLine1' ? 'Existing row address' : null)]));
      const row = Object.assign(new FormGroup(controls), {
        caseField: host.field,
        component: { caseField: Object.assign(new CaseField(), {
          id: 'Addresses', field_type: { type: 'Collection', id: 'Collection' }
        }) }
      });
      host.parent = row;
      host.form.addControl('Addresses', new FormArray([row]));
    } });
    expect(writer.writeComplexFieldComponent.complexGroup).toBe(fixture.componentInstance.parent);
    expect(fixture.componentInstance.parent!.get('AddressLine1')!.value).toBe('Existing row address');
    expect(serialise(fixture.componentInstance).Addresses).toEqual([{
      AddressLine1: 'Existing row address', AddressLine2: null, AddressLine3: null,
      PostTown: 'Caerdydd', County: null, PostCode: 'SW1A 1AA', Country: 'United Kingdom'
    }]);
    expect(fixture.componentInstance.form.controls.safe.value).toBe('Cadw’r testun');
  });

  it('rejects blank and malformed postcodes without a request or sibling change', async () => {
    const { fixture, requests, writer } = await mount({ empty: true });
    lookup(fixture, '');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Enter a Postcode');
    expect(writer.loadingAddresses).toBe(false);
    lookup(fixture, 'not a postcode');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Enter a valid Postcode');
    expect(writer.loadingAddresses).toBe(false);
    expect(requests).toHaveLength(0);
    expect(fixture.componentInstance.form.controls.safe.value).toBe('Cadw’r testun');
  });

  it('renders the No address found option for a successful empty result', async () => {
    const { fixture, requests } = await mount({ empty: true });
    lookup(fixture, 'SW1A 1AA');
    expect(requests).toHaveLength(1);
    expect(requests[0].postcode).toBe('SW1A1AA');
    requests[0].response.next([]);
    requests[0].response.complete();
    render(fixture);
    const element = fixture.nativeElement as HTMLElement;
    const options = Array.from(element.querySelectorAll('select.addressList option'));
    expect(options.map(option => option.textContent?.trim())).toEqual(['No address found']);
    expect(element.querySelector('a.manual-link')).not.toBeNull();
  });

  it('renders the result count and ordered address descriptions for multiple matches', async () => {
    const { fixture, requests } = await mount({ empty: true });
    lookup(fixture, 'SW1A 1AA');
    requests[0].response.next([
      Object.assign(address('AddressLine1-1'), { AddressLine2: 'AddressLine2-1', AddressLine3: 'AddressLine3-1', PostTown: 'PostTown-1' }),
      Object.assign(address('AddressLine1-2'), { AddressLine2: '', AddressLine3: 'AddressLine3-2', PostTown: 'PostTown-2' }),
      Object.assign(address('AddressLine1-3'), { AddressLine2: 'AddressLine2-3', AddressLine3: '', PostTown: 'PostTown-3' })
    ]);
    requests[0].response.complete();
    render(fixture);
    const options = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('select.addressList option'));
    expect(options.map(option => option.textContent?.trim())).toEqual([
      '3 addresses found',
      'AddressLine1-1, AddressLine2-1, AddressLine3-1, PostTown-1',
      'AddressLine1-2, AddressLine3-2, PostTown-2',
      'AddressLine1-3, AddressLine2-3, PostTown-3'
    ]);
  });

  it('normalizes an accepted padded postcode and writes a real selected address', async () => {
    const { fixture, requests } = await mount({ empty: true });
    lookup(fixture, ' sw1a 1aa ');
    expect(requests.map(request => request.postcode)).toEqual(['SW1A1AA']);
    requests[0].response.next([address('20 Selected Road')]);
    requests[0].response.complete();
    render(fixture);
    const select = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('select.addressList')!;
    select.selectedIndex = 1;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    render(fixture);
    expect(serialise(fixture.componentInstance)).toEqual({
      safe: 'Cadw’r testun', home: address('20 Selected Road')
    });
    expect((fixture.nativeElement as HTMLElement).querySelector('a.manual-link')).toBeNull();
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('ccd-write-complex-type-field')!.hidden).toBe(false);
  });

  it('clears a postcode validation error when a nonblank lookup starts', async () => {
    const { fixture } = await mount({ empty: true });
    lookup(fixture, '');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Enter a Postcode');
    lookup(fixture, 'SW1A 1AA');
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Enter a Postcode');
  });

  it('refocuses the address selector on a subsequent postcode search', async () => {
    const { fixture, requests, writer } = await mount({ empty: true });
    lookup(fixture, 'SW1A 1AA');
    requests[0].response.next([address()]);
    requests[0].response.complete();
    render(fixture);
    const focus = vi.spyOn(writer.focusElementDirectives.first, 'focus');
    lookup(fixture, 'CF10 1AA');
    expect(focus).toHaveBeenCalledOnce();
  });

  it('shows the mandatory postcode error when the form requests validation', async () => {
    const { fixture, mandatory } = await mount({ empty: true });
    mandatory.next(true);
    render(fixture);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Enter a Postcode');
  });

  it('keeps lookup pending and disables repeat submission until the address response settles', async () => {
    const { fixture, requests, writer } = await mount({ empty: true });
    expect(writer.loadingAddresses).toBe(false);
    lookup(fixture, 'SW1A 1AA');
    const element = fixture.nativeElement as HTMLElement;
    const button = element.querySelector<HTMLButtonElement>('.postcodeLookup button')!;
    expect(writer.loadingAddresses).toBe(true);
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('Finding addresses');
    requests[0].response.next([address()]);
    requests[0].response.complete();
    render(fixture);
    expect(writer.loadingAddresses).toBe(false);
    expect(button.disabled).toBe(false);
    expect(button.textContent).toContain('Find address');
  });

  it('clears lookup loading after a service error and records the address lookup failure', async () => {
    const { fixture, requests, writer } = await mount({ empty: true });
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
    const normalLog = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      lookup(fixture, 'SW1A 1AA');
      expect(writer.loadingAddresses).toBe(true);
      requests[0].response.error(new Error('Service error'));
      render(fixture);
      expect(writer.loadingAddresses).toBe(false);
      expect(errorLog).toHaveBeenCalledOnce();
      expect(normalLog).not.toHaveBeenCalled();
      const entry = errorLog.mock.calls[0][0] as { level?: string; message?: string };
      expect(entry).toMatchObject({
        level: 'error',
        message: 'An error occurred retrieving addresses for postcode.'
      });
      // The pinned Toolkit failure fixture contains only "Service error"; this
      // assertion does not prove that a postcode embedded in arbitrary error
      // details is redacted.
      expect(JSON.stringify(errorLog.mock.calls[0][0])).not.toContain('SW1A1AA');
      const element = fixture.nativeElement as HTMLElement;
      expect(element.querySelector('[role="alert"]')?.textContent).toContain('Try again');
      writer.postcode.setValue('SW1A 2AA');
      render(fixture);
      expect(element.querySelector('[role="alert"]')).toBeNull();
      lookup(fixture, 'SW1A 2AA');
      writer.postcode.setValue('SW1A 3AA');
      render(fixture);
      expect(element.querySelector<HTMLButtonElement>('.postcodeLookup button')!.disabled).toBe(false);
      expect(requests[1].response.observed).toBe(false);
      requests[1].response.error({ status: 503 });
      expect(writer.lookupFailed).toBe(false);
      expect(writer.loadingAddresses).toBe(false);
      lookup(fixture, 'SW1A 3AA');
      requests[2].response.next([address('Retry Road')]);
      requests[2].response.complete();
      render(fixture);
      expect(element.querySelector('select.addressList')?.textContent).toContain('Retry Road');
      lookup(fixture, 'SW1A 4AA');
      writer.blankAddress();
      expect(requests[3].response.observed).toBe(false);
      requests[3].response.error({ status: 503 });
      expect(writer.lookupFailed).toBe(false);
      expect(writer.loadingAddresses).toBe(false);
      expect(errorLog).toHaveBeenCalledOnce();
    } finally {
      errorLog.mockRestore();
      normalLog.mockRestore();
    }
  });

  it('releases the shared mandatory-error subscription and pending lookup when removed', async () => {
    const { fixture, requests, counts, mandatory } = await mount({ empty: true });
    const otherObserver: boolean[] = [];
    const subscription = mandatory.subscribe(value => otherObserver.push(value));
    try {
      lookup(fixture, 'SW1A 1AA');
      expect(counts()).toEqual({ mandatorySubscribers: 1, pendingLookups: 1 });
      fixture.destroy();
      expect(counts()).toEqual({ mandatorySubscribers: 0, pendingLookups: 0 });
      requests[0].response.next([address('Late result')]);
      requests[0].response.complete();
      mandatory.next(true);
      expect(otherObserver).toEqual([false, true]);
    } finally {
      subscription.unsubscribe();
    }
  });

  it('opens manual entry and serializes real text input without clearing a sibling', async () => {
    const { fixture, writer } = await mount({ empty: true });
    (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('a.manual-link')!.click();
    render(fixture);
    expect(writer.shouldShowDetailFields()).toBe(true);
    expect(fixture.componentInstance.form.get('home')?.getRawValue()).toEqual({
      AddressLine1: '', AddressLine2: '', AddressLine3: '', PostTown: '', County: '', PostCode: '', Country: ''
    });
    const line = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[id$="AddressLine1"]')!;
    line.value = 'Manual address';
    line.dispatchEvent(new Event('input', { bubbles: true }));
    render(fixture);
    expect(serialise(fixture.componentInstance)).toEqual({
      safe: 'Cadw’r testun', home: { ...new AddressModel(), AddressLine1: 'Manual address' }
    });
  });

  it('dispatches AddressGlobalUK through the real writer and serializes international values', async () => {
    const { fixture, requests, writer } = await mount({ empty: true, configure: host => {
      host.field.field_type.id = 'AddressGlobalUK';
    } });
    const element = fixture.nativeElement as HTMLElement;
    expect(fixture.debugElement.query(By.directive(WriteAddressFieldComponent)).componentInstance).toBe(writer);
    element.querySelector<HTMLAnchorElement>('a.manual-link')!.click();
    render(fixture);

    for (const [field, value] of [['AddressLine1', '42 Global Road'], ['PostTown', 'Paris'], ['Country', 'France']]) {
      const input = element.querySelector<HTMLInputElement>(`input[id$="${field}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      render(fixture);
    }

    expect(serialise(fixture.componentInstance)).toEqual({
      safe: 'Cadw’r testun',
      home: { ...new AddressModel(), AddressLine1: '42 Global Road', PostTown: 'Paris', Country: 'France' }
    });
    expect(requests).toHaveLength(0);
  });

  it('removes one writer without cancelling another writer sharing the address service', async () => {
    const { fixture, requests, counts, mandatory } = await mount({ empty: true, configure: host => {
      host.secondField = addressField();
      host.secondField.id = 'work';
      host.secondField.value = new AddressModel();
    } });
    lookup(fixture, 'SW1A 1AA');
    lookup(fixture, 'CF10 1AA', 1);
    expect(counts()).toEqual({ mandatorySubscribers: 2, pendingLookups: 2 });
    fixture.componentInstance.firstVisible = false;
    render(fixture);
    expect(counts()).toEqual({ mandatorySubscribers: 1, pendingLookups: 1 });
    requests[0].response.next([address('Removed writer response')]);
    requests[0].response.complete();
    requests[1].response.next([address('Surviving writer response')]);
    requests[1].response.complete();
    mandatory.next(true);
    render(fixture);
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('select.addressList')!.textContent).toContain('Surviving writer response');
    expect(element.textContent).not.toContain('Removed writer response');
    expect(element.textContent).toContain('Select an address');
    expect(counts()).toEqual({ mandatorySubscribers: 1, pendingLookups: 0 });
    expect(fixture.componentInstance.form.controls.safe.value).toBe('Cadw’r testun');
  });

  it('retains the original two-argument constructor for direct callers', () => {
    const service = Object.create(AddressesService.prototype) as AddressesService;
    const writer = new WriteAddressFieldComponent(service, new IsCompoundPipe());
    expect(writer.addressesService).toBe(service);
    expect(() => writer.ngAfterViewInit()).not.toThrow();
    writer.ngOnDestroy();
  });
});
