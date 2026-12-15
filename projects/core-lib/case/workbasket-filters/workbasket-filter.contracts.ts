import { InjectionToken } from '@angular/core';
import { Observable } from 'rxjs';

export interface WorkbasketCaseState {
  id: string;
  name: string;
  order?: number;
}

export interface WorkbasketCaseType {
  id: string;
  name: string;
  states?: WorkbasketCaseState[];
}

export interface WorkbasketJurisdiction {
  id: string;
  name: string;
  caseTypes: WorkbasketCaseType[];
  currentCaseType?: WorkbasketCaseType;
}

export interface WorkbasketDefaults {
  jurisdiction_id?: string;
  case_type_id?: string;
  state_id?: string | null;
}

export interface WorkbasketField {
  id: string;
  label?: string;
  elementPath?: string;
  metadata?: boolean;
  value?: unknown;
  display_context_parameter?: string;
  [property: string]: unknown;
}

export interface WorkbasketInput {
  label: string;
  order: number;
  field: WorkbasketField;
  metadata?: boolean;
  display_context_parameter?: string;
}

export interface WorkbasketInputSource {
  getWorkbasketInputs(jurisdictionId: string, caseTypeId: string): Observable<WorkbasketInput[]>;
}

export interface WorkbasketFilterStorage {
  getLocalStorage(key: string): string | null;
  setLocalStorage(key: string, value: string): void;
  removeLocalStorage(key: string): void;
}

export interface WorkbasketFilterAlerts {
  isPreserveAlerts(): boolean;
  setPreserveAlerts(value: boolean): void;
}

export interface WorkbasketJurisdictionAnnouncer {
  announceSelectedJurisdiction(jurisdiction: WorkbasketJurisdiction | null): void;
}

export interface WorkbasketSelectedFilters {
  init?: boolean | null;
  jurisdiction?: WorkbasketJurisdiction | null;
  caseType?: WorkbasketCaseType | null;
  caseState?: WorkbasketCaseState[];
  formGroup?: import('@angular/forms').FormGroup | null;
  page?: number;
  metadataFields?: string[];
}

export interface WorkbasketApplyEvent {
  selected: WorkbasketSelectedFilters;
  queryParams: Record<string, string>;
}

export interface WorkbasketFilterValidationError {
  id: string;
  message: string;
}

export interface WorkbasketFilterRendererContext {
  $implicit: WorkbasketInput[];
  workbasketInputs: WorkbasketInput[];
  formGroup: import('@angular/forms').FormGroup;
  selected: WorkbasketSelectedFilters;
  apply(init: boolean | null): void;
}

export const WORKBASKET_INPUT_SOURCE = new InjectionToken<WorkbasketInputSource>('WORKBASKET_INPUT_SOURCE');
export const WORKBASKET_FILTER_STORAGE = new InjectionToken<WorkbasketFilterStorage>('WORKBASKET_FILTER_STORAGE');
export const WORKBASKET_ALERTS = new InjectionToken<WorkbasketFilterAlerts>('WORKBASKET_ALERTS');
export const WORKBASKET_JURISDICTION = new InjectionToken<WorkbasketJurisdictionAnnouncer>('WORKBASKET_JURISDICTION');
