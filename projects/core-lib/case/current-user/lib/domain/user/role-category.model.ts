export const RoleCategory = {
  JUDICIAL: 'JUDICIAL',
  LEGAL_OPERATIONS: 'LEGAL_OPERATIONS',
  ADMIN: 'ADMIN',
  CTSC: 'CTSC',
  PROFESSIONAL: 'PROFESSIONAL',
  CITIZEN: 'CITIZEN',
  ENFORCEMENT: 'ENFORCEMENT'
} as const;

export type RoleCategory = (typeof RoleCategory)[keyof typeof RoleCategory];
