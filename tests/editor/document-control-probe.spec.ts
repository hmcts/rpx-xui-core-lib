import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, Input, Pipe, PipeTransform } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { MatDialog } from '@angular/material/dialog';
import { of, Subject } from 'rxjs';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AbstractAppConfig } from '../../projects/core-lib/case/editor-source/lib/app.config';
import { CaseNotifier } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-editor/services/case.notifier';
import { FileUploadProgressGuard } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/document/file-upload-progress.guard';
import { FileUploadStateService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/document/file-upload-state.service';
import { WriteDocumentFieldComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/document/write-document-field.component';
import { CaseField } from '../../projects/core-lib/case/editor-source/lib/shared/domain/definition/case-field.model';
import { DocumentData, FormDocument } from '../../projects/core-lib/case/editor-source/lib/shared/domain/document/document-data.model';
import { DocumentManagementService } from '../../projects/core-lib/case/editor-source/lib/shared/services/document-management/document-management.service';
import { JurisdictionService } from '../../projects/core-lib/case/editor-source/lib/shared/services/jurisdiction/jurisdiction.service';
import { SessionStorageService } from '../../projects/core-lib/case/editor-source/lib/shared/services/session';

export const registered = true;

// The writer and its original template are real. Translation and the read-only
// viewer are separate contracts; the reader stub supports the writer's view refresh.
@Pipe({ name: 'ccdFieldLabel', standalone: false })
class DocumentLabel implements PipeTransform {
  transform(field: CaseField): string { return field.label; }
}
@Pipe({ name: 'rpxTranslate', standalone: false })
class DocumentTranslation implements PipeTransform {
  transform(value: string): string { return value; }
}
@Component({ selector: 'ccd-read-document-field', template: '', standalone: false })
class DocumentReader {
  @Input() caseField: CaseField;
  refreshView(): void {}
}
@Component({ selector: 'markdown', template: '', standalone: false })
class DocumentHint {
  @Input() data: string;
}

function documentField(id: string, display = 'MANDATORY', value?: FormDocument): CaseField {
  return Object.assign(new CaseField(), {
    id, label: id, display_context: display, value,
    field_type: { id: 'Document', type: 'Document', regular_expression: '\\.pdf$' }
  });
}
@Component({
  standalone: false,
  template: `<ccd-write-document-field *ngIf="firstVisible" [caseField]="first" [formGroup]="form"></ccd-write-document-field>
    <ccd-write-document-field [caseField]="second" [formGroup]="form"></ccd-write-document-field>`
})
class DocumentPair {
  firstVisible = true;
  first = documentField('first');
  second = documentField('second');
  sibling = new FormControl('safe sibling');
  form = new FormGroup({ sibling: this.sibling });
}

type WriterFixture = ComponentFixture<WriteDocumentFieldComponent>;
const existing: FormDocument = {
  document_url: '/documents/original', document_binary_url: '/documents/original/binary',
  document_filename: 'original.pdf', document_hash: 'original-hash', upload_timestamp: '14 Apr 2023 00:00:00'
};

function render(fixture: ComponentFixture<unknown>): void {
  fixture.changeDetectorRef.markForCheck();
  if (fixture.componentInstance instanceof WriteDocumentFieldComponent) {
    fixture.debugElement.injector.get(ChangeDetectorRef).markForCheck();
  }
  for (const writer of fixture.debugElement.queryAll(By.directive(WriteDocumentFieldComponent))) {
    writer.injector.get(ChangeDetectorRef).markForCheck();
  }
  fixture.detectChanges();
}
function upload(fixture: ComponentFixture<unknown>, name = 'notice.pdf', index = 0): void {
  const input = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLInputElement>('input[type=file]')[index];
  const transfer = new DataTransfer();
  transfer.items.add(new File(['synthetic document'], name, { type: 'application/pdf' }));
  input.files = transfer.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  render(fixture);
}
function alert(fixture: WriterFixture): HTMLElement {
  return (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[role=alert]')!;
}
function result(url: string, name: string, secure = true): DocumentData {
  const document = { originalDocumentName: name, hashToken: 'new-hash', _links: { self: { href: url }, binary: { href: `${url}/binary` } } };
  const decoy = { originalDocumentName: 'wrong-envelope.pdf', hashToken: 'wrong-hash', _links: { self: { href: '/wrong-envelope' }, binary: { href: '/wrong-envelope/binary' } } };
  return { documents: [secure ? document : decoy], _embedded: { documents: [secure ? decoy : document] } };
}

async function harness(options: { secure?: boolean; cached?: string | null } = {}) {
  const uploadState = new FileUploadStateService();
  const appConfig = { logMessage: vi.fn() };
  const storage = { getItem: vi.fn(() => options.cached ?? null) };
  type Dependencies = ConstructorParameters<typeof DocumentManagementService>;
  const service = new DocumentManagementService({} as Dependencies[0], appConfig as unknown as Dependencies[1], storage as unknown as Dependencies[2]);
  vi.spyOn(service, 'isDocumentSecureModeEnabled').mockReturnValue(options.secure ?? true);
  const uploads: Subject<DocumentData>[] = [];
  const uploadFile = vi.spyOn(service, 'uploadFile').mockImplementation(() => {
    const pending = new Subject<DocumentData>();
    uploads.push(pending);
    return pending;
  });
  await TestBed.configureTestingModule({
    imports: [CommonModule],
    declarations: [WriteDocumentFieldComponent, DocumentLabel, DocumentTranslation, DocumentReader, DocumentHint, DocumentPair],
    providers: [
      { provide: AbstractAppConfig, useValue: appConfig }, { provide: CaseNotifier, useValue: {} },
      { provide: DocumentManagementService, useValue: service }, { provide: MatDialog, useValue: {} },
      { provide: FileUploadStateService, useValue: uploadState }, { provide: JurisdictionService, useValue: {} },
      { provide: SessionStorageService, useValue: storage }
    ]
  }).compileComponents();
  function mount(id = 'document', display = 'MANDATORY', value?: FormDocument, parent: FormGroup = new FormGroup({})) {
    const fixture = TestBed.createComponent(WriteDocumentFieldComponent);
    fixture.componentInstance.caseField = documentField(id, display, value);
    fixture.componentInstance.formGroup = parent;
    // No registration until Angular runs ngOnInit on the first change detection.
    render(fixture);
    return fixture;
  }
  function mountPair(firstDisplay = 'MANDATORY') {
    const fixture = TestBed.createComponent(DocumentPair);
    fixture.componentInstance.first = documentField('first', firstDisplay);
    render(fixture);
    return fixture;
  }
  return { mount, mountPair, uploads, uploadFile, uploadState, storage };
}

describe('Document control initialization and teardown', () => {
  let previousUrl: string;
  beforeEach(() => {
    previousUrl = window.location.pathname + window.location.search + window.location.hash;
    window.history.replaceState({}, '', '/cases/case-details/URL/UrlType/123');
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    window.history.replaceState({}, '', previousUrl);
  });

  it('preserves an existing document after a failed replacement and writes a later successful upload', async () => {
    const setup = await harness({ secure: false });
    const original: FormDocument = {
      document_url: '/documents/initial',
      document_binary_url: '/documents/initial/binary',
      document_filename: 'initial.pdf'
    };
    const fixture = setup.mount('supportingDocument', 'OPTIONAL', original);
    const documentControl = fixture.componentInstance.formGroup.get('supportingDocument')!;
    expect(documentControl.value).toEqual(original);

    upload(fixture, 'fail.pdf');
    setup.uploads[0].error({ status: 502 });
    render(fixture);
    expect(alert(fixture).textContent!.trim()).toBe(WriteDocumentFieldComponent.UPLOAD_ERROR_NOT_AVAILABLE);
    expect(fixture.componentInstance.caseField.value).toEqual(original);
    expect(documentControl.value).toEqual(original);
    expect(setup.uploadState.isUploadInProgress()).toBe(false);

    upload(fixture, 'replacement.pdf');
    setup.uploads[1].next(result('/documents/replacement', 'replacement.pdf', false));
    render(fixture);
    expect(alert(fixture).hidden).toBe(true);
    expect(fixture.componentInstance.caseField.value).toEqual({
      document_url: '/documents/replacement',
      document_binary_url: '/documents/replacement/binary',
      document_filename: 'replacement.pdf'
    });
    expect(documentControl.value).toEqual(fixture.componentInstance.caseField.value);
    expect(setup.uploadState.isUploadInProgress()).toBe(false);
  });

  for (const route of [
    { label: 'cached case information precedes an existing-case route', path: '/cases/case-details/URL/UrlType/123', cached: JSON.stringify({ jurisdiction: 'CACHE', caseType: 'CacheType', caseId: '456' }), jurisdiction: 'CACHE', type: 'CacheType', id: '456', fromCache: true },
    { label: 'an existing-case route supplies missing cached information', path: '/cases/case-details/URL/UrlType/123/event/upload', cached: null, jurisdiction: 'URL', type: 'UrlType', id: '123', fromCache: false },
    { label: 'a create-case route takes precedence over cached case information', path: '/cases/case-create/CREATE/CreateType', cached: JSON.stringify({ jurisdiction: 'CACHE', caseType: 'CacheType', caseId: '456' }), jurisdiction: 'CREATE', type: 'CreateType', id: null, fromCache: false }
  ]) {
    it(route.label, async () => {
      window.history.replaceState({}, '', route.path);
      const setup = await harness({ cached: route.cached });
      const fixture = setup.mount();
      const writer = fixture.componentInstance;
      expect([writer.jurisdictionId, writer.caseTypeId, writer.caseId, writer.gotFromCaseInfo]).toEqual([route.jurisdiction, route.type, route.id, route.fromCache]);
      upload(fixture);
      const payload = setup.uploadFile.mock.calls[0][0];
      expect(payload.get('jurisdictionId')).toBe(route.jurisdiction);
      expect(payload.get('caseTypeId')).toBe(route.type);
      expect(payload.get('classification')).toBe('PUBLIC');
      expect((payload.get('files') as File).name).toBe('notice.pdf');
      expect(setup.storage.getItem).toHaveBeenCalledWith('caseInfo');
    });
  }

  for (const secure of [true, false]) {
  it(`registers a mandatory ${secure ? 'secure' : 'non-secure'} document group and shows the required-file error without changing sibling or parent validators`, async () => {
    const setup = await harness({ secure });
    const placeholder = new FormControl(null, () => ({ retained: true }));
    const sibling = new FormControl('keep', Validators.required);
    const parent = new FormGroup({ document: placeholder, sibling });
    const fixture = setup.mount('document', 'MANDATORY', undefined, parent);
    const group = parent.get('document')!;
    expect(group).toBeInstanceOf(FormGroup);
    expect(group).not.toBe(placeholder);
    expect(group.hasError('retained')).toBe(true);
    expect(parent.get('sibling')).toBe(sibling);
    expect(parent.getRawValue()).toEqual({ document: { document_url: null, document_binary_url: null, document_filename: null, ...(secure ? { document_hash: null } : {}) }, sibling: 'keep' });
    for (const key of ['document_url', 'document_binary_url', 'document_filename']) expect(group.get(key)!.hasError('required')).toBe(true);
    fixture.componentInstance.fileValidationsOnTab();
    render(fixture);
    expect(alert(fixture).hidden).toBe(false);
    expect(alert(fixture).textContent!.trim()).toBe('File required');
  });
  }

  for (const secure of [true, false]) {
    for (const display of ['MANDATORY', 'OPTIONAL']) {
      it(`preserves populated ${display.toLowerCase()} document values and ${secure ? 'secure hash' : 'non-secure'} control shape`, async () => {
        const setup = await harness({ secure });
        const fixture = setup.mount('document', display, { ...existing });
        const parent = fixture.componentInstance.formGroup;
        const nonSecure = { document_url: existing.document_url, document_binary_url: existing.document_binary_url, document_filename: existing.document_filename, upload_timestamp: existing.upload_timestamp };
        expect(parent.valid).toBe(true);
        fixture.componentInstance.fileValidationsOnTab();
        render(fixture);
        expect(alert(fixture).hidden).toBe(true);
        expect(parent.getRawValue()).toEqual({ document: secure ? existing : nonSecure });
        expect(parent.get('document.document_hash') !== null).toBe(secure);
        expect(parent.get('document.upload_timestamp')!.value).toBe(existing.upload_timestamp);
        upload(fixture);
        setup.uploads[0].next(result('/documents/new', 'notice.pdf', secure));
        render(fixture);
        expect(parent.getRawValue()).toEqual({ document: {
          document_url: '/documents/new', document_binary_url: '/documents/new/binary', document_filename: 'notice.pdf',
          ...(secure ? { document_hash: 'new-hash' } : {})
        } });
        expect(parent.get('document.upload_timestamp')).toBeNull();
        expect(parent.valid).toBe(true);
        expect(fixture.componentInstance.valid).toBe(true);
        expect(setup.uploadState.isUploadInProgress()).toBe(false);
      });
    }
  }

  it('keeps an empty optional document valid without inventing a timestamp or secure hash requirement', async () => {
    const setup = await harness();
    const fixture = setup.mount('document', 'OPTIONAL');
    expect(fixture.componentInstance.formGroup.valid).toBe(true);
    expect(fixture.componentInstance.formGroup.get('document.document_hash')!.valid).toBe(true);
    expect(fixture.componentInstance.formGroup.get('document.upload_timestamp')).toBeNull();
  });

  for (const status of [422, 500]) {
    for (const scenario of [
      { label: 'usable embedded JSON', error: 'upload failed: {<EOL>"error":"A readable upload error"} <', message: 'A readable upload error' },
      { label: 'absent error detail', error: undefined, message: 'Error Uploading File' },
      { label: 'malformed embedded JSON', error: 'upload failed: {broken} <', message: 'Error Uploading File' },
      { label: 'JSON without an error message', error: '{"other":"diagnostic only"} <', message: 'Error Uploading File' }
    ]) {
      it(`renders secure ${status} ${scenario.label} and recovers through the next real upload`, async () => {
        const setup = await harness();
        const fixture = setup.mount();
        upload(fixture);
        setup.uploads[0].error({ status, error: scenario.error });
        render(fixture);
        expect(alert(fixture).hidden).toBe(false);
        expect(alert(fixture).textContent!.trim()).toBe(scenario.message);
        expect(fixture.componentInstance.formGroup.invalid).toBe(true);
        expect(setup.uploadState.isUploadInProgress()).toBe(false);
        upload(fixture, 'recovery.pdf');
        setup.uploads[1].next(result('/documents/recovery', 'recovery.pdf'));
        render(fixture);
        expect(alert(fixture).hidden).toBe(true);
        expect(fixture.componentInstance.formGroup.get('document')!.value).toEqual({ document_url: '/documents/recovery', document_binary_url: '/documents/recovery/binary', document_filename: 'recovery.pdf', document_hash: 'new-hash' });
        expect(fixture.componentInstance.formGroup.valid).toBe(true);
      });
    }
  }

  it('renders extracted secure error text without interpreting it as markup', async () => {
    const setup = await harness();
    const fixture = setup.mount();
    const message = '<img src=x onerror="throw 1"> Keep this explanation';
    upload(fixture);
    setup.uploads[0].error({ status: 422, error: JSON.stringify({ error: message }) + ' <' });
    render(fixture);
    expect(alert(fixture).textContent!.trim()).toBe(message);
    expect(alert(fixture).querySelector('img')).toBeNull();
  });

  for (const display of ['MANDATORY', 'OPTIONAL']) {
    it(`keeps an accepted ${display.toLowerCase()} document intact when only its sibling upload can be cancelled`, async () => {
      const setup = await harness();
      const fixture = setup.mountPair(display);
      const parent = fixture.componentInstance.form;
      upload(fixture, 'accepted.pdf', 0);
      setup.uploads[0].next(result('/documents/accepted', 'accepted.pdf'));
      render(fixture);
      // Success may precede complete; an open subscription is not pending work.
      expect(setup.uploads[0].observed).toBe(true);
      expect(setup.uploadState.isUploadInProgress()).toBe(false);
      upload(fixture, 'pending.pdf', 1);
      expect(setup.uploads[1].observed).toBe(true);
      expect(setup.uploadState.isUploadInProgress()).toBe(true);
      const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button[aria-label="Cancel upload"]');
      expect(buttons[1].disabled).toBe(false);
      buttons[0].click();
      render(fixture);
      expect(parent.get('first')!.value).toEqual({ document_url: '/documents/accepted', document_binary_url: '/documents/accepted/binary', document_filename: 'accepted.pdf', document_hash: 'new-hash' });
      expect(buttons[0].disabled).toBe(true);
      // A controlled stale event must also be harmless; disabling is not the guard.
      buttons[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
      render(fixture);
      expect(parent.get('first')!.value).toEqual({ document_url: '/documents/accepted', document_binary_url: '/documents/accepted/binary', document_filename: 'accepted.pdf', document_hash: 'new-hash' });
      expect(setup.uploads[1].observed).toBe(true);
      expect(setup.uploadState.isUploadInProgress()).toBe(true);
      expect(parent.get('sibling')!.value).toBe('safe sibling');
      setup.uploads[1].next(result('/documents/pending', 'pending.pdf'));
      render(fixture);
      expect(parent.get('second')!.value).toEqual({ document_url: '/documents/pending', document_binary_url: '/documents/pending/binary', document_filename: 'pending.pdf', document_hash: 'new-hash' });
      expect(setup.uploadState.isUploadInProgress()).toBe(false);
    });
  }

  for (const display of ['MANDATORY', 'OPTIONAL']) {
    it(`cancels only its own pending ${display.toLowerCase()} replacement and preserves the legacy reset contract`, async () => {
      const setup = await harness();
      const fixture = setup.mountPair(display);
      upload(fixture, 'accepted.pdf', 0);
      setup.uploads[0].next(result('/documents/accepted', 'accepted.pdf'));
      upload(fixture, 'replacement.pdf', 0);
      expect(setup.uploads[0].observed).toBe(false);
      upload(fixture, 'sibling.pdf', 1);
      const components = fixture.debugElement.queryAll(By.directive(WriteDocumentFieldComponent)).map(element => element.componentInstance as WriteDocumentFieldComponent);
      const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button[aria-label="Cancel upload"]');
      buttons[0].click();
      render(fixture);
      expect(setup.uploads[1].observed).toBe(false);
      expect(setup.uploads[2].observed).toBe(true);
      expect(components[0].isOwnUploadInProgress()).toBe(false);
      expect(components[1].isOwnUploadInProgress()).toBe(true);
      expect(components[0].isUploadInProgress()).toBe(true);
      expect(setup.uploadState.isUploadInProgress()).toBe(true);
      expect(buttons[0].disabled).toBe(true);
      expect(buttons[1].disabled).toBe(false);
      const expected = display === 'MANDATORY'
        ? { document_url: null, document_binary_url: null, document_filename: null, document_hash: 'new-hash' }
        : { document_url: '/documents/accepted', document_binary_url: '/documents/accepted/binary', document_filename: 'accepted.pdf', document_hash: 'new-hash' };
      expect(fixture.componentInstance.form.get('first')!.value).toEqual(expected);
      setup.uploads[1].next(result('/documents/cancelled', 'replacement.pdf'));
      expect(fixture.componentInstance.form.get('first')!.value).toEqual(expected);
      expect(fixture.componentInstance.form.get('sibling')!.value).toBe('safe sibling');
      setup.uploads[2].next(result('/documents/sibling', 'sibling.pdf'));
      render(fixture);
      expect(setup.uploadState.isUploadInProgress()).toBe(false);
    });
  }

  it('does not offer Cancel after a synchronous successful upload', async () => {
    const setup = await harness();
    setup.uploadFile.mockReturnValueOnce(of(result('/documents/synchronous', 'instant.pdf')));
    const fixture = setup.mount();
    upload(fixture, 'instant.pdf');
    expect(fixture.componentInstance.formGroup.get('document.document_url')!.value).toBe('/documents/synchronous');
    expect(fixture.componentInstance.isOwnUploadInProgress()).toBe(false);
    expect(fixture.componentInstance.isUploadInProgress()).toBe(false);
    expect(fixture.componentInstance.fileUploadSubscription.closed).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[aria-label="Cancel upload"]')!.disabled).toBe(true);
  });

  it('keeps only the replacement owner active and isolates an upload failure from its pending sibling', async () => {
    const setup = await harness();
    const fixture = setup.mountPair();
    upload(fixture, 'old.pdf', 0);
    upload(fixture, 'sibling.pdf', 1);
    upload(fixture, 'replacement.pdf', 0);
    const components = fixture.debugElement.queryAll(By.directive(WriteDocumentFieldComponent)).map(element => element.componentInstance as WriteDocumentFieldComponent);
    expect(setup.uploads.map(stream => stream.observed)).toEqual([false, true, true]);
    expect(components.map(component => component.isOwnUploadInProgress())).toEqual([true, true]);
    setup.uploads[2].error({ status: 422, error: 'unusable upload error' });
    render(fixture);
    expect(components.map(component => component.isOwnUploadInProgress())).toEqual([false, true]);
    expect(components[0].isUploadInProgress()).toBe(true);
    const buttons = (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button[aria-label="Cancel upload"]');
    expect([buttons[0].disabled, buttons[1].disabled]).toEqual([true, false]);
    expect(setup.uploads[1].observed).toBe(true);
    setup.uploads[0].next(result('/documents/stale', 'old.pdf'));
    expect(fixture.componentInstance.form.get('first.document_url')!.value).toBeNull();
  });

  it('preserves global legacy state independently of the additive per-owner query', () => {
    const service = new FileUploadStateService();
    const first = {}, second = {}, idle = {};
    service.beginUpload(first);
    service.beginUpload(second);
    expect([service.isUploadInProgressFor(first), service.isUploadInProgressFor(second), service.isUploadInProgressFor(idle)]).toEqual([true, true, false]);
    service.uploadInProgress = true;
    service.endUpload(first);
    expect(service.isUploadInProgressFor(first)).toBe(false);
    expect(service.isUploadInProgressFor(second)).toBe(true);
    service.endUpload(second);
    expect(service.isUploadInProgress()).toBe(true);
    expect(service.isUploadInProgressFor(idle)).toBe(false);
    service.beginUpload(first);
    service.setUploadInProgress(false);
    expect(service.isUploadInProgress()).toBe(false);
    expect(service.uploadInProgress).toBe(false);
    expect(service.isUploadInProgressFor(first)).toBe(false);
  });

  it('retains the global navigation guard and its explicit legacy clear-all action', () => {
    const service = new FileUploadStateService();
    const first = {}, second = {};
    const confirm = vi.fn(() => true);
    type Window = ConstructorParameters<typeof FileUploadProgressGuard>[1];
    const guard = new FileUploadProgressGuard(service, { confirm } as unknown as Window);
    service.beginUpload(first);
    service.beginUpload(second);
    expect(guard.canDeactivate()).toBe(false);
    expect(confirm).toHaveBeenCalledExactlyOnceWith(FileUploadProgressGuard.CONFIRM_MESSAGE);
    expect([service.isUploadInProgressFor(first), service.isUploadInProgressFor(second)]).toEqual([true, true]);
    confirm.mockReturnValue(false);
    expect(guard.canDeactivate()).toBe(true);
    expect(service.isUploadInProgress()).toBe(false);
    expect([service.isUploadInProgressFor(first), service.isUploadInProgressFor(second)]).toEqual([false, false]);
    confirm.mockClear();
    expect(guard.canDeactivate()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('destroys only its own pending upload and keeps a sibling document active and unchanged until completion', async () => {
    const setup = await harness();
    const fixture = setup.mountPair();
    const { form: parent, sibling } = fixture.componentInstance;
    upload(fixture, 'first.pdf', 0);
    upload(fixture, 'second.pdf', 1);
    const before = parent.get('first')!.value;
    fixture.componentInstance.firstVisible = false;
    render(fixture);
    expect(setup.uploads[0].observed).toBe(false);
    expect(setup.uploads[1].observed).toBe(true);
    expect(setup.uploadState.isUploadInProgress()).toBe(true);
    setup.uploads[0].next(result('/documents/cancelled', 'first.pdf'));
    expect(parent.get('first')!.value).toEqual(before);
    expect(parent.get('sibling')).toBe(sibling);
    expect(sibling.value).toBe('safe sibling');
    setup.uploads[1].next(result('/documents/second', 'second.pdf'));
    render(fixture);
    expect(parent.get('second')!.value).toEqual({ document_url: '/documents/second', document_binary_url: '/documents/second/binary', document_filename: 'second.pdf', document_hash: 'new-hash' });
    expect(parent.get('first')!.value).toEqual(before);
    expect(setup.uploadState.isUploadInProgress()).toBe(false);
  });
});
