/** Access permissions assigned to a user for an organisation and jurisdiction. */
export interface UserAccessType {
  jurisdictionId: string;
  organisationProfileId: string;
  accessTypeId: string;
  enabled: boolean;
}
