export interface Person {
  id: string;
  name: string;
  email?: string;
  domain: string;
  knownAs?: string;
  fullName?: string;
}

export interface JudicialUserModel {
  emailId: string;
  fullName: string;
  idamId: string;
  isJudge: string;
  isMagistrate: string;
  isPanelMember: string;
  knownAs: string;
  personalCode: string;
  surname: string;
  title: string;
}

export interface CaseworkersByService {
  service: string;
  caseworkers: Caseworker[];
}

export interface Caseworker {
  idamId: string;
  firstName: string;
  lastName: string;
  email: string;
  knownAs?: string;
  roleCategories: string[];
}

// used as settings for filters and components
export enum PersonRole {
  JUDICIAL = 'Judicial',
  LEGAL_OPERATIONS = 'Legal Ops',
  ADMIN = 'Admin',
  CTSC = 'CTSC',
  ENFORCEMENT = 'Enforcement',
  ALL = 'All',
}

// Role categories used in application
export enum RoleCategory {
  JUDICIAL = 'JUDICIAL',
  LEGAL_OPERATIONS = 'LEGAL_OPERATIONS',
  ADMIN = 'ADMIN',
  CTSC = 'CTSC',
  PROFESSIONAL = 'PROFESSIONAL',
  CITIZEN = 'CITIZEN',
  ENFORCEMENT = 'ENFORCEMENT',
  ALL = 'ALL'
}

export function getRoleCategoryTitle(roleCategory: RoleCategory): string {
  switch (roleCategory) {
    case RoleCategory.JUDICIAL:
      return 'judicial';
    case RoleCategory.ADMIN:
      return 'admin';
    case RoleCategory.CTSC:
      return 'CTSC';
    case RoleCategory.ENFORCEMENT:
      return 'enforcement';
    default:
      return 'legal Ops';
  }
}

export function getRoleCategory(personRole: PersonRole): RoleCategory {
  switch (personRole) {
    case PersonRole.LEGAL_OPERATIONS:
      return RoleCategory.LEGAL_OPERATIONS;
    case PersonRole.ADMIN:
      return RoleCategory.ADMIN;
    case PersonRole.CTSC:
      return RoleCategory.CTSC;
    case PersonRole.ENFORCEMENT:
      return RoleCategory.ENFORCEMENT;
    default:
      return RoleCategory.ALL;
  }
}

export function getRoleCategoryForWorkAllocation(personRole: PersonRole): RoleCategory | null {
  if (personRole === PersonRole.JUDICIAL) {
    return RoleCategory.JUDICIAL;
  }
  const category = getRoleCategory(personRole);
  return category === RoleCategory.ALL ? null : category;
}

export function getPersonRole(roleCategories: string[]): PersonRole {
  if (roleCategories.includes(RoleCategory.ADMIN)) {
    return PersonRole.ADMIN;
  }
  if (roleCategories.includes(RoleCategory.CTSC)) {
    return PersonRole.CTSC;
  }
  if (roleCategories.includes(RoleCategory.LEGAL_OPERATIONS)) {
    return PersonRole.LEGAL_OPERATIONS;
  }
  if (roleCategories.includes(RoleCategory.ENFORCEMENT)) {
    return PersonRole.ENFORCEMENT;
  }
  return PersonRole.LEGAL_OPERATIONS;
}

export function getPersonRoleForWorkAllocation(roleCategory: RoleCategory): PersonRole {
  switch (roleCategory) {
    case RoleCategory.ADMIN:
      return PersonRole.ADMIN;
    case RoleCategory.JUDICIAL:
      return PersonRole.JUDICIAL;
    case RoleCategory.LEGAL_OPERATIONS:
      return PersonRole.LEGAL_OPERATIONS;
    case RoleCategory.CTSC:
      return PersonRole.CTSC;
    case RoleCategory.ENFORCEMENT:
      return PersonRole.ENFORCEMENT;
    default:
      throw new Error(`Invalid roleCategory ${roleCategory}`);
  }
}

export function getPersonRoleForAllocateRole(roleCategory: RoleCategory): PersonRole | null {
  switch (roleCategory) {
    case RoleCategory.LEGAL_OPERATIONS:
      return PersonRole.LEGAL_OPERATIONS;
    case RoleCategory.ADMIN:
      return PersonRole.ADMIN;
    case RoleCategory.CTSC:
      return PersonRole.CTSC;
    case RoleCategory.ENFORCEMENT:
      return PersonRole.ENFORCEMENT;
    default:
      return null;
  }
}

export function getPersonRoleForTaskAssignment(roleCategory: RoleCategory): PersonRole {
  switch (roleCategory) {
    case RoleCategory.JUDICIAL:
      return PersonRole.JUDICIAL;
    case RoleCategory.LEGAL_OPERATIONS:
      return PersonRole.LEGAL_OPERATIONS;
    case RoleCategory.ADMIN:
      return PersonRole.ADMIN;
    case RoleCategory.ENFORCEMENT:
      return PersonRole.ENFORCEMENT;
    default:
      return PersonRole.ALL;
  }
}
