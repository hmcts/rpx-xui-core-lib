import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { FieldReadModule, CaseworkerService, JurisdictionService } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { of } from 'rxjs';
import { PALETTE_REGISTRY } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/palette-token';
import { PaletteService } from '../../projects/core-lib/case/editor-source/lib/shared/components/palette/palette.service';

@Component({
  standalone: false,
  template: `<ccd-field-read [caseField]="staffField"></ccd-field-read>
    <ccd-field-read [caseField]="judicialField"></ccd-field-read>`
})
class ReadUserFieldsHost {
  staffField = Object.assign(new CaseField(), {
    id: 'staff', metadata: true, value: { idamId: 'staff-123' }, field_type: { type: 'Complex', id: 'StaffUser' }
  });
  judicialField = Object.assign(new CaseField(), {
    id: 'judge', metadata: true, value: { personalCode: 'P123' }, field_type: { type: 'Complex', id: 'JudicialUser' }
  });
}

export async function createReadUserFieldsHost(): Promise<void> {
  await TestBed.configureTestingModule({
    imports: [FieldReadModule],
    declarations: [ReadUserFieldsHost],
    providers: [
      PaletteService,
      { provide: PALETTE_REGISTRY, useValue: PaletteService },
      { provide: CaseworkerService, useValue: { getUserByIdamId: () => of({ firstName: 'Alex', lastName: 'Morgan' }) } },
      { provide: JurisdictionService, useValue: {
        searchJudicialUsersByPersonalCodes: () => of([{
          fullName: 'Judge Taylor', emailId: 'taylor@example.test'
        }])
      } }
    ]
  }).compileComponents();
  const fixture = TestBed.createComponent(ReadUserFieldsHost);
  fixture.detectChanges();
  await Promise.resolve();
  fixture.detectChanges();
}
