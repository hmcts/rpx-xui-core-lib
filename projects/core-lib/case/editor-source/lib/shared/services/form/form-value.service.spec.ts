import { beforeEach, describe, expect, it } from 'vitest';
import { FlagDetail, FlagsWithFormGroupPath } from '../../components/palette/case-flag/domain/case-flag.model';
import { CaseField, FieldType } from '../../domain/definition';
import { FieldsUtils } from '../fields';
import { FieldTypeSanitiser } from './field-type-sanitiser';
import { FormValueService } from './form-value.service';

describe('FormValueService', () => {
  let formValueService: FormValueService;
  beforeEach(() => {
    formValueService = new FormValueService(new FieldTypeSanitiser());
  });

  it('should return null when given null', () => {
    const value = formValueService.sanitise(null);
    expect(value).toEqual(null);
  });

  it('should trim spaces from strings', () => {
    const value = formValueService.sanitise({
      string1: '     x     ',
      string2: '     y      '
    });
    expect(value).toEqual({
      string1: 'x',
      string2: 'y'
    } as object);
  });

  it('should trim spaces from strings recursively', () => {
    const value = formValueService.sanitise({
      object: {
        string1: '    x     '
      },
      string2: '     y      '
    });

    expect(value).toEqual({
      object: {
        string1: 'x'
      },
      string2: 'y'
    } as object);
  });

  it('should trim spaces from strings in collection', () => {
    const value = formValueService.sanitise({
      collection: [
        {
          value: '      x        '
        }
      ]
    });

    expect(value).toEqual({
      collection: [
        {
          value: 'x'
        }
      ]
    } as object);
  });

  it('should convert numbers to strings', () => {
    const value = formValueService.sanitise({
      number: 42
    });

    expect(value).toEqual({
      number: '42'
    } as object);
  });

  it('should remove empty sanitised array field when not in case flag journey', () => {
    const value = formValueService.sanitise({
      collection: [
        {
          id: '1',
          value: {}
        }
      ]
    }) as { collection?: unknown[] };

    expect(value.hasOwnProperty('collection')).toBe(false);
  });

  it('should keep empty sanitised array field in case flag journey', () => {
    const value = formValueService.sanitise({
      collection: [
        {
          id: '1',
          value: {}
        }
      ]
    }, true) as { collection?: unknown[] };

    expect(value.hasOwnProperty('collection')).toBe(true);
    expect(value.collection).toEqual([]);
  });

  it('should filter current page fields and process DynamicList values back to JSON', () => {
    const formFields = { data: { dynamicList: 'L2', thatTimeOfTheDay: {} } };
    const caseField = new CaseField();
    const fieldType = new FieldType();
    fieldType.type = 'DynamicList';
    caseField.id = 'dynamicList';
    caseField.field_type = fieldType;
    caseField.value = {
      value: { code: 'L1', label: 'List 1' },
      list_items: [{ code: 'L1', label: 'List 1' }, { code: 'L2', label: 'List 2' }]
    };
    const caseFields = [caseField];
    formValueService.sanitiseDynamicLists(caseFields, formFields);
    const actual = '{"value":{"code":"L2","label":"List 2"},"list_items":[{"code":"L1","label":"List 1"},{"code":"L2","label":"List 2"}]}';
    expect(JSON.stringify(formFields.data.dynamicList))
      .toEqual(actual);
  });

  it('should filter current page fields without mutating the original form', () => {
    const editForm = {
      data: { field1: 'value1', field2: 'value2' },
      extra: () => 'noop'
    };
    const caseField = new CaseField();
    caseField.id = 'field1';
    const result = formValueService.filterCurrentPageFields([caseField], editForm);

    expect(result.data).toEqual({ field1: 'value1' });
    expect(editForm.data).toEqual({ field1: 'value1', field2: 'value2' });
  });

  it('should sanitise case reference', () => {
    expect(formValueService.sanitiseCaseReference('1111-2222-3333-4444')).toEqual('1111222233334444');
    expect(formValueService.sanitiseCaseReference('Invalid CaseReference')).toEqual('');
  });

  it('should populate flag details from case fields', () => {
    const flagsData = [
      {
        flags: {
          partyName: 'Rose Bank',
          details: [
            {
              id: '1234',
              name: 'Flag 1',
              flagComment: 'First flag',
              dateTimeCreated: new Date(),
              path: [{ id: null, value: 'Reasonable adjustment' }],
              hearingRelevant: false,
              flagCode: 'FL1',
              status: 'Active'
            },
            {
              id: '2345',
              name: 'Flag 2',
              flagComment: 'Rose\'s second flag',
              dateTimeCreated: new Date(),
              path: [{ id: null, value: 'Reasonable adjustment' }],
              hearingRelevant: false,
              flagCode: 'FL2',
              status: 'Inactive'
            }
          ] as FlagDetail[],
          flagsCaseFieldId: 'CaseFlag1'
        },
        pathToFlagsFormGroup: '',
        caseField: {
          id: 'CaseFlag1',
          field_type: {
            id: 'Flags',
            type: 'Flags'
          }
        } as CaseField
      },
      {
        flags: {
          partyName: 'Tom Atin',
          details: [
            {
              id: '3456',
              name: 'Flag 3',
              flagComment: 'First flag',
              dateTimeCreated: new Date(),
              path: [{ id: null, value: 'Reasonable adjustment' }],
              hearingRelevant: false,
              flagCode: 'FL1',
              status: 'Active'
            }
          ] as FlagDetail[],
          flagsCaseFieldId: 'CaseFlag2'
        },
        pathToFlagsFormGroup: '',
        caseField: {
          id: 'CaseFlag2',
          field_type: {
            id: 'Flags',
            type: 'Flags'
          }
        } as CaseField
      },
      {
        flags: {
          partyName: '',
          details: [
            {
              id: '4567',
              name: 'Flag 4',
              flagComment: 'Fourth flag',
              dateTimeCreated: new Date(),
              path: [
                { id: null, value: 'Level 1' },
                { id: null, value: 'Level 2' }
              ],
              hearingRelevant: false,
              flagCode: 'FL1',
              status: 'Active'
            }
          ] as FlagDetail[],
          flagsCaseFieldId: 'CaseFlag3'
        },
        pathToFlagsFormGroup: 'caseFlags',
        caseField: {
          id: 'CaseFlag3',
          field_type: {
            id: 'Flags',
            type: 'Flags'
          }
        } as CaseField
      },
      {
        flags: {
          partyName: '',
          details: [
            {
              id: '5678',
              name: 'Flag 5',
              flagComment: 'Fifth flag',
              dateTimeCreated: new Date(),
              path: [
                { id: null, value: 'Level 1' }
              ],
              hearingRelevant: false,
              flagCode: 'FL1',
              status: 'Active',
              subTypeKey: 'Dummy subtype key',
              subTypeValue: 'Dummy subtype value'
            }
          ] as FlagDetail[],
          flagsCaseFieldId: 'CaseFlag3'
        },
        pathToFlagsFormGroup: 'caseFlags',
        caseField: {
          id: 'CaseFlag3',
          field_type: {
            id: 'Flags',
            type: 'Flags'
          }
        } as CaseField
      }
    ] as FlagsWithFormGroupPath[];
    const caseField = [
      {
        id: 'CaseFlag1',
        field_type: {
          id: 'Flags',
          type: 'Flags'
        },
        value: []
      },
      {
        id: 'CaseFlag2',
        field_type: {
          id: 'Flags',
          type: 'Flags'
        },
        value: []
      }
    ] as CaseField[];
    vi.spyOn(FieldsUtils, 'isFlagLauncherCaseField').mockReturnValue(true);
    expect(formValueService.repopulateFormDataFromCaseFieldValues(flagsData, caseField)).not.toBeDefined();
  });

  describe('component launcher linked cases', () => {
    const data = [
      {
        id: 'caseLinks'
      },
      {
        id: 'ComponentLauncher'
      }
    ];
    const caseFields = [
      {
        id: 'caseLinks',
        field_type: {
          id: 'Text',
          type: 'Text'
        },
        value: []
      },
      {
        id: 'ComponentLauncher',
        field_type: {
          id: 'ComponentLauncher',
          type: 'ComponentLauncher'
        },
        value: []
      }
    ] as CaseField[];

    it('should remove component launcher field', () => {
      vi.spyOn(FieldsUtils, 'isComponentLauncherCaseField').mockReturnValue(true);
      expect(formValueService.removeCaseFieldsOfType(data, caseFields, ['ComponentLauncher'])).not.toBeDefined();
    });

    it('should populate linked cases details from case fields', () => {
      vi.spyOn(FieldsUtils, 'isComponentLauncherCaseField').mockReturnValue(true);
      expect(formValueService.populateLinkedCasesDetailsFromCaseFields(data, caseFields)).not.toBeDefined();
    });
  });

  describe('sanitise for Document fields', () => {
    it('should return null for the Document field if the data to be sanitised has document_url = null', () => {
      const data: Record<string, unknown> = {
        document1: {
          document_url: null,
          document_binary_url: 'http://document.binary',
          document_filename: 'doc.file'
        }
      };
      const actual: Record<string, unknown> = {
        document1: null
      };
      expect(formValueService.sanitise(data)).toEqual(actual);
    });

    it('should return null for the Document field if the data to be sanitised has document_binary_url = null', () => {
      const data: Record<string, unknown> = {
        document1: {
          document_url: 'http://document.url',
          document_binary_url: null,
          document_filename: 'doc.file'
        }
      };
      const actual: Record<string, unknown> = {
        document1: null
      };
      expect(formValueService.sanitise(data)).toEqual(actual);
    });

    it('should return null for the Document field if the data to be sanitised has document_filename = null', () => {
      const data: Record<string, unknown> = {
        document1: {
          document_url: 'http://document.url',
          document_binary_url: 'http://document.binary',
          document_filename: null
        }
      };
      const actual: Record<string, unknown> = {
        document1: null
      };
      expect(formValueService.sanitise(data)).toEqual(actual);
    });
  });

  describe('removeNullLabels', () => {
    it('should remove unnecessary fields', () => {
      const data: Record<string, unknown> = { fieldId: null, type: 'Label', label: 'Text Field 0' };
      const caseField = new CaseField();
      const fieldType = new FieldType();
      fieldType.id = 'fieldId';
      fieldType.type = 'Label';
      caseField.id = 'fieldId';
      caseField.field_type = fieldType;
      caseField.value = { label: 'Text Field 0', default_value: 'test text' };
      const caseFields = [caseField];
      formValueService.removeNullLabels(data, caseFields);
      const actual = '{"type":"Label","label":"Text Field 0"}';
      expect(JSON.stringify(data)).toEqual(actual);
    });

  });

  describe('removeEmptyDocuments', () => {
    it('should remove empty document fields when not hidden', () => {
      const data: Record<string, unknown> = {
        document1: {
          document_url: null,
          document_binary_url: null,
          document_filename: null
        }
      };
      const caseField = new CaseField();
      const fieldType = new FieldType();
      fieldType.type = 'Document';
      caseField.id = 'document1';
      caseField.hidden = false;
      caseField.field_type = fieldType;

      formValueService.removeEmptyDocuments(data, [caseField]);

      expect(data.hasOwnProperty('document1')).toBe(false);
    });

    it('should keep empty document fields when hidden', () => {
      const data: Record<string, unknown> = {
        document1: {
          document_url: null,
          document_binary_url: null,
          document_filename: null
        }
      };
      const caseField = new CaseField();
      const fieldType = new FieldType();
      fieldType.type = 'Document';
      caseField.id = 'document1';
      caseField.hidden = true;
      caseField.field_type = fieldType;

      formValueService.removeEmptyDocuments(data, [caseField]);

      expect(data.document1).toBeDefined();
    });
  });

  it('cleans nested labels and document placeholders while preserving collection row identities', () => {
    const emptyDocument: Record<string, string | null> = {
      document_url: null, document_binary_url: null, document_filename: null
    };
    const uploadedDocument = {
      document_url: 'https://documents.example.test/evidence/1',
      document_binary_url: 'https://documents.example.test/evidence/1/binary',
      document_filename: 'evidence.pdf'
    };
    const data: { submission: { evidence: Array<{ id: string; value: Record<string, unknown> }> } } = {
      submission: {
        evidence: [
          { id: 'row-1', value: { caption: null, document: { ...emptyDocument }, note: 'First item' } },
          {
            id: 'row-2',
            value: {
              caption: '', instruction: 'Keep this label', document: { ...uploadedDocument },
              hiddenDocument: { ...emptyDocument }, note: 'Second item'
            }
          }
        ]
      }
    };
    const evidenceRowFields = [
      Object.assign(new CaseField(), { id: 'caption', field_type: { type: 'Label' } }),
      Object.assign(new CaseField(), { id: 'instruction', field_type: { type: 'Label' } }),
      Object.assign(new CaseField(), { id: 'document', field_type: { type: 'Document' } }),
      Object.assign(new CaseField(), { id: 'hiddenDocument', hidden: true, field_type: { type: 'Document' } }),
      Object.assign(new CaseField(), { id: 'note', field_type: { type: 'Text' } })
    ];
    const evidenceField = Object.assign(new CaseField(), {
      id: 'evidence',
      field_type: { type: 'Collection', collection_field_type: { type: 'Complex', complex_fields: evidenceRowFields } }
    });
    const submissionField = Object.assign(new CaseField(), {
      id: 'submission',
      field_type: { type: 'Complex', complex_fields: [evidenceField] }
    });

    formValueService.removeNullLabels(data, [submissionField]);
    formValueService.removeEmptyDocuments(data, [submissionField]);

    expect(data).toStrictEqual({
      submission: {
        evidence: [
          { id: 'row-1', value: { note: 'First item' } },
          {
            id: 'row-2',
            value: { instruction: 'Keep this label', document: uploadedDocument, hiddenDocument: emptyDocument, note: 'Second item' }
          }
        ]
      }
    });
  });

  describe('get field value', () => {
    describe('simple types', () => {
      it('should return value if form is a simple object', () => {
        const pageFormFields = { PersonFirstName: 'John' };
        const fieldIdToSubstitute = 'PersonFirstName';
        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toBe('John');
      });

      it('should return value if form is a simple object recursive', () => {
        const pageFormFields = { PersonFirstName: 'John' };
        const fieldIdToSubstitute = 'PersonFirstName';
        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toBe('John');
      });

      it('should return value if form is a collection with simple object referenced by exact key reference', () => {
        const pageFormFields = [{ value: { PersonFirstName: 'John' } }];
        const fieldIdToSubstitute = '0.value.PersonFirstName';
        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toBe('John');
      });

      it('should return value if form is a complex item with nonempty object', () => {
        const pageFormFields = { _1: { field: 'value' }, _2: 'two', _3: 'three' };
        const fieldIdToSubstitute = '_1.field';
        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toBe('value');
      });

      it('should return value if form is a complex item with nonempty object recursive', () => {
        const pageFormFields = { _1: { field: 'value' }, _2: 'two', _3: 'three' };
        const fieldIdToSubstitute = '_1.field';
        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toBe('value');
      });

      it('should retrieve undefined if form is a collection with one empty item', () => {
        const pageFormFields = [{}];
        const fieldIdToSubstitute = 'PersonFirstName';
        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toBeUndefined();
      });

      it('should return undefined if form is a simple item with no value ', () => {
        const pageFormFields: Record<string, unknown> = { PersonFirstName: null };
        const fieldIdToSubstitute = 'PersonFirstName';
        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toBeNull();
      });

      it('should return empty value if form is a simple item with empty value', () => {
        const pageFormFields = { PersonFirstName: '' };
        const fieldIdToSubstitute = 'PersonFirstName';
        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toBe('');
      });

      it('should return empty object if form is a simple item with empty object value', () => {
        const pageFormFields = { PersonFirstName: {} };
        const fieldIdToSubstitute = 'PersonFirstName';
        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toEqual({});
      });

      it('should return undefined referenced key is not in the form', () => {
        const pageFormFields = { _1: 'one' };
        const fieldIdToSubstitute = '_2';
        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toBeUndefined();
      });

      it('should return label value if form is an object with a collection that is multivalue list', () => {
        const pageFormFields = { _1_one: ['code1', 'code2'], '_1_one---LABEL': ['label1', 'label2'] };
        const fieldIdToSubstitute = '_1_one';
        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toEqual('label1, label2');
      });
    });

    describe('complex types', () => {

      it('should return leaf value', () => {
        const pageFormFields = {
          complex: {
            nested: 'nested value', nested2: 'nested value2', nested3: { doubleNested: 'double nested' }
          }
        };
        const fieldIdToSubstitute = 'complex.nested3.doubleNested';
        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toBe('double nested');
      });

      it('should return undefined if complex leaf value', () => {
        const pageFormFields = {
          complex: {
            nested: 'nested value', nested2: 'nested value2', nested3: { doubleNested: 'double nested' }
          }
        };
        const fieldIdToSubstitute = 'complex.nested3';
        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toBeUndefined();
      });

      it('should return undefined if reference key has trailing delimiter', () => {
        const pageFormFields = {
          complex: {
            nested: 'nested value', nested2: 'nested value2'
            , nested3: { doubleNested: 'double nested' }
          }
        };
        const fieldIdToSubstitute = 'complex.nested3.';
        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toBeUndefined();
      });

      it('should return undefined if reference key not matched', () => {
        const pageFormFields = {
          complex: {
            nested: 'nested value', nested2: 'nested value2'
            , nested3: { doubleNested: 'double nested' }
          }
        };
        let fieldIdToSubstitute = 'complex.nested21';
        let actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toBeUndefined();
        fieldIdToSubstitute = 'complex.neste';
        actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);
        expect(actual).toBeUndefined();
      });

    });

    describe('complex of collection of complex types', () => {
      it('should return collection item by index', () => {
        const pageFormFields = {
          topComplex: {
            field: 'value',
            collection: [
              { value: {
                complex: { nested: 'nested value1', nested2: { doubleNested: { trippleNested: 'tripple nested7' } } } }
              },
              { value: {
                complex: { nested: 'nested value2', nested2: { doubleNested: { trippleNested: 'tripple nested8' } } } }
              },
              { value: {
                complex: { nested: 'nested value3', nested2: { doubleNested: { trippleNested: 'tripple nested9' } } } }
              }
            ]
          }
        };
        const fieldIdToSubstitute = 'topComplex.collection.complex.nested2.doubleNested.trippleNested';

        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 1);

        expect(actual).toBe('tripple nested8');
      });

      it('should return undefined if collection item absent for given index', () => {
        const pageFormFields = {
          topComplex: {
            field: 'value',
            collection: [
              { value: {
                complex: { nested: 'nested value1', nested2: { doubleNested: { trippleNested: 'tripple nested7' } } } }
              },
              { value: {
                complex: { nested2: { doubleNested: { trippleNested: 'tripple nested8' } } } }
              },
              { value: {
                complex: { nested: 'nested value3', nested2: { doubleNested: { trippleNested: 'tripple nested9' } } } }
              }
            ]
          }
        };
        const fieldIdToSubstitute = 'topComplex.collection.complex.nested';

        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 1);

        expect(actual).toBeUndefined();
      });

      it('should return undefined if collection item is complex leaf value', () => {
        const pageFormFields = {
          topComplex: {
            collection: [
              { value: {
                complex: { nested: 'nested value1', nested2: { doubleNested: { trippleNested: 'tripple nested7' } } } }
              },
              { value: {
                complex: { nested: 'nested value2', nested2: { doubleNested: { trippleNested: 'tripple nested8' } } } }
              },
              { value: {
                complex: { nested: 'nested value3', nested2: { doubleNested: { trippleNested: 'tripple nested9' } } } }
              }
            ]
          }
        };
        const fieldIdToSubstitute = 'topComplex.collection.complex.nested2.doubleNested';

        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 1);

        expect(actual).toBeUndefined();
      });
    });

    describe('collection types', () => {

      it('should return simple text collection item by index', () => {
        const pageFormFields = { _1_one: [{ value: 'value1' }, { value: 'value2' }], _3_three: 'simpleValue' };
        const fieldIdToSubstitute = '_1_one';

        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);

        expect(actual).toEqual('value1, value2');
      });

      it('should return simple number collection item by index', () => {
        const pageFormFields = { _1_one: [{ value: 35 }, { value: 45 }], _3_three: 'simpleValue' };
        const fieldIdToSubstitute = '_1_one';

        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 0);

        expect(actual).toEqual('35, 45');
      });

      it('should return undefined if collection item is complex leaf value', () => {
        const pageFormFields = {
          _1_one: [{ value: { id: 'complex1' } }, { value: { id: 'complex2' } }],
          _3_three: 'simpleValue'
        };
        const fieldIdToSubstitute = '_1_one';

        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 1);

        expect(actual).toBeUndefined();
      });

      it('should return undefined if collection item is another collection', () => {
        const pageFormFields = {
          _1_one: [{ value: [{ value: { id: 'complex1' } }] }, { value: [{ value: { id: 'complex2' } }] }],
          _3_three: 'simpleValue'
        };
        const fieldIdToSubstitute = '_1_one';

        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 1);

        expect(actual).toBeUndefined();
      });
    });

    describe('collection of complex types', () => {

      it('should return simple text collection item by index', () => {
        const pageFormFields = {
          collection: [
            { value: {
              complex: { nested: 'nested value1', nested2: { doubleNested: { trippleNested: 'tripple nested7' } } } }
            },
            { value: {
              complex: { nested: 'nested value2', nested2: { doubleNested: { trippleNested: 'tripple nested8' } } } }
            },
            { value: {
              complex: { nested: 'nested value3', nested2: { doubleNested: { trippleNested: 'tripple nested9' } } } }
            }
          ]
        };
        const fieldIdToSubstitute = 'collection.complex.nested2.doubleNested.trippleNested';

        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 2);

        expect(actual).toBe('tripple nested9');
      });

      it('should return undefined if collection item absent for given index', () => {
        const pageFormFields = {
          collection: [
            { value: {
              complex: { nested: 'nested value1', nested2: { doubleNested: { trippleNested: 'tripple nested7' } } } }
            },
            { value: {
              complex: { nested: 'nested value1' } }
            },
            { value: {
              complex: { nested: 'nested value3', nested2: { doubleNested: { trippleNested: 'tripple nested9' } } } }
            }
          ]
        };
        const fieldIdToSubstitute = 'collection.complex.nested2.doubleNested.trippleNested';

        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 1);

        expect(actual).toBeUndefined();
      });

      it('should return undefined if collection item is a complex leaf value', () => {
        const pageFormFields = {
          collection: [
            { value: {
              complex: { nested: 'nested value1', nested2: { doubleNested: { trippleNested: 'tripple nested7' } } } }
            },
            { value: {
              complex: { nested: 'nested value2', nested2: { doubleNested: { trippleNested: 'tripple nested8' } } } }
            },
            { value: {
              complex: { nested: 'nested value3', nested2: { doubleNested: { trippleNested: 'tripple nested9' } } } }
            }
          ]
        };
        const fieldIdToSubstitute = 'collection.complex.nested2.doubleNested';

        const actual = FormValueService.getFieldValue(pageFormFields, fieldIdToSubstitute, 2);

        expect(actual).toBeUndefined();
      });
    });
  });

  describe('removeEmptyCollectionsWithMinValidation', () => {
    it('should remove the collection field if empty, the FieldType is \"Collection\", with min attribute greater than zero', () => {
      const data: Record<string, unknown> = {collection1: []};
      const caseField = new CaseField();
      const fieldType = new FieldType();
      fieldType.id = 'collection1_1';
      fieldType.min = 1;
      fieldType.type = 'Collection';
      caseField.field_type = fieldType;
      caseField.id = 'collection1';
      formValueService.removeEmptyCollectionsWithMinValidation(data, [caseField]);
      const actual = '{}';
      expect(JSON.stringify(data)).toEqual(actual);
    });

    it('should not remove the collection field if not empty, the FieldType is \"Collection\", min attribute greater than zero', () => {
      const data = {collection1: ['Test']};
      const caseField = new CaseField();
      const fieldType = new FieldType();
      fieldType.id = 'collection1_1';
      fieldType.min = 1;
      fieldType.type = 'Collection';
      caseField.field_type = fieldType;
      caseField.id = 'collection1';
      formValueService.removeEmptyCollectionsWithMinValidation(data, [caseField]);
      const actual = '{"collection1":[\"Test\"]}';
      expect(JSON.stringify(data)).toEqual(actual);
    });

    it('should not remove the collection field if empty, the FieldType is \"Collection\", with no min attribute value', () => {
      const data: Record<string, unknown> = {collection1: []};
      const caseField = new CaseField();
      const fieldType = new FieldType();
      fieldType.id = 'collection1_1';
      fieldType.type = 'Collection';
      caseField.field_type = fieldType;
      caseField.id = 'collection1';
      formValueService.removeEmptyCollectionsWithMinValidation(data, [caseField]);
      const actual = '{"collection1":[]}';
      expect(JSON.stringify(data)).toEqual(actual);
    });

    it('should not remove the collection field if empty, the FieldType is not \"Collection\", min attribute greater than zero', () => {
      const data: Record<string, unknown> = {collection1: []};
      const caseField = new CaseField();
      const fieldType = new FieldType();
      fieldType.id = 'collection1_1';
      fieldType.min = 1;
      fieldType.type = 'FixedList';
      caseField.field_type = fieldType;
      caseField.id = 'collection1';
      formValueService.removeEmptyCollectionsWithMinValidation(data, [caseField]);
      const actual = '{"collection1":[]}';
      expect(JSON.stringify(data)).toEqual(actual);
    });

    it('should not remove the collection field if not an array, the FieldType is \"Collection\", min attribute greater than zero', () => {
      const data = {collection1: {}};
      const caseField = new CaseField();
      const fieldType = new FieldType();
      fieldType.id = 'collection1_1';
      fieldType.min = 1;
      fieldType.type = 'Collection';
      caseField.field_type = fieldType;
      caseField.id = 'collection1';
      formValueService.removeEmptyCollectionsWithMinValidation(data, [caseField]);
      const actual = '{"collection1":{}}';
      expect(JSON.stringify(data)).toEqual(actual);
    });
  });

  describe('removeUnnecessaryFields', () => {
    it('should remove optional complex field when empty and clearEmpty is true', () => {
      const data: Record<string, unknown> = { complexField: { child: null } };
      const childField = new CaseField();
      childField.id = 'child';
      childField.field_type = { id: 'Text', type: 'Text' } as FieldType;
      const fieldType = new FieldType();
      fieldType.type = 'Complex';
      fieldType.complex_fields = [childField];
      const caseField = new CaseField();
      caseField.id = 'complexField';
      caseField.display_context = 'OPTIONAL';
      caseField.field_type = fieldType;

      formValueService.removeUnnecessaryFields(data, [caseField], true);

      expect(data.hasOwnProperty('complexField')).toBe(false);
    });

    it('should remove empty complex field from previous page when not on current page', () => {
      const data: Record<string, unknown> = { complexField: { child: null } };
      const childField = new CaseField();
      childField.id = 'child';
      childField.field_type = { id: 'Text', type: 'Text' } as FieldType;
      const fieldType = new FieldType();
      fieldType.type = 'Complex';
      fieldType.complex_fields = [childField];
      const caseField = new CaseField();
      caseField.id = 'complexField';
      caseField.field_type = fieldType;
      caseField.display_context = 'MANDATORY';

      formValueService.removeUnnecessaryFields(data, [caseField], false, false, true, []);

      expect(data.hasOwnProperty('complexField')).toBe(false);
    });

    it('keeps an empty mandatory complex field when the current page also owns it', () => {
      const child = Object.assign(new CaseField(), { id: 'child', field_type: { type: 'Text' } });
      const complexType = { type: 'Complex', complex_fields: [child] };
      const repeated = Object.assign(new CaseField(), {
        id: 'repeated', display_context: 'MANDATORY', field_type: complexType
      });
      const previousOnly = Object.assign(new CaseField(), repeated, { id: 'previousOnly' });
      const currentField = Object.assign(new CaseField(), repeated);
      const data: Record<string, { child: unknown }> = {
        repeated: { child: null }, previousOnly: { child: null }
      };

      formValueService.removeUnnecessaryFields(data, [repeated, previousOnly], false, false, true, [currentField]);

      expect(data).toStrictEqual({ repeated: { child: null } });
    });

    it('removes transient hidden values and preserves retained values in distinct collection rows', () => {
      const rowFields = [
        Object.assign(new CaseField(), {
          id: 'transient', hidden: true, display_context: 'OPTIONAL', field_type: { type: 'Text' }
        }),
        Object.assign(new CaseField(), {
          id: 'retained', hidden: true, retain_hidden_value: true, display_context: 'OPTIONAL', field_type: { type: 'Text' }
        }),
        Object.assign(new CaseField(), {
          id: 'reference', hidden: true, display_context: 'READONLY', field_type: { type: 'Text' }
        }),
        Object.assign(new CaseField(), { id: 'status', field_type: { type: 'Text' } })
      ];
      const cases = Object.assign(new CaseField(), {
        id: 'cases',
        field_type: { type: 'Collection', collection_field_type: { type: 'Complex', complex_fields: rowFields } }
      });
      const data = {
        cases: [
          { id: 'row-1', value: { transient: 'Unsubmitted A', retained: 'Saved A', reference: 'Reference A', status: 'Open' } },
          { id: 'row-2', value: { transient: 'Unsubmitted B', retained: 'Saved B', reference: 'Reference B', status: 'Closed' } }
        ]
      };

      formValueService.removeUnnecessaryFields(data, [cases]);

      expect(data).toStrictEqual({
        cases: [
          { id: 'row-1', value: { retained: 'Saved A', reference: 'Reference A', status: 'Open' } },
          { id: 'row-2', value: { retained: 'Saved B', reference: 'Reference B', status: 'Closed' } }
        ]
      });
    });

    it('should empty the collection field if it contains only id', () => {
      const data = {collection1: [{id: '123'}]};
      const caseField = new CaseField();
      const fieldType = new FieldType();
      fieldType.id = 'collection1_1';
      fieldType.min = 1;
      fieldType.type = 'Complex';
      caseField.field_type = fieldType;
      caseField.id = 'collection1';

      formValueService.removeUnnecessaryFields(data, [caseField]);
      const actual = {collection1: [{id: '123'}]};
      expect(JSON.stringify(data)).toEqual(JSON.stringify(actual));
    });
    it('should keep the field if it contains only id', () => {
      const data = {
        applicationType :  'jointApplication',
        typeOfDocumentAttached : 'D10'
      };
      const caseField1 = new CaseField();
      const fieldType1 = new FieldType();
      fieldType1.id = 'FixedRadioList-ApplicationType';
      fieldType1.min = null;
      fieldType1.type = 'FixedRadioList';
      caseField1.field_type = fieldType1;
      caseField1.id = 'applicationType';
      caseField1.hidden = true;
      caseField1.display_context = 'MANDATORY';
      caseField1.retain_hidden_value = null;

      const caseField2 = new CaseField();
      const fieldType2 = new FieldType();
      fieldType2.id = 'FixedRadioList-OfflineDocumentReceived';
      fieldType2.min = null;
      fieldType2.type = 'FixedRadioList';
      caseField2.field_type = fieldType2;
      caseField2.id = 'typeOfDocumentAttached';
      caseField2.hidden = false;
      caseField2.display_context = 'MANDATORY';
      caseField2.retain_hidden_value = false;

      formValueService.removeUnnecessaryFields(data, [caseField1, caseField2]);
      const actual = {
        typeOfDocumentAttached : 'D10'
      };
      expect(JSON.stringify(data)).toEqual(JSON.stringify(actual));
    });
  });
  describe('removeInvalidCollectionData', () => {
    it('should empty the collection field if it contains only id', () => {
      const data = {collection1: [{id: '123'}]};
      const caseField = new CaseField();
      const fieldType = new FieldType();
      fieldType.id = 'collection1_1';
      fieldType.min = 1;
      fieldType.type = 'Collection';
      caseField.field_type = fieldType;
      caseField.id = 'collection1';
      formValueService.removeInvalidCollectionData(data, caseField);
      const actual = '{"collection1":[]}';
      expect(JSON.stringify(data)).toEqual(actual);
    });

    it('should not alter the collection field if it contains valid data', () => {
      const data = {collection1: [{id: '123', value: 'test'}]};
      const caseField = new CaseField();
      const fieldType = new FieldType();
      fieldType.id = 'collection1_1';
      fieldType.min = 1;
      fieldType.type = 'Collection';
      caseField.field_type = fieldType;
      caseField.id = 'collection1';
      formValueService.removeInvalidCollectionData(data, caseField);
      const actual = '{"collection1":[{"id":"123","value":"test"}]}';
      expect(JSON.stringify(data)).toEqual(actual);
    });

    it('should empty the collection field if it contains id as null', () => {
      const data: Record<string, unknown> = {collection1: [{id: null}], collection2: [{id: '123'}]};
      const caseField = new CaseField();
      const fieldType = new FieldType();
      fieldType.id = 'collection1_1';
      fieldType.min = 1;
      fieldType.type = 'Collection';
      caseField.field_type = fieldType;
      caseField.id = 'collection1';
      formValueService.removeInvalidCollectionData(data, caseField);
      const actual = '{"collection1":[],"collection2":[{"id":"123"}]}';
      expect(JSON.stringify(data)).toEqual(actual);
    });
  });

  describe('removeMultiSelectLabels', () => {
    it('should handle null data', () => {
      FormValueService.removeMultiSelectLabels(null);
      // Complete the test to confirm the line above didn't fall over.
      expect(true).toBeTruthy();
    });
    it('should handle undefined data', () => {
      FormValueService.removeMultiSelectLabels(undefined);
      // Complete the test to confirm the line above didn't fall over.
      expect(false).toBeFalsy();
    });
    it('should handle an empty object', () => {
      const DATA = {};
      FormValueService.removeMultiSelectLabels(DATA);
      expect(Object.keys(DATA).length).toEqual(0); // Nothing got added.
    });
    it('should handle when there are no labels to remove', () => {
      const DATA: Record<string, unknown> = {
        bob: []
      };
      FormValueService.removeMultiSelectLabels(DATA);
      expect(Object.keys(DATA).length).toEqual(1); // Nothing got added or removed.
    });
    it('should handle when there are labels to remove at the top level', () => {
      const LABEL_FIELD = `bob${FieldsUtils.LABEL_SUFFIX}`;
      const DATA: Record<string, unknown> = {
        bob: [],
        [LABEL_FIELD]: []
      };
      FormValueService.removeMultiSelectLabels(DATA);
      // Should have removed 'bob---LABEL' and left 'bob' alone.
      expect(Object.keys(DATA).length).toEqual(1);
      expect(DATA.bob).toBeDefined();
      expect(DATA[LABEL_FIELD]).toBeUndefined();
    });
    it('should handle when a label to remove has no corresponding MultiSelect', () => {
      const LABEL_FIELD = `bob${FieldsUtils.LABEL_SUFFIX}`;
      const DATA: Record<string, unknown> = {
        [LABEL_FIELD]: []
      };
      FormValueService.removeMultiSelectLabels(DATA);
      expect(Object.keys(DATA).length).toEqual(0); // Should have removed 'bob---LABEL'
    });
    it('should handle removal within a nested object', () => {
      const DATA = {
        a: {
          aUnrelated: 'A Unrelated',
          aa: [] as string[],
          [`aa${FieldsUtils.LABEL_SUFFIX}`]: [] as string[]
        },
        b: {
          [`bb${FieldsUtils.LABEL_SUFFIX}`]: [] as string[],
          c: {
            cUnrelated: 'C Unrelated',
            [`cc${FieldsUtils.LABEL_SUFFIX}`]: [] as string[]
          }
        }
      };
      FormValueService.removeMultiSelectLabels(DATA);
      expect(DATA.a).toBeDefined();
      expect(DATA.a.aUnrelated).toEqual('A Unrelated');
      expect(DATA.a.aa).toBeDefined();
      expect(DATA.a[`aa${FieldsUtils.LABEL_SUFFIX}`]).toBeUndefined();
      expect(DATA.b).toBeDefined();
      expect(DATA.b[`bb${FieldsUtils.LABEL_SUFFIX}`]).toBeUndefined();
      expect(DATA.b.c).toBeDefined();
      expect(DATA.b.c.cUnrelated).toEqual('C Unrelated');
      expect(DATA.b.c[`cc${FieldsUtils.LABEL_SUFFIX}`]).toBeUndefined();
    });
    it('should handle removal within a collection', () => {
      const DATA = {
        array: [
          {
            id: '1',
            data: {
              aUnrelated: 'A Unrelated',
              aa: [] as string[],
              [`aa${FieldsUtils.LABEL_SUFFIX}`]: [] as string[]
            }
          },
          {
            id: '2',
            data: {
              b: {
                [`bb${FieldsUtils.LABEL_SUFFIX}`]: [] as string[],
                c: [
                  {
                    id: '3',
                    data: {
                      cUnrelated: 'C Unrelated',
                      [`cc${FieldsUtils.LABEL_SUFFIX}`]: [] as string[]
                    }
                  }
                ]
              }
            }
          }
        ],
      };
      FormValueService.removeMultiSelectLabels(DATA);
      expect(DATA.array).toBeDefined();
      expect(DATA.array.length).toEqual(2);
      expect(DATA.array[0].id).toEqual('1');
      expect(DATA.array[0].data).toBeDefined();
      expect(DATA.array[0].data.aUnrelated).toEqual('A Unrelated');
      expect(DATA.array[0].data.aa).toBeDefined();
      expect((DATA.array[0].data as Record<string, unknown>)[`aa${FieldsUtils.LABEL_SUFFIX}`]).toBeUndefined();

      expect(DATA.array[1].id).toEqual('2');
      expect(DATA.array[1].data).toBeDefined();
      expect(DATA.array[1].data.b).toBeDefined();
      expect(DATA.array[1].data.b[`bb${FieldsUtils.LABEL_SUFFIX}`]).toBeUndefined();
      expect(DATA.array[1].data.b.c).toBeDefined();
      expect(DATA.array[1].data.b.c.length).toEqual(1);
      expect(DATA.array[1].data.b.c[0].id).toEqual('3');
      expect(DATA.array[1].data.b.c[0].data.cUnrelated).toEqual('C Unrelated');
      expect(DATA.array[1].data.b.c[0].data[`cc${FieldsUtils.LABEL_SUFFIX}`]).toBeUndefined();
    });
  });

  describe('removeCaseFieldsOfType', () => {
    it('should remove case fields from the data', () => {
      const data = {
        flagLauncher1: {},
        flagLauncher2: {},
        componentLauncher1: {},
        componentLauncher2: {},
        textField1: {}
      };
      const caseFields = [
        {
          id: 'flagLauncher1',
          field_type: {
            id: 'FlagLauncher',
            type: 'FlagLauncher'
          } as FieldType
        },
        {
          id: 'flagLauncher2',
          field_type: {
            id: 'FlagLauncher',
            type: 'FlagLauncher'
          } as FieldType
        },
        {
          id: 'componentLauncher1',
          field_type: {
            id: 'ComponentLauncher',
            type: 'ComponentLauncher'
          } as FieldType
        },
        {
          id: 'componentLauncher2',
          field_type: {
            id: 'ComponentLauncher',
            type: 'ComponentLauncher'
          } as FieldType
        },
        {
          id: 'textField1',
          field_type: {
            id: 'Text',
            type: 'Text'
          } as FieldType
        },
      ] as CaseField[];
      formValueService.removeCaseFieldsOfType(data, caseFields, ['ComponentLauncher', 'FlagLauncher']);
      expect(Object.keys(data)).toEqual(['textField1']);
    });
  });

  describe('repopulateFormDataFromCaseFieldValues', () => {
    it('should re-populate the data object containing the form data correctly', () => {
      const data: Record<string, unknown> = {
        letters: {
          a: 'A',
          b: 'B',
          c: 'C'
        },
        numbers: {
          one: '1',
          two: '2',
          three: '3'
        },
        currency: null
      };
      const caseFields = [
        {
          id: 'letters',
          field_type: {
            id: 'Flags',
            type: 'Flags'
          } as FieldType,
          value: {
            a: 'Aa',
            b: 'Bb',
            d: 'Dd'
          }
        } as CaseField,
        {
          id: 'numbers',
          field_type: {
            id: 'Flags',
            type: 'Flags'
          } as FieldType,
          value: null
        } as CaseField,
        {
          id: 'punctuation',
          field_type: {
            id: 'Flags',
            type: 'Flags'
          } as FieldType,
          value: {
            comma: ',',
            hyphen: '-'
          }
        } as CaseField,
        {
          id: 'currency',
          field_type: {
            id: 'Flags',
            type: 'Flags'
          } as FieldType,
          value: {
            dollar: '$'
          }
        } as CaseField,
        {
          id: 'flagLauncher1',
          field_type: {
            id: 'FlagLauncher',
            type: 'FlagLauncher'
          } as FieldType,
          value: null
        } as CaseField
      ];
      formValueService.repopulateFormDataFromCaseFieldValues(data, caseFields);
      expect(data.letters).toEqual({
        a: 'Aa',
        b: 'Bb',
        c: 'C'
      });
      expect(data.numbers).toEqual({
        one: '1',
        two: '2',
        three: '3'
      });
      expect(data.hasOwnProperty('punctuation')).toBe(false);
      expect(data.currency).toEqual({
        dollar: '$'
      });
    });
  });
});

export const registered = true;
