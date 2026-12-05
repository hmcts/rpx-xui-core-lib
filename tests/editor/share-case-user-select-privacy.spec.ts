import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { Pipe, PipeTransform } from '@angular/core';
import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import { UserSelectComponent } from '../../projects/core-lib/case/share-case/user-select.component';

const translationInputs: string[] = [];

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslationProbePipe implements PipeTransform {
  transform(value: string): string {
    translationInputs.push(value);
    return `cy:${value}`;
  }
}

describe('share-case user select privacy', () => {
  let fixture: ComponentFixture<UserSelectComponent>;

  afterEach(() => {
    fixture?.destroy();
    TestBed.resetTestingModule();
  });

  it('keeps user names visible without submitting them to the translation pipe', async () => {
    translationInputs.length = 0;
    await TestBed.configureTestingModule({
      imports: [CommonModule, ReactiveFormsModule, MatAutocompleteModule],
      declarations: [UserSelectComponent, TranslationProbePipe]
    }).compileComponents();

    fixture = TestBed.createComponent(UserSelectComponent);
    fixture.componentInstance.users = [{
      idamId: 'user-1', firstName: 'SyntheticFirstName', lastName: 'SyntheticLastName', email: 'synthetic@example.invalid'
    }];
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    await userEvent.click(input);
    await userEvent.fill(input, 'SyntheticFirstName');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(translationInputs).toContain('Find a person');
    expect(translationInputs).not.toContain('SyntheticFirstName');
    expect(translationInputs).not.toContain('SyntheticLastName');
    expect(translationInputs).not.toContain('synthetic@example.invalid');
    await expect.poll(() => document.querySelectorAll('mat-option').length).toBe(1);
    expect(document.querySelector('mat-option')?.textContent).toContain('SyntheticFirstName SyntheticLastName');
  });
});
