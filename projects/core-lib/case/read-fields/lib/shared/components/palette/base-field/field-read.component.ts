import { Inject, Component, ComponentFactoryResolver, ErrorHandler, Injector, Input, Type, OnChanges, OnDestroy, OnInit, Optional, SimpleChanges, ViewChild, ViewContainerRef } from '@angular/core';
import { READ_FIELD_RESOLVER, ReadFieldResolver } from '../../../../../read-field-resolver';
import { FormGroup } from '@angular/forms';
import { plainToClassFromExist } from 'class-transformer';
import { CaseField } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { PALETTE_REGISTRY, PaletteRegistry } from '../palette-token';
import { AbstractFieldReadComponent } from './abstract-field-read.component';

const FIX_CASEFIELD_FOR = ['FixedList', 'DynamicList', 'DynamicMultiSelectList'];

@Component({
  selector: 'ccd-field-read',
  templateUrl: './field-read.html',
  standalone: false
})
export class FieldReadComponent extends AbstractFieldReadComponent implements OnInit, OnChanges, OnDestroy {
  private readonly paletteService: PaletteRegistry;
  private readonly errorHandler: ErrorHandler;
  private destroyed = false;
  private generation = 0;
  @Input()
  public withLabel = false;

  @Input()
  public formGroup: FormGroup = new FormGroup({});

  @Input()
  public caseFields: CaseField[] = [];


  @ViewChild('fieldContainer', { static: false, read: ViewContainerRef })
  public fieldContainer: ViewContainerRef;

  constructor(
    private readonly resolver: ComponentFactoryResolver,
    @Optional() @Inject(PALETTE_REGISTRY) registryToken: Type<PaletteRegistry>,
    injector: Injector,
    @Optional() @Inject(READ_FIELD_RESOLVER) private readonly readResolver: ReadFieldResolver = null
  ) {
    super();
    if (!readResolver) this.paletteService = injector.get(registryToken);
    this.errorHandler = injector.get(ErrorHandler);
  }

  public ngOnInit(): void {
    this.scheduleRead();
  }

  public ngOnChanges(changes: SimpleChanges): void {
    if (this.readResolver && changes['caseField'] && !changes['caseField'].firstChange) {
      this.fieldContainer?.clear();
      this.scheduleRead();
    }
  }

  private scheduleRead(): void {
    const generation = ++this.generation;
    // Allow label interpolation to finish before creating the selected reader.
    Promise.resolve().then(() => {
      if (!this.isCurrent(generation)) return;
      const renderer = this.readResolver
        ? this.readResolver.resolve(this.caseField)
        : this.paletteService.getFieldComponentClass(this.caseField, false);
      if (renderer instanceof Promise) {
        return renderer.then(result => {
          if (this.isCurrent(generation)) this.createReader(result);
        });
      }
      this.createReader(renderer);
    }).catch(error => {
      if (this.isCurrent(generation)) this.errorHandler.handleError(error);
    });
  }

  private isCurrent(generation: number): boolean {
    return !this.destroyed && generation === this.generation;
  }

  private createReader(componentClass: Type<unknown>): void {
    const injector = Injector.create({
      providers: [],
      parent: this.fieldContainer?.injector
    });

    const component = this.resolver.resolveComponentFactory(componentClass).create(injector);

    // Provide component @Inputs
    // Only Fixed list use plainToClassFromExist
    // Better performance
    // TODO AW 30/12/20 figure out why FixedLists need plainToClassFromExist
    // Added a check to make sure it's NOT already a CaseField and then
    // assigning it back to this.caseField so we don't create separation.
    if (FIX_CASEFIELD_FOR.indexOf(this.caseField.field_type.type) > -1 && !(this.caseField instanceof CaseField)) {
      this.caseField = plainToClassFromExist(new CaseField(), this.caseField);
    }
    const instance = component.instance as Record<string, unknown>;
    instance['caseField'] = this.caseField;
    instance['caseFields'] = this.caseFields;
    instance['formGroup'] = this.formGroup;
    instance['topLevelFormGroup'] = this.topLevelFormGroup;
    instance['idPrefix'] = this.idPrefix;
    instance['parent'] = this.parent;
    instance['caseReference'] = this.caseReference;
    instance['context'] = this.context;
    instance['labelCanBeTranslated'] = this.labelCanBeTranslated(this.caseField);

    this.fieldContainer?.insert(component.hostView);
  }

  public ngOnDestroy(): void {
    this.destroyed = true;
  }

  private labelCanBeTranslated(caseField: CaseField): boolean {
    return !!(caseField.field_type.type === 'Label' && caseField.label);
  }
}
