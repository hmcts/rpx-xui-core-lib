import { CommonModule } from '@angular/common';
import { Component, Pipe, PipeTransform } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, RouterModule } from '@angular/router';
import { AbstractAppConfig } from '../../projects/core-lib/case/editor-source/lib/app.config';
import { NoTasksAvailableComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/components/no-tasks-available/no-tasks-available.component';
import { EventStartComponent } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/event-start.component';
import { EventStartStateMachineService } from '../../projects/core-lib/case/editor-source/lib/shared/components/event-start/services/event-start-state-machine.service';
import { ReadCookieService } from '../../projects/core-lib/case/editor-source/lib/shared/services/cookie/read-cookie-service';
import { SessionStorageService } from '../../projects/core-lib/case/editor-source/lib/shared/services/session/session-storage.service';

const caseDetails = { case_id: '101', case_type: { id: 'T', jurisdiction: { id: 'J' } } };

@Pipe({ name: 'rpxTranslate', standalone: false })
class TranslatePipe implements PipeTransform {
  transform(value: string): string { return value; }
}

@Component({ selector: 'test-event-start-app', template: '<router-outlet></router-outlet>', standalone: false })
class EventStartAppComponent {}

export async function createNoTasksEventStartHost(): Promise<void> {
  TestBed.resetTestingModule();
  if (!document.querySelector('base')) {
    const base = document.createElement('base');
    base.href = '/';
    document.head.prepend(base);
  }
  await TestBed.configureTestingModule({
    imports: [CommonModule, RouterModule.forRoot([
      { path: 'cases/case-details/J/T/101/event-start', component: EventStartComponent, data: { case: caseDetails, tasks: [] } },
      { path: 'cases/case-details/J/T/101/no-tasks-available', component: NoTasksAvailableComponent, data: { case: caseDetails } },
    ])],
    declarations: [EventStartAppComponent, EventStartComponent, NoTasksAvailableComponent, TranslatePipe],
    providers: [
      { provide: AbstractAppConfig, useValue: { logMessage: (message: string): void => { void message; } } },
      { provide: EventStartStateMachineService, useValue: {} },
      { provide: ReadCookieService, useValue: { getCookie: () => '' } },
      { provide: SessionStorageService, useValue: {
        getItem: (key: string): string | null => { void key; return null; },
        setItem: (key: string, value: string): void => { void key; void value; },
      } },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(EventStartAppComponent);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  await TestBed.inject(Router).navigateByUrl('/cases/case-details/J/T/101/event-start');
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}
