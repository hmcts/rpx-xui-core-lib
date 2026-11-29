import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { hostProviders } from './host-providers';
import { CaseListPage } from './results-page';

// This input has no direct vendor import. Any unresolved payment peer comes from the
// installed result entry's deferred dependency graph.
void bootstrapApplication(CaseListPage, { providers: [...hostProviders, provideRouter([])] });
