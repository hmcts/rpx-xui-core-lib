import { ChangeDetectorRef, Component, EventEmitter, Input, Optional, Output } from '@angular/core';
import type { FilterConfigOption } from '@hmcts/rpx-xui-core-lib/ui/search-location';
import type { MatOptionSelectionChange } from '@angular/material/core';

@Component({
  selector: 'exui-search-service',
  templateUrl: './search-service.component.html',
  styleUrls: ['./search-service.component.scss'],
  standalone: false
})
export class SearchServiceComponent {
  public constructor(@Optional() private readonly cdRef: ChangeDetectorRef | null = null) {}

  @Input() public inputId = 'inputServiceSearch';
  @Input() public options: FilterConfigOption[];
  @Input() public selectedOptions: FilterConfigOption[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Preserve the published CommonLib input type for legacy template bindings.
  @Input() public disabled: any;
  @Input() public showAutocomplete: boolean = false;
  @Input() public searchTerm = '';
  @Output() public searchTermChange: EventEmitter<string> = new EventEmitter<string>();
  @Output() public optionChanged: EventEmitter<FilterConfigOption> = new EventEmitter<FilterConfigOption>();
  public readonly MIN_SEARCH_CHARACTERS = 3;

  public get filteredOptions(): FilterConfigOption[] {
    const remainingServices = this.options.filter((s) => !this.selectedOptions.find((ss) => ss.key === s.key));

    return this.searchTerm?.length >= this.MIN_SEARCH_CHARACTERS ?
      remainingServices.filter((s) => s.label.toLowerCase().includes(this.searchTerm.toLowerCase()))
      : remainingServices;
  }

  public resetSearchTerm(): void {
    this.searchTerm = '';
    this.searchTermChange.emit(this.searchTerm);
    this.cdRef?.markForCheck();
  }

  public onSearchTermChanged(value: string): void {
    this.searchTerm = value;
    this.searchTermChange.emit(this.searchTerm);
  }

  public onSelectionChanged($event: MatOptionSelectionChange): void {
    const label = $event.source?.value;
    if (label && $event.source.selected) {
      const selectedService = this.options.find((s) => s.label === label);
      this.optionChanged.emit(selectedService);
    }
  }
}
