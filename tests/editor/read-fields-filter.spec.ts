import { describe, expect, it } from 'vitest';
import { FormControl, FormGroup } from '@angular/forms';
import { CaseField, FieldType } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { ReadFieldsFilterPipe as CoreReadFieldsFilterPipe } from '@hmcts/rpx-xui-core-lib/case/read-fields';
import { FieldsFilterPipe } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/complex/fields-filter.pipe';
import { ReadFieldsFilterPipe } from '../../projects/core-lib/case/editor-source/lib/shared/pipes/complex/ccd-read-fields-filter.pipe';

export const registered = true;

describe('Read field filtering migration contract', () => {
  it('keeps populated fields and labels while filtering empty values', () => {
    const field = (id: string, type: string, value: unknown, label = '') => Object.assign(new CaseField(), { id, label, field_type: { id: type, type }, value });
    const parent = field('parent', 'Complex', { populated: 'value', empty: '' });
    parent.field_type.complex_fields = [field('populated', 'Text', null), field('empty', 'Text', null), field('label', 'Label', null, 'Heading')];
    expect(new ReadFieldsFilterPipe().transform(parent).map(item => item.id)).toEqual(['populated', 'label']);
  });

  describe('isolated collection show-condition context parity', () => {
    const makeField = (id: string, type: string, value: unknown, showCondition?: string) => Object.assign(new CaseField(), {
      id,
      value,
      show_condition: showCondition,
      field_type: Object.assign(new FieldType(), { id: type, type })
    });

    function hearingFixture(dateType: string | null = 'DATE_RANGE') {
      const dates = ['fromDate', 'toDate', 'date'].map(id => makeField(
        id,
        'Date',
        null,
        `unavailableDateType="${id === 'date' ? 'SINGLE_DATE' : 'DATE_RANGE'}"`
      ));
      const item = makeField('0', 'Complex', {
        fromDate: '2026-01-01',
        toDate: '2026-01-02',
        date: '2026-01-01',
        unavailableDateType: dateType === null ? undefined : dateType
      });
      item.field_type.complex_fields = dates;
      const collection = makeField('smallClaimUnavailableDate', 'Collection', [{ id: 'item-1', value: item.value }]);
      collection.field_type.collection_field_type = item.field_type;
      item.parent = collection;
      dates.forEach(field => field.parent = item);

      const respondent = makeField('respondent1DQHearingSmallClaim', 'Complex', {
        unavailableDatesRequired: 'Yes',
        smallClaimUnavailableDate: collection.value
      });
      respondent.field_type.complex_fields = [collection];
      collection.parent = respondent;
      const applicant = makeField('applicant1DQSmallClaimHearing', 'Complex', {
        unavailableDatesRequired: 'No',
        smallClaimUnavailableDate: undefined
      });
      const data = {
        respondent1DQHearingSmallClaim: respondent.value,
        applicant1DQSmallClaimHearing: applicant.value
      };
      const root = new FormGroup({ data: new FormControl(data) });
      const pipe = new CoreReadFieldsFilterPipe();
      const renderParent = (parent: CaseField) => pipe.transform(
        parent, false, undefined, true, root.controls.data, 'parent_value', ''
      );
      const renderItem = (target = item) => pipe.transform(
        target, false, undefined, true, root.controls.data,
        `parent_smallClaimUnavailableDate_${target.id}_value`, `smallClaimUnavailableDate_${target.id}_`
      );
      return { applicant, respondent, item, collection, data, renderParent, renderItem };
    }

    [true, false].forEach(applicantFirst => {
      ['DATE_RANGE', 'SINGLE_DATE'].forEach(dateType => {
        it(`evaluates ${dateType} collection conditions with applicantFirst=${applicantFirst}`, () => {
          const fixture = hearingFixture(dateType);
          const siblings = applicantFirst ? [fixture.applicant, fixture.respondent] : [fixture.respondent, fixture.applicant];
          const expected = dateType === 'DATE_RANGE' ? [false, false, true] : [true, true, false];

          siblings.forEach(fixture.renderParent);
          const firstPass = fixture.renderItem().map(field => field.hidden);
          expect(firstPass).toEqual(expected);
          siblings.reverse().forEach(fixture.renderParent);
          expect(fixture.renderItem().map(field => field.hidden)).toEqual(expected);
          expect(fixture.data.respondent1DQHearingSmallClaim.smallClaimUnavailableDate[0].value).toBe(fixture.item.value);
        });
      });
    });

    it('evaluates an item before either sibling parent is rendered', () => {
      const fixture = hearingFixture();
      expect(fixture.renderItem().map(field => field.hidden)).toEqual([false, false, true]);
    });

    it('keeps sibling collection items independent across repeated renders', () => {
      const fixture = hearingFixture();
      const second = makeField('1', 'Complex', { ...fixture.item.value, unavailableDateType: 'SINGLE_DATE' });
      second.field_type.complex_fields = fixture.item.field_type.complex_fields;
      second.parent = fixture.collection;

      expect(fixture.renderItem().map(field => field.hidden)).toEqual([false, false, true]);
      expect(fixture.renderItem(second).map(field => field.hidden)).toEqual([true, true, false]);
      expect(fixture.renderItem().map(field => field.hidden)).toEqual([false, false, true]);
    });

    it('hides date fields when the collection item has no date discriminator', () => {
      const fixture = hearingFixture();
      fixture.item.value.unavailableDateType = undefined;
      expect(fixture.renderItem().map(field => field.hidden)).toEqual([true, true, true]);
    });

    it('keeps root conditions for a prefixed complex field outside a collection', () => {
      const child = makeField('detail', 'Text', 'Value', 'globalFlag="Yes"');
      const complex = makeField('complex', 'Complex', { detail: 'Value' });
      complex.field_type.complex_fields = [child];
      const root = new FormGroup({ data: new FormControl({ globalFlag: 'Yes' }) });

      const result = new CoreReadFieldsFilterPipe().transform(
        complex, false, undefined, true, root.controls.data, 'parent_complex_value', 'complex_'
      );
      expect(result[0].hidden).toBe(false);
    });

    it('does not mutate shared form data when sibling values include undefined', () => {
      const fixture = hearingFixture();
      const before = structuredClone(fixture.data);
      expect(() => fixture.renderParent(fixture.applicant)).not.toThrow();
      expect(fixture.data).toEqual(before);
    });

    it('preserves a qualified collection condition beside an explicitly hidden date field', () => {
      const fixture = hearingFixture();
      fixture.item.field_type.complex_fields[0].show_condition = 'smallClaimUnavailableDate.unavailableDateType="DATE_RANGE"';
      fixture.item.field_type.complex_fields[1].display_context = 'HIDDEN';

      expect(fixture.renderItem().map(field => field.hidden)).toEqual([false, true, true]);
    });

    it('keeps frozen shared data unchanged when a collection parent value is empty', () => {
      const child = makeField('childField', 'Text', null, 'parentField="Yes"');
      const nested = makeField('nestedComplex', 'Complex', { parentField: 'Yes' });
      nested.field_type.complex_fields = [child];
      const parentItem = makeField('0', 'Complex', {});
      const collection = makeField('collectionParent', 'Collection', []);
      collection.field_type.collection_field_type = nested.field_type;
      child.parent = nested;
      nested.parent = parentItem;
      parentItem.parent = collection;
      const data = Object.freeze({ unrelated: 'value' });
      const form = new FormGroup({ data: new FormControl(data) });

      const result = new CoreReadFieldsFilterPipe().transform(
        nested, true, undefined, true, form.controls.data, 'parent_value', ''
      );
      expect(result.map(field => field.hidden)).toEqual([false]);
      expect(data).toEqual({ unrelated: 'value' });
    });
  });
  it('reads the selected collection entry without using a neighbouring entry', () => {
    const field = (id: string, type: string, value: unknown) => Object.assign(new CaseField(), { id, field_type: { id: type, type }, value });
    const parent = field('parent', 'Complex', [{ value: { name: 'First' } }, { value: { name: 'Second' } }]);
    parent.field_type.complex_fields = [field('name', 'Text', null)];
    const result = new FieldsFilterPipe().transform(parent, false, 1);
    expect(result.length).toBe(1);
    expect(result[0].value).toBe('Second');

    const deepName = {
      id: 'FirstName', label: 'First name', display_context: 'OPTIONAL',
      field_type: { id: 'Text', type: 'Text' }
    } as CaseField;
    const nameContainer = {
      id: 'FirstNameContainer', label: 'First name container', display_context: 'OPTIONAL',
      field_type: { id: 'Complex', type: 'Complex', complex_fields: [deepName] }
    } as CaseField;
    const outerContainer = {
      id: 'FirstNameContainerContainer', label: 'First name container container', display_context: 'OPTIONAL',
      field_type: { id: 'Complex', type: 'Complex', complex_fields: [nameContainer] }
    } as CaseField;
    const collectionParent = {
      id: 'Person', label: 'Person', display_context: 'OPTIONAL',
      field_type: { id: 'Person', type: 'Complex', complex_fields: [outerContainer] },
      value: [{ value: { FirstNameContainerContainer: { FirstNameContainer: { FirstName: 'Doe' } } } }]
    } as CaseField;
    expect(new FieldsFilterPipe().transform(collectionParent, false, 0)).toHaveLength(1);
  });

  it('Core read field pipe rejects missing complex input and can retain empty child fields', () => {
    const pipe = new CoreReadFieldsFilterPipe();
    const empty = Object.assign(new CaseField(), {
      id: 'empty', field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' }), value: null
    });

    expect(pipe.transform(null as unknown as CaseField)).toEqual([]);
    expect(pipe.transform({} as CaseField)).toEqual([]);
    const parent = Object.assign(new CaseField(), {
      id: 'parent', value: {}, field_type: Object.assign(new FieldType(), { id: 'Complex', type: 'Complex', complex_fields: [empty] })
    });
    expect(pipe.transform(parent)).toEqual([]);
    expect(pipe.transform(parent, true).map(item => item.id)).toEqual(['empty']);
  });

  it('Core read field pipe returns no fields for an explicitly empty child metadata list', () => {
    const parent = Object.assign(new CaseField(), {
      id: 'test', label: 'Claimants details', display_context: 'COMPLEX', value: 'test1',
      field_type: Object.assign(new FieldType(), { id: 'Party', type: 'Text', complex_fields: [] })
    });

    expect(new CoreReadFieldsFilterPipe().transform(parent)).toEqual([]);
  });

  it('Core read field pipe omits a nested complex parent when its visible children are empty', () => {
    const nested = Object.assign(new CaseField(), {
      id: 'factorsParenting',
      label: 'Factors affecting parenting',
      value: { alcoholDrugAbuse: null, domesticViolence: null },
      field_type: Object.assign(new FieldType(), {
        id: 'FactorsParenting',
        type: 'Complex',
        complex_fields: [
          Object.assign(new CaseField(), {
            id: 'pageHeader', label: 'Parenting evidence', value: null,
            field_type: Object.assign(new FieldType(), { id: 'Label', type: 'Label' })
          }),
          Object.assign(new CaseField(), {
            id: 'alcoholDrugAbuse', label: 'Alcohol or drug abuse', value: null,
            field_type: Object.assign(new FieldType(), { id: 'YesOrNo', type: 'YesOrNo' })
          }),
          Object.assign(new CaseField(), {
            id: 'domesticViolence', label: 'Domestic violence', value: null,
            field_type: Object.assign(new FieldType(), { id: 'YesOrNo', type: 'YesOrNo' })
          })
        ]
      })
    });
    const parent = Object.assign(new CaseField(), {
      id: 'ViewApplicationTab', value: { factorsParenting: nested.value },
      field_type: Object.assign(new FieldType(), { id: 'ViewApplicationTab', type: 'Complex', complex_fields: [nested] })
    });

    expect(new CoreReadFieldsFilterPipe().transform(parent, false, undefined, true)).toEqual([]);
  });

  it('Core read field pipe hydrates parent values and retains labels and always-null fields', () => {
    const field = (id: string, type: string, value: unknown, label = '') => Object.assign(new CaseField(), {
      id, label, value, field_type: Object.assign(new FieldType(), { id: type, type })
    });
    const populated = field('name', 'Text', null);
    const empty = field('empty', 'Text', null);
    const heading = field('heading', 'Label', null, 'Details');
    const nullViewer = field('payments', 'CasePaymentHistoryViewer', null);
    const parent = field('parent', 'Complex', { name: 'Ada', empty: '' });
    parent.field_type.complex_fields = [populated, empty, heading, nullViewer];
    const inputField = parent.field_type.complex_fields[0];

    const result = new CoreReadFieldsFilterPipe().transform(parent);

    expect(result.map(item => item.id)).toEqual(['name', 'heading', 'payments']);
    expect(result[0].value).toBe('Ada');
    expect(inputField.value).toBeNull();
  });

  it('Core read field pipe retains empty labels only when requested and keeps always-null viewer fields', () => {
    const field = (id: string, type: string, label = '') => Object.assign(new CaseField(), {
      id, label, value: null, field_type: Object.assign(new FieldType(), { id: type, type })
    });
    const emptyLabel = field('heading', 'Label');
    const payments = field('payments', 'CasePaymentHistoryViewer');
    const parent = Object.assign(new CaseField(), {
      id: 'parent', value: {}, field_type: Object.assign(new FieldType(), {
        id: 'Complex', type: 'Complex', complex_fields: [emptyLabel, payments]
      })
    });
    const pipe = new CoreReadFieldsFilterPipe();

    expect(pipe.transform(parent, true).map(item => item.id)).toEqual(['heading', 'payments']);
    expect(pipe.transform(parent).map(item => item.id)).toEqual(['payments']);
  });

  it('Core read field pipe retains a labelled empty Label child when keepEmpty is requested', () => {
    const heading = Object.assign(new CaseField(), {
      id: 'heading', label: 'Applicant details', value: null,
      field_type: Object.assign(new FieldType(), { id: 'Label', type: 'Label' })
    });
    const parent = Object.assign(new CaseField(), {
      id: 'parent', value: {}, field_type: Object.assign(new FieldType(), {
        id: 'Complex', type: 'Complex', complex_fields: [heading]
      })
    });

    expect(new CoreReadFieldsFilterPipe().transform(parent, true).map(item => item.id)).toEqual(['heading']);
  });

  it('Editor field filter retains a Complex with an externally populated great-grandchild', () => {
    const leaf = Object.assign(new CaseField(), {
      id: 'FirstName', field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' })
    });
    const container = Object.assign(new CaseField(), {
      id: 'FirstNameContainer', field_type: Object.assign(new FieldType(), {
        id: 'Complex', type: 'Complex', complex_fields: [leaf]
      })
    });
    const containerContainer = Object.assign(new CaseField(), {
      id: 'FirstNameContainerContainer', field_type: Object.assign(new FieldType(), {
        id: 'Complex', type: 'Complex', complex_fields: [container]
      })
    });
    const person = Object.assign(new CaseField(), {
      id: 'Person', value: { FirstNameContainerContainer: { FirstNameContainer: { FirstName: 'Doe' } } },
      field_type: Object.assign(new FieldType(), {
        id: 'Person', type: 'Complex', complex_fields: [containerContainer]
      })
    });

    expect(new FieldsFilterPipe().transform(person).map(item => item.id)).toEqual(['FirstNameContainerContainer']);
  });

  it('Core read field pipe selects values from the requested collection row', () => {
    const child = Object.assign(new CaseField(), {
      id: 'name', value: null, field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' })
    });
    const parent = Object.assign(new CaseField(), {
      id: 'rows', value: [{ value: { name: 'First' } }, { value: { name: 'Second' } }],
      field_type: Object.assign(new FieldType(), { id: 'Complex', type: 'Complex', complex_fields: [child] })
    });

    expect(new CoreReadFieldsFilterPipe().transform(parent, false, 1).map(item => item.value)).toEqual(['Second']);
  });

  it('Core read field pipe evaluates show conditions and marks hidden display fields', () => {
    const field = (id: string, showCondition?: string, displayContext = 'OPTIONAL') => Object.assign(new CaseField(), {
      id, value: null, show_condition: showCondition, display_context: displayContext,
      field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' })
    });
    const visible = field('visible', 'visible="shown"');
    const conditional = field('conditional', 'conditional="other"');
    const displayHidden = field('display-hidden', undefined, 'HIDDEN');
    const parent = Object.assign(new CaseField(), {
      id: 'parent', value: { visible: 'shown', conditional: 'hidden', 'display-hidden': 'secret' },
      field_type: Object.assign(new FieldType(), {
        id: 'Complex', type: 'Complex', complex_fields: [visible, conditional, displayHidden]
      })
    });

    const result = new CoreReadFieldsFilterPipe().transform(parent, false, undefined, true);

    expect(result.map(item => [item.id, item.hidden])).toEqual([
      ['visible', false], ['conditional', true], ['display-hidden', true]
    ]);
  });

  it('Core read field pipe evaluates show conditions with form and metadata context', () => {
    const field = (id: string, showCondition: string) => Object.assign(new CaseField(), {
      id, value: null, show_condition: showCondition,
      field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' })
    });
    const parent = Object.assign(new CaseField(), {
      id: 'address', value: {
        type: 'ORGANISATION', accepted: 'Yes', 'individual-only': 'present', ready: 'present'
      },
      field_type: Object.assign(new FieldType(), {
        id: 'Complex', type: 'Complex', complex_fields: [
          field('individual-only', 'type="INDIVIDUAL"'), field('accepted', 'accepted="Yes"'),
          field('ready', 'STATE="readyToList"')
        ]
      })
    });
    const root = new FormGroup({
      data: new FormGroup({ address: new FormGroup({ type: new FormControl('ORGANISATION') }) })
    });
    const pipe = new CoreReadFieldsFilterPipe();

    expect(pipe.transform(parent, false, undefined, true, root.controls.data, undefined, 'address_0')
      .map(item => [item.id, item.hidden])).toEqual([
      ['individual-only', true], ['accepted', false], ['ready', true]
    ]);
    expect(pipe.transform(parent, false, undefined, true, root.controls.data, undefined, '')
      .map(item => [item.id, item.hidden])).toEqual([
      ['individual-only', true], ['accepted', false], ['ready', true]
    ]);
    expect(pipe.transform(parent, false, undefined, true, { STATE: 'readyToList', accepted: 'Yes' } as never)
      .map(item => [item.id, item.hidden])).toEqual([
      ['individual-only', true], ['accepted', false], ['ready', false]
    ]);
  });

  it('Core read field pipe combines nested values with collection row context and falls back safely', () => {
    const field = (id: string, type: string, value: unknown, showCondition?: string) => Object.assign(new CaseField(), {
      id, value, show_condition: showCondition,
      field_type: Object.assign(new FieldType(), { id: type, type })
    });
    const parentAnswer = field('parent-answer', 'Text', null, 'parentAnswer="Yes"');
    const nestedAnswer = field('nested-answer', 'Text', null, 'nestedAnswer="Show"');
    const nested = field('nested', 'Complex', { nestedAnswer: 'Show' });
    nested.field_type.complex_fields = [parentAnswer, nestedAnswer];
    const row = field('row', 'Complex', { parentAnswer: 'Yes', nested: nested.value });
    nested.parent = row;
    const collection = field('rows', 'Collection', []);
    row.parent = collection;
    const pipe = new CoreReadFieldsFilterPipe();
    const transform = () => pipe.transform(nested, true, undefined, true, {} as never, 'parent_value', '');

    expect(transform().map(item => [item.id, item.hidden])).toEqual([
      ['parent-answer', false], ['nested-answer', false]
    ]);
    row.value = {};
    expect(transform().map(item => [item.id, item.hidden])).toEqual([
      ['parent-answer', true], ['nested-answer', false]
    ]);
    row.parent = undefined;
    expect(transform().map(item => [item.id, item.hidden])).toEqual([
      ['parent-answer', true], ['nested-answer', false]
    ]);
    nested.parent = collection;
    expect(transform().map(item => [item.id, item.hidden])).toEqual([
      ['parent-answer', true], ['nested-answer', false]
    ]);
  });

  it('keeps a complex collection only when a row has a populated child field', () => {
    const name = Object.assign(new CaseField(), {
      id: 'name', value: null, field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' })
    });
    const people = Object.assign(new CaseField(), {
      id: 'people', value: null,
      field_type: Object.assign(new FieldType(), {
        id: 'Collection', type: 'Collection',
        collection_field_type: Object.assign(new FieldType(), { id: 'Person', type: 'Complex', complex_fields: [name] })
      })
    });
    const parent = Object.assign(new CaseField(), {
      id: 'parent', value: { people: [{ value: { name: 'Ada' } }, { value: { name: '' } }] },
      field_type: Object.assign(new FieldType(), { id: 'Complex', type: 'Complex', complex_fields: [people] })
    });
    const pipe = new CoreReadFieldsFilterPipe();

    expect(pipe.transform(parent).map(item => item.id)).toEqual(['people']);
    parent.value = { people: [{ value: { name: '' } }] };
    expect(pipe.transform(parent)).toEqual([]);
  });

  it('filters empty simple collections and retains populated ones', () => {
    const collection = Object.assign(new CaseField(), {
      id: 'values', value: null,
      field_type: Object.assign(new FieldType(), {
        id: 'Collection', type: 'Collection', collection_field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' })
      })
    });
    const parent = Object.assign(new CaseField(), {
      id: 'parent', value: { values: [] },
      field_type: Object.assign(new FieldType(), { id: 'Complex', type: 'Complex', complex_fields: [collection] })
    });
    const pipe = new CoreReadFieldsFilterPipe();

    expect(pipe.transform(parent)).toEqual([]);
    parent.value = { values: [{ value: 'one' }] };
    expect(pipe.transform(parent).map(item => item.id)).toEqual(['values']);
  });

  it('recognises selected dynamic-list values while filtering an empty dynamic list', () => {
    const selected = Object.assign(new CaseField(), {
      id: 'selected', value: { list_items: [{ code: 'A', label: 'Alpha' }], value: { code: 'A' } },
      field_type: Object.assign(new FieldType(), { id: 'DynamicList', type: 'DynamicList' })
    });
    const empty = Object.assign(new CaseField(), {
      id: 'empty', value: { list_items: [], value: null },
      field_type: Object.assign(new FieldType(), { id: 'DynamicList', type: 'DynamicList' })
    });
    const parent = Object.assign(new CaseField(), {
      id: 'parent', value: {},
      field_type: Object.assign(new FieldType(), { id: 'Complex', type: 'Complex', complex_fields: [selected, empty] })
    });

    expect(new CoreReadFieldsFilterPipe().transform(parent).map(item => item.id)).toEqual(['selected']);
  });

  it('omits a null dynamic-list selection in source-shaped hearing and metadata context', () => {
    const listItems = [
      { code: 'INTER', label: 'In Person' },
      { code: 'NA', label: 'Not In Attendance' },
      { code: 'ONPPRS', label: 'On the Papers' },
      { code: 'TEL', label: 'Telephone' },
      { code: 'VID', label: 'Video' }
    ];
    const channel = { list_items: listItems, value: null as string | null };
    const dynamic = Object.assign(new CaseField(), {
      id: 'localAuthorityHearingChannel', value: channel, list_items: listItems,
      display_context: 'OPTIONAL', label: 'Local authority',
      field_type: Object.assign(new FieldType(), { id: 'DynamicList', type: 'DynamicList' })
    });
    const hiddenLabel = Object.assign(new CaseField(), {
      id: 'addNewHearingLabel', value: undefined, display_context: 'HIDDEN', label: 'Add new Hearing',
      field_type: Object.assign(new FieldType(), { id: 'Label', type: 'Label' })
    });
    const attendance = Object.assign(new CaseField(), {
      id: 'allPartiesAttendHearingSameWayYesOrNo', value: undefined, display_context: 'MANDATORY',
      label: 'Will all parties attend the hearing in the same way?',
      field_type: Object.assign(new FieldType(), { id: 'YesOrNo', type: 'YesOrNo' })
    });
    const value = { addNewHearingLabel: null as string | null, allPartiesAttendHearingSameWayYesOrNo: 'No', localAuthorityHearingChannel: channel };
    const hearing = Object.assign(new CaseField(), {
      id: '0', label: 'Hearing 1', value,
      field_type: Object.assign(new FieldType(), { id: 'HearingData', type: 'Complex', complex_fields: [dynamic, hiddenLabel, attendance] })
    });
    const form = new FormGroup({ data: new FormGroup({
      addNewHearingLabel: new FormControl(null),
      allPartiesAttendHearingSameWayYesOrNo: new FormControl('No'),
      localAuthorityHearingChannel: new FormControl(channel)
    }) });
    const metadata = { ACCESS_GRANTED: 'STANDARD', ACCESS_PROCESS: 'NONE', CASE_REFERENCE: 1699282593769522,
      CASE_TYPE: 'Benefit', JURISDICTION: 'SSCS', STATE: 'readyToList' };
    const values = { ...metadata, ...form.controls.data.value };
    const metadataForm = new FormGroup({ data: new FormControl(values) });

    expect(new CoreReadFieldsFilterPipe().transform(hearing, false, undefined, true, metadataForm.controls.data).map(field => field.id))
      .toEqual(['addNewHearingLabel', 'allPartiesAttendHearingSameWayYesOrNo']);
  });

  it('Core read field pipe builds collection context without mutating row values', () => {
    const field = (id: string, type: string, value: unknown) => Object.assign(new CaseField(), {
      id, value,
      field_type: Object.assign(new FieldType(), { id: type, type })
    });
    const conditional = field('child', 'Text', 'visible');
    const row = field('row', 'Complex', { parentAnswer: 'yes' });
    row.field_type.complex_fields = [field('nested', 'Complex', { nestedAnswer: 'yes' })];
    row.field_type.complex_fields[0].parent = row;
    row.field_type.complex_fields[0].field_type.complex_fields = [conditional];
    const collection = field('rows', 'Collection', []);
    row.parent = collection;
    const originalRowValue = { ...row.value as object };

    const result = new CoreReadFieldsFilterPipe().transform(
      row.field_type.complex_fields[0], false, undefined, false, {} as never, 'parent_value', ''
    );

    expect(result.map(item => item.id)).toEqual(['child']);
    expect(row.value).toEqual(originalRowValue);
  });

  it('Core read field pipe evaluates combined parent and nested conditions without mutating the parent value', () => {
    const field = (id: string, type: string, value: unknown, showCondition?: string) => Object.assign(new CaseField(), {
      id, value, show_condition: showCondition,
      field_type: Object.assign(new FieldType(), { id: type, type })
    });
    const nestedAnswer = field('nestedAnswer', 'Text', null, 'parentAnswer="Yes" AND nestedAnswer="Show"');
    const nested = field('nested', 'Complex', { nestedAnswer: 'Show' });
    nested.field_type.complex_fields = [nestedAnswer];
    nestedAnswer.parent = nested;
    const rowValue = Object.freeze({ parentAnswer: 'Yes', nested: nested.value });
    const row = field('row', 'Complex', rowValue);
    nested.parent = row;
    row.parent = field('rows', 'Collection', []);

    const result = new CoreReadFieldsFilterPipe().transform(
      nested, true, undefined, true, {} as never, 'parent_value', ''
    );

    expect(result.map(item => [item.id, item.hidden])).toEqual([['nestedAnswer', false]]);
    expect(row.value).toBe(rowValue);
    expect(row.value).toEqual({ parentAnswer: 'Yes', nested: { nestedAnswer: 'Show' } });
  });

  it('removes a collection parent prefix before evaluating a read-only row condition', () => {
    const field = (id: string, type: string, value: unknown) => Object.assign(new CaseField(), {
      id, value,
      field_type: Object.assign(new FieldType(), { id: type, type })
    });
    const status = Object.assign(field('status', 'Text', 'visible'), {
      show_condition: 'Complex1.status="Open"'
    });
    const values = { status: 'Open', nested: { code: 'Ready' }, OtherComplex1: { code: 'Yes' } };
    const complex = field('Complex1', 'Complex', values);
    complex.field_type.complex_fields = [status];
    const row = field('row', 'Complex', { Complex1: complex.value });
    const collection = field('rows', 'Collection', []);
    complex.parent = row;
    row.parent = collection;

    const pipe = new CoreReadFieldsFilterPipe();
    const readRow = () => pipe.transform(
      complex, false, undefined, true, {} as never, 'parent_value', ''
    );

    const result = readRow();
    expect(result).toHaveLength(1);
    expect(result[0].hidden).toBe(false);

    status.show_condition = 'status="Complex1.Open"';
    expect(readRow()[0].hidden).toBe(true);
    values.status = 'Complex1.Open';
    expect(readRow()[0].hidden).toBe(false);

    status.show_condition = 'Complex1.status="Complex1.Open" AND (OtherComplex1.code="Yes" OR Complex1.nested.code="Closed")';
    expect(readRow()[0].hidden).toBe(false);
    status.show_condition = 'Complex1.status!="Complex1.Open"ORComplex1.nested.code="Ready"';
    expect(readRow()[0].hidden).toBe(false);
  });

  it('keeps embedded false and zero while discarding empty field values', () => {
    const field = (id: string, value: unknown) => ({
      id, value, field_type: { id: 'Text', type: 'Text' }
    }) as CaseField;
    const children = [field('populated', 'Ada'), field('boolean', false), field('number', 0),
      field('empty', ''), field('null', null), field('missing', undefined)];
    const parent = Object.assign(new CaseField(), {
      id: 'parent', value: {}, field_type: Object.assign(new FieldType(), {
        id: 'Complex', type: 'Complex', complex_fields: children
      })
    });

    const pipe = new FieldsFilterPipe();
    expect(pipe.transform(parent).map(({ id, value }) => [id, value])).toEqual([
      ['populated', 'Ada'], ['boolean', false], ['number', 0]
    ]);
    expect(pipe.transform(parent, true).map(({ id, value }) => [id, value])).toEqual(
      children.map(({ id, value }) => [id, value])
    );

    const embeddedField = {
      id: 'PersonFirstName', label: 'First name', value: 'John', display_context: 'OPTIONAL',
      field_type: { id: 'Text', type: 'Text' }
    } as CaseField;
    const sourceParent = {
      id: 'Applicant', label: 'Applicant', display_context: 'OPTIONAL',
      field_type: { id: 'ApplicantType', type: 'Complex', complex_fields: [embeddedField] }
    } as CaseField;
    expect(pipe.transform(sourceParent)).toEqual([embeddedField]);
  });

  it('hydrates external false and zero without overwriting embedded values', () => {
    const field = (id: string, value?: unknown) => Object.assign(new CaseField(), {
      id, value, field_type: Object.assign(new FieldType(), { id: 'Text', type: 'Text' })
    });
    const children = [field('populated', 'embedded'), field('boolean'), field('number'),
      field('name'), field('empty'), field('null'), field('missing')];
    const parent = Object.assign(new CaseField(), {
      id: 'parent',
      value: { populated: 'external', boolean: false, number: 0, name: 'Ada', empty: '', null: null },
      field_type: Object.assign(new FieldType(), { id: 'Complex', type: 'Complex', complex_fields: children })
    });

    expect(new FieldsFilterPipe().transform(parent).map(({ id, value }) => [id, value])).toEqual([
      ['populated', 'embedded'], ['boolean', false], ['number', 0], ['name', 'Ada']
    ]);
    expect(children.slice(1).every(({ value }) => value === undefined)).toBe(true);

    const sourceChildren = [
      { id: 'PersonFirstName', label: 'First name', display_context: 'OPTIONAL', field_type: { id: 'Text', type: 'Text' } },
      { id: 'PersonLastName', label: 'Last name', display_context: 'OPTIONAL', field_type: { id: 'Text', type: 'Text' } }
    ] as CaseField[];
    const sourceParent = {
      id: 'Applicant', label: 'Applicant', display_context: 'OPTIONAL',
      field_type: { id: 'ApplicantType', type: 'Complex', complex_fields: sourceChildren },
      value: { PersonFirstName: 'John', PersonLastName: 'Doe' }
    } as CaseField;
    expect(new FieldsFilterPipe().transform(sourceParent)).toEqual([
      { id: 'PersonFirstName', label: 'First name', display_context: 'OPTIONAL', field_type: { id: 'Text', type: 'Text' }, value: 'John' },
      { id: 'PersonLastName', label: 'Last name', display_context: 'OPTIONAL', field_type: { id: 'Text', type: 'Text' }, value: 'Doe' }
    ]);
    expect(sourceChildren.every(child => child.value === undefined)).toBe(true);
  });

  it('keeps nested populated data in the general field filter', () => {
    const field = (id: string, type: string, value: unknown, label = '') => Object.assign(new CaseField(), { id, label, field_type: { id: type, type }, value });
    const parent = field('parent', 'Complex', { nested: { child: 'value' }, empty: '' });
    const nested = field('nested', 'Complex', null);
    nested.field_type.complex_fields = [field('child', 'Text', null)];
    parent.field_type.complex_fields = [nested, field('empty', 'Text', null)];
    expect(new FieldsFilterPipe().transform(parent).map(item => item.id)).toEqual(['nested']);

    const embeddedChild = {
      id: 'PersonFirstName', label: 'First name', display_context: 'OPTIONAL', value: 'John',
      field_type: { id: 'Text', type: 'Text' }
    } as CaseField;
    const embeddedComplex = {
      id: 'Person', label: 'Person', display_context: 'OPTIONAL',
      field_type: { id: 'Person', type: 'Complex', complex_fields: [embeddedChild] }
    } as CaseField;
    const sourceParent = {
      id: 'Applicant', label: 'Applicant', display_context: 'OPTIONAL',
      field_type: { id: 'ApplicantType', type: 'Complex', complex_fields: [embeddedComplex] }
    } as CaseField;
    expect(new FieldsFilterPipe().transform(sourceParent)).toEqual([embeddedComplex]);
  });

});
