import { registerLocaleData } from '@angular/common';
import enGb from '@angular/common/locales/en-GB';
import { Component, importProvidersFrom, inject } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink, RouterOutlet, provideRouter, withHashLocation } from '@angular/router';
import { EffectsModule } from '@ngrx/effects';
import { StoreModule } from '@ngrx/store';
import { hostProviders } from './host-providers';

registerLocaleData(enGb);

@Component({ template: '<h1>Opened case {{ caseId }}</h1>' })
class CaseDetailsPage {
  readonly caseId = inject(ActivatedRoute).snapshot.params['caseId'];
}

@Component({
  selector: 'loading-proof',
  imports: [RouterLink, RouterOutlet],
  template: `
    <nav aria-label="Fixture routes">
      <a routerLink="/cases">Case list</a>
      <a routerLink="/cases/case-search">Case search</a>
      <a routerLink="/requests">Search requests</a>
      <a routerLink="/history/1111222233334444">History reader</a>
      <a routerLink="/vendor/1111222233334444">Host vendor scope</a>
    </nav>
    <router-outlet />
  `
})
class SearchResultsProof {}

void bootstrapApplication(SearchResultsProof, {
  providers: [
    ...hostProviders,
    importProvidersFrom(StoreModule.forRoot({}), EffectsModule.forRoot([])),
    provideRouter([
      { path: '', pathMatch: 'full', redirectTo: 'cases' },
      { path: 'cases', children: [
        { path: '', pathMatch: 'full', loadComponent: () => import('./results-page').then(module => module.CaseListPage) },
        { path: 'case-search', loadComponent: () => import('./results-page').then(module => module.CaseSearchPage) },
        { path: 'case-details/:jurisdiction/:caseType/:caseId', component: CaseDetailsPage }
      ] },
      { path: 'requests', loadComponent: () => import('./requests-page').then(module => module.RequestsPage) },
      { path: 'history/:caseId', loadComponent: () => import('./history').then(module => module.HistoryPage) },
      { path: 'vendor/:caseId', loadChildren: () => import('./vendor-host').then(module => module.vendorRoutes) }
    ], withHashLocation())
  ]
});
