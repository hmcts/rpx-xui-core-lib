import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { CaseListFiltersComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/case-list-filters/case-list-filters.component';
import { READ_ACCESS } from '../../projects/core-lib/case/editor-source/lib/shared/domain/case-view/access-types.model';

describe('Case list filters compatibility contract', () => {
  it('hides the wrapper when no jurisdictions are available', () => {
    const getJurisdictions = vi.fn().mockReturnValue(of([]));
    const component = new CaseListFiltersComponent({ getJurisdictions } as never);

    component.ngOnInit();

    expect(getJurisdictions).toHaveBeenCalledWith(READ_ACCESS);
    expect(component.isVisible).toBe(false);
    expect(component.jurisdictions).toEqual([]);
  });

  it('retains jurisdictions and exposes the wrapper when data is available', () => {
    const jurisdictions = [{ id: 'CIVIL', name: 'Civil' }] as never[];
    const component = new CaseListFiltersComponent({
      getJurisdictions: vi.fn().mockReturnValue(of(jurisdictions))
    } as never);

    component.ngOnInit();

    expect(component.isVisible).toBe(true);
    expect(component.jurisdictions).toBe(jurisdictions);
  });

  it('forwards wrapper apply and reset payloads unchanged', () => {
    const component = new CaseListFiltersComponent({ getJurisdictions: () => of([]) } as never);
    const apply = vi.spyOn(component.onApply, 'emit');
    const reset = vi.spyOn(component.onReset, 'emit');
    const payload = { jurisdiction: 'CIVIL', page: 2 };

    component.onWrapperApply(payload);
    component.onWrapperReset(payload);

    expect(apply).toHaveBeenCalledWith(payload);
    expect(reset).toHaveBeenCalledWith(payload);
  });
});
