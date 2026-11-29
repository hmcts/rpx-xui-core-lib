import { SearchResultView, SearchResultViewColumn, SearchResultViewItem } from '@hmcts/rpx-xui-core-lib/case/search-results';

export const shareable: SearchResultViewItem = {
  case_id: '1111222233334444',
  case_fields: { party: 'Zulu party', date: '2026-01-03', summary: '<p><strong>Safe emphasis</strong></p>' },
  supplementary_data: { orgs_assigned_users: [] }
};

export const excluded: SearchResultViewItem = {
  case_id: '5555666677778888',
  case_fields: { party: 'Alpha party', date: '2026-01-04' }
};

export const draft: SearchResultViewItem = {
  case_id: 'DRAFT123',
  case_fields: { party: 'Draft party' }
};

const columns: SearchResultViewColumn[] = [
  { case_field_id: '[CASE_REFERENCE]', case_field_type: { id: 'Text', type: 'Text' }, label: 'Reference', order: 1 },
  { case_field_id: 'party', case_field_type: { id: 'Text', type: 'Text' }, label: 'Party', order: 2 },
  { case_field_id: 'date', case_field_type: { id: 'Date', type: 'Date' }, label: 'Date', order: 3 },
  { case_field_id: 'summary', case_field_type: { id: 'RichTextArea', type: 'RichTextArea' }, label: 'Summary', order: 4 }
];

export function results(rows: SearchResultViewItem[]): SearchResultView {
  return Object.assign(new SearchResultView(), {
    columns,
    results: rows.map(row => ({ ...row, case_fields: { ...row.case_fields } }))
  });
}
