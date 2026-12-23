import { ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Optional, Output } from '@angular/core';
import { READ_ACCESS } from '../../domain/case-view/access-types.model';
import { Jurisdiction } from '../../domain/definition/jurisdiction.model';
import { DefinitionsService } from '../../services/definitions/definitions.service';

@Component({
  selector: 'ccd-search-filters-wrapper',
  templateUrl: './search-filters-wrapper.component.html',
  standalone: false
})

export class SearchFiltersWrapperComponent implements OnInit {

    @Input()
    public autoApply: boolean;

    @Input()
    public resultsHeadingId?: string | null;

    @Output()
    // Preserve the Toolkit public event contract until consumer migration.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    public onApply: EventEmitter<any> = new EventEmitter();

    @Output()
    // Preserve the Toolkit public event contract until consumer migration.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    public onReset: EventEmitter<any> = new EventEmitter();

    @Output()
    // Preserve the Toolkit public event contract until consumer migration.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    public onJurisdiction: EventEmitter<any> = new EventEmitter();

    public jurisdictions: Jurisdiction[];
    public isVisible: boolean;

    constructor(
        private readonly definitionsService: DefinitionsService,
        @Optional() private readonly changeDetectorRef?: ChangeDetectorRef
    ) {
    }

    public ngOnInit(): void {
        this.isVisible = false;

        this.definitionsService.getJurisdictions(READ_ACCESS)
            .subscribe(jurisdictions => {
                this.isVisible = true;
                this.jurisdictions = jurisdictions;
                this.changeDetectorRef?.markForCheck();
            });
    }

    public onWrapperApply(value: unknown) {
        this.onApply.emit(value);
    }

    public onWrapperReset(value: unknown) {
        this.onReset.emit(value);
    }

    public onWrapperJurisdiction(value: unknown) {
        this.onJurisdiction.emit(value);
    }
}
