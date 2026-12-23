import { ChangeDetectorRef, Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { Observable, Subject, Subscription, timer } from 'rxjs';
import { of } from 'rxjs/internal/observable/of';
import { catchError, filter, switchMap, takeUntil, tap } from 'rxjs/operators';
import { Person, PersonRole } from './models';
import { FindAPersonService } from './find-person.service';

@Component({
  selector: 'xuilib-find-person',
  templateUrl: './find-person.component.html',
  styleUrls: ['./find-person.component.scss'],
  standalone: false
})

export class FindPersonComponent implements OnInit, OnDestroy {
  @Output() public personSelected = new EventEmitter<Person>();
  @Output() public personFieldChanged = new EventEmitter<void>();
  @Input() public title: string;
  @Input() public boldTitle = 'Find the person';
  @Input() public subTitle = 'Type the name of the person and select them.';
  @Input() public domain = PersonRole.ALL;
  @Input() public findPersonGroup: FormGroup = new FormGroup({});
  @Input() public selectedPerson: string;
  @Input() public submitted: boolean = true;
  @Input() public userIncluded?: boolean = false;
  @Input() public assignedUser?: string | string[];
  @Input() public placeholderContent: string = '';
  @Input() public isNoResultsShown: boolean = true;
  @Input() public showUpdatedColor: boolean = false;
  @Input() public selectedPersons: Person[] = [];
  @Input() public errorMessage: string = 'You must select a name';
  @Input() public idValue: string = '';
  @Input() public services: string = 'IA';
  @Input() public disabled: boolean = null;
  public get effectiveId(): string {
    return this.idValue ?? '';
  }
  public showAutocomplete: boolean = false;
  public findPersonControl: FormControl;
  public filteredOptions: Person[] = [];
  public readonly minSearchCharacters = 2;
  private sub: Subscription;
  private groupStatusSub: Subscription;
  private readonly selectionChanged = new Subject<void>();

  public get hintId(): string { return `sub-title-hint${this.effectiveId}`; }
  public get errorId(): string { return `validation-error${this.effectiveId}`; }
  public get descriptionIds(): string | null {
    return [this.subTitle?.length ? this.hintId : null, this.findPersonGroup?.errors ? this.errorId : null].filter(Boolean).join(' ') || null;
  }

  constructor(private readonly findPersonService: FindAPersonService, private readonly cd: ChangeDetectorRef) {
  }

  public ngOnDestroy() {
    if (this.sub) {
      this.sub.unsubscribe();
    }
    this.groupStatusSub?.unsubscribe();
  }

  public ngOnInit(): void {
    const existing = this.findPersonGroup.get('findPersonControl');
    this.findPersonControl = existing instanceof FormControl ? existing : new FormControl(this.selectedPerson);
    this.findPersonGroup.addControl('findPersonControl', this.findPersonControl);
    this.groupStatusSub = this.findPersonGroup.statusChanges.subscribe(() => this.cd.markForCheck());
    this.sub = this.findPersonControl.valueChanges.pipe(
      tap(() => this.showAutocomplete = false),
      tap(() => this.filteredOptions = []),
      switchMap((searchTerm: string) => timer(300).pipe(
        tap(() => typeof searchTerm === 'string' ? this.personSelected.emit(null) : void 0),
        filter(() => Boolean(searchTerm && searchTerm.length > this.minSearchCharacters)),
        switchMap(() => this.filter(searchTerm).pipe(
          tap(() => this.showAutocomplete = true),
          catchError(() => this.handleFilterError()),
        )),
        takeUntil(this.selectionChanged)
      ))
    ).subscribe((people: Person[]) => {
      this.filteredOptions = people;
      this.cd.detectChanges();
    });
  }

  public filter(searchTerm: string): Observable<Person[]> {
    if (searchTerm && searchTerm.length > this.minSearchCharacters) {
      return this.findPersonService.findByPersonRole(
        searchTerm,
        this.domain,
        this.selectedPersons,
        this.services,
        this.userIncluded,
        this.assignedUser
      );
    }
    return of([]);
  }

  public onSelectionChange(selectedPerson: Person): void {
    this.selectionChanged.next();
    this.showAutocomplete = false;
    this.filteredOptions = [];
    this.personSelected.emit(selectedPerson);
    this.findPersonControl.setValue(this.getDisplayName(selectedPerson), {emitEvent: false, onlySelf: true});
  }

  public getDisplayName(selectedPerson: Person): string {
    if (!selectedPerson) {
      return '';
    }
    if (selectedPerson.domain === PersonRole.JUDICIAL && selectedPerson.fullName) {
      return `${selectedPerson.fullName} (${selectedPerson.email})`;
    }
    return selectedPerson.email ? `${selectedPerson.name} (${selectedPerson.email})` : selectedPerson.name;
  }

  private handleFilterError(): Observable<Person[]> {
    this.filteredOptions = [];
    return of([]);
  }

  public onInput(): void {
    this.personFieldChanged.emit();
  }
}
