import { HttpHeaders } from '@angular/common/http';
import { Subject, firstValueFrom, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AbstractAppConfig } from '../../projects/core-lib/case/editor-source/lib/app.config';
import { WorkbasketInput, WorkbasketInputModel } from '../../projects/core-lib/case/editor-source/lib/shared/domain/workbasket/workbasket-input.model';
import { HttpService } from '../../projects/core-lib/case/editor-source/lib/shared/services/http/http.service';
import { WorkbasketInputFilterService } from '../../projects/core-lib/case/editor-source/lib/shared/services/workbasket/workbasket-input-filter.service';

function input(label: string, context?: string): WorkbasketInputModel {
  return {
    order: 1,
    label,
    display_context_parameter: context,
    field: { id: 'caseReference', label: 'Original label', value: '', field_type: { id: 'Text', type: 'Text' } }
  } as WorkbasketInputModel;
}

function setup() {
  const http = { get: vi.fn<HttpService['get']>(() => of({ workbasketInputs: [] })) };
  const config = { getCaseDataUrl: vi.fn(() => 'https://data.example.test') };
  const service = new WorkbasketInputFilterService(http as unknown as HttpService, config as unknown as AbstractAppConfig);
  return { service, http, config };
}

describe('WorkbasketInputFilterService Toolkit parity', () => {
  it('requests the selected case type using the legacy URL and media type', async () => {
    const { service, http, config } = setup();
    http.get.mockReturnValue(of({ workbasketInputs: [input('Case reference')] }));
    const values = await firstValueFrom(service.getWorkbasketInputs('PROBATE', 'Grant'));
    expect(config.getCaseDataUrl).toHaveBeenCalledOnce();
    expect(service.getWorkbasketInputUrl('Grant')).toBe('https://data.example.test/internal/case-types/Grant/work-basket-inputs');
    expect(http.get).toHaveBeenCalledOnce();
    const [url, options] = http.get.mock.calls[0];
    expect(url).toBe('https://data.example.test/internal/case-types/Grant/work-basket-inputs');
    expect(options.observe).toBe('body');
    expect(options.headers).toBeInstanceOf(HttpHeaders);
    expect(options.headers?.get('experimental')).toBe('true');
    expect(options.headers?.get('Accept')).toBe(WorkbasketInputFilterService.V2_MEDIATYPE_WORKBASKET_INPUT_DETAILS);
    expect(options.headers?.get('Content-Type')).toBe('application/json');
    expect(values).toHaveLength(1);
    expect(values[0]).toMatchObject({ label: 'Case reference', field: { label: 'Case reference' } });
  });

  it('maps response labels and optional display context onto the field values', async () => {
    const { service, http } = setup();
    const first = input('Surname', '{{ party.surname }}');
    const second = input('State');
    http.get.mockReturnValue(of({ workbasketInputs: [first, second] }));
    const [resultFirst, resultSecond] = await firstValueFrom(service.getWorkbasketInputs('PROBATE', 'Grant'));
    expect(resultFirst.field.label).toBe('Surname');
    expect(resultFirst.field.display_context_parameter).toBe('{{ party.surname }}');
    expect(resultSecond.field.label).toBe('State');
    expect(resultSecond.field.display_context_parameter).toBeUndefined();
  });

  it('rejects an older response after a newer jurisdiction or case type request starts', async () => {
    const { service, http } = setup();
    const oldResponse = new Subject<WorkbasketInput>();
    const currentResponse = new Subject<WorkbasketInput>();
    http.get.mockReturnValueOnce(oldResponse.asObservable()).mockReturnValueOnce(currentResponse.asObservable());
    const oldRequest = firstValueFrom(service.getWorkbasketInputs('PROBATE', 'Grant'));
    const currentRequest = firstValueFrom(service.getWorkbasketInputs('CIVIL', 'Claim'));
    oldResponse.next({ workbasketInputs: [input('Stale')] });
    oldResponse.complete();
    await expect(oldRequest).rejects.toThrow('Response expired');

    currentResponse.next({ workbasketInputs: [input('Current')] });
    currentResponse.complete();
    await expect(currentRequest).resolves.toMatchObject([{ label: 'Current' }]);
    expect(service.isDataValid('CIVIL', 'Claim')).toBe(true);
    expect(service.isDataValid('PROBATE', 'Grant')).toBe(false);
  });
});
