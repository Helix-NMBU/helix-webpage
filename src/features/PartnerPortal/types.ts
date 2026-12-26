export type PartnerOrganization = {
  id: string;
  name: string;
  entitlements: { directory: boolean; requests: boolean };
};
export type PartnerSession = {
  user: { email: string; name: string };
  organizations: PartnerOrganization[];
};
export type PartnerCv = {
  memberId: string;
  fullName: string;
  fieldOfStudy: string | null;
  graduationYear: number | null;
  contactEmail: string | null;
  phone: string | null;
  departments: string[];
  skills: string[];
  hasPdf: boolean;
};
export type PartnerDirectory = { members: PartnerCv[] };
export type PartnerDownload = { url: string; expiresIn: number };
