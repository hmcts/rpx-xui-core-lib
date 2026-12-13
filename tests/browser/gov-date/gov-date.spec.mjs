import {test,expect} from '@playwright/test';
test('date updates validation as month and year change', async ({page})=>{
 await page.goto('/gov-date');
 await page.getByRole('textbox',{name:'Day'}).fill('29');
 await page.getByRole('textbox',{name:'Month'}).fill('2');
 await page.getByRole('textbox',{name:'Year'}).fill('2024');
 await expect(page.getByTestId('date-errors')).toHaveText('null');
 await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())).toEqual({date_day:'29',date_month:'2',date_year:'2024'});
 await page.getByRole('textbox',{name:'Year'}).fill('2023');
 await expect(page.getByTestId('date-errors')).toContainText('dateComponent');
 await expect(page.getByTestId('date-status')).toHaveText('INVALID');
 await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())).toEqual({date_day:'29',date_month:'2',date_year:'2023'});
 await page.getByRole('textbox',{name:'Month'}).fill('3');
 await expect(page.getByTestId('date-errors')).toHaveText('null');
 await expect(page.getByTestId('date-status')).toHaveText('VALID');
 await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())).toEqual({date_day:'29',date_month:'3',date_year:'2023'});
 await page.getByRole('textbox',{name:'Month'}).fill('2');
 await expect(page.getByTestId('date-errors')).toContainText('dateComponent');
 await expect(page.getByTestId('date-status')).toHaveText('INVALID');
 await page.getByRole('textbox',{name:'Year'}).fill('2024');
 await expect(page.getByTestId('date-errors')).toHaveText('null');
 await expect(page.getByTestId('date-status')).toHaveText('VALID');
 await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())).toEqual({date_day:'29',date_month:'2',date_year:'2024'});
});
test('select changes the reactive form value', async ({page})=>{
 await page.goto('/gov-date'); const select=page.getByRole('combobox',{name:'Synthetic service'});
 await expect(select.getByRole('option')).toHaveText(['First','Second']);
 await select.selectOption('two'); await expect(page.getByTestId('selection')).toHaveText('two');
});

test('fieldset exposes its legend, hint and projected content', async ({page})=>{
 await page.goto('/gov-date');
 const group=page.getByRole('group',{name:'Synthetic group'});
 await expect(group).toHaveAccessibleDescription('Group hint');
 await expect(group.getByText('Projected content')).toBeVisible();
 await expect(group.getByRole('heading',{name:'Synthetic group'})).toHaveCount(0);
 await page.getByRole('button',{name:'Toggle heading'}).click();
 await expect(group.getByRole('heading',{level:1,name:'Synthetic group'})).toBeVisible();
 await page.getByRole('button',{name:'Toggle heading'}).click();
 await expect(group.getByRole('heading',{name:'Synthetic group'})).toHaveCount(0);
});

test('fieldsets render plain and page-heading legends with their own projected content', async ({page})=>{
 await page.goto('/gov-date');
 const plain = page.getByRole('group',{name:'Synthetic group'});
 const heading = page.getByRole('group',{name:'Heading group'});
 await expect(plain).toHaveAccessibleDescription('Group hint');
 await expect(plain.getByRole('heading',{name:'Synthetic group'})).toHaveCount(0);
 await expect(plain.getByText('Projected content')).toBeVisible();
 await expect(heading).toHaveAccessibleDescription('Heading hint');
 await expect(heading.getByRole('heading',{level:1,name:'Heading group'})).toBeVisible();
 await expect(heading.getByText('Second projected content')).toBeVisible();
});

test('optional date accepts all empty parts but rejects an incomplete date', async ({page})=>{
 await page.goto('/gov-date'); await page.getByRole('button',{name:'Toggle optional'}).click();
 const fields = [['Day','date_day','1'],['Month','date_month','2'],['Year','date_year','2024']];
 for (const [name,key,value] of fields) {
  const control = page.getByRole('textbox',{name});
  await control.fill(value);
  await expect(page.getByTestId('date-errors')).toContainText('dateComponent');
  await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())[key]).toBe(value);
  await control.clear();
  await expect(page.getByTestId('date-errors')).toHaveText('null');
  await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())[key]).toBe('');
 }
 for (const [name,,value] of fields) await page.getByRole('textbox',{name}).fill(value);
 await expect(page.getByTestId('date-errors')).toHaveText('null');
 for (const [name,key,value] of fields) {
  const control = page.getByRole('textbox',{name});
  await control.clear();
  await expect(page.getByTestId('date-errors')).toContainText('dateComponent');
  await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())[key]).toBe('');
  await control.fill(value);
  await expect(page.getByTestId('date-errors')).toHaveText('null');
  await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())[key]).toBe(value);
 }
});

test('rejects an impossible day and recovers when the month changes', async ({page})=>{
 await page.goto('/gov-date');
 await page.getByRole('textbox',{name:'Day'}).fill('31');
 await page.getByRole('textbox',{name:'Month'}).fill('4');
 await page.getByRole('textbox',{name:'Year'}).fill('2024');
 await expect(page.getByTestId('date-errors')).toContainText('dateComponent');
 await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())).toEqual({date_day:'31',date_month:'4',date_year:'2024'});
 await page.getByRole('textbox',{name:'Month'}).fill('5');
 await expect(page.getByTestId('date-errors')).toHaveText('null');
 await expect.poll(async () => JSON.parse(await page.getByTestId('date-value').innerText())).toEqual({date_day:'31',date_month:'5',date_year:'2024'});
});

test('date errors describe the correct fieldset without duplicate or missing targets', async ({page})=>{
 await page.goto('/gov-date');
 await page.getByRole('button',{name:'Show date errors'}).click();
 const first=page.getByRole('group',{name:'Synthetic date'});
 const second=page.getByRole('group',{name:'Other date'});
 // GOV.UK's visually hidden error prefix adds non-breaking spaces.
 await expect(first).toHaveAccessibleDescription(/^Synthetic hint\s+Error:\s*First date error$/u);
 await expect(second).toHaveAccessibleDescription(/^Other hint\s+Error:\s*Second date error$/u);
 await expect(page.locator('#date-error')).toHaveCount(1);
 await expect(page.locator('#other-error')).toHaveCount(1);
 const select=page.getByRole('combobox',{name:'Synthetic service'});
 await expect(select).toHaveAccessibleDescription(/^\s*Error:\s*Select error$/u);
});

test('empty date and select messages never reference absent error elements', async ({page})=>{
 await page.goto('/gov-date');
 await page.getByRole('button',{name:'Show date errors'}).click();
 const first=page.getByRole('group',{name:'Synthetic date'});
 const second=page.getByRole('group',{name:'Other date'});
 const select=page.getByRole('combobox',{name:'Synthetic service'});
 await page.getByRole('button',{name:'Clear date messages'}).click();
 await expect(first).toHaveAccessibleDescription('Synthetic hint');
 await expect(second).toHaveAccessibleDescription('Other hint');
 await expect(first).toHaveAttribute('aria-describedby','date-hint');
 await expect(second).toHaveAttribute('aria-describedby','other-hint');
 await expect(select).not.toHaveAttribute('aria-describedby');
});
