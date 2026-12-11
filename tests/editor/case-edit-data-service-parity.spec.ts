import { firstValueFrom } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { CaseEditDataService } from '../../projects/core-lib/case/editor-source/lib/shared/commons/case-edit-data/case-edit-data.service';

describe('CaseEditDataService Toolkit parity', () => {
  it('publishes the case title through the observable', async () => {
    const service = new CaseEditDataService();
    service.setCaseTitle('mr');

    await expect(firstValueFrom(service.caseTitle$)).resolves.toBe('mr');
  });

  it('publishes the event trigger name through the observable', async () => {
    const service = new CaseEditDataService();
    service.setCaseEventTriggerName('review');

    await expect(firstValueFrom(service.caseEventTriggerName$)).resolves.toBe('review');
  });

  it('publishes the supplied form validation errors', async () => {
    const service = new CaseEditDataService();
    const errors = [{ id: 'field-name', message: 'Enter a name' }];
    service.setFormValidationErrors(errors);

    await expect(firstValueFrom(service.caseFormValidationErrors$)).resolves.toEqual(errors);
  });

  it('adds a form validation error to the initially empty collection', async () => {
    const service = new CaseEditDataService();
    const error = { id: 'field-name', message: 'Enter a name' };
    service.addFormValidationError(error);

    await expect(firstValueFrom(service.caseFormValidationErrors$)).resolves.toEqual([error]);
  });

  it('publishes the trigger submit event state', async () => {
    const service = new CaseEditDataService();
    service.setTriggerSubmitEvent(true);

    await expect(firstValueFrom(service.caseTriggerSubmitEvent$)).resolves.toBe(true);
  });

  it('clears previously published form validation errors', async () => {
    const service = new CaseEditDataService();
    service.setFormValidationErrors([{ id: 'field-name', message: 'Enter a name' }]);
    service.clearFormValidationErrors();

    await expect(firstValueFrom(service.caseFormValidationErrors$)).resolves.toEqual([]);
  });
});
