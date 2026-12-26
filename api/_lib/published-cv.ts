import { validateCvData } from "../../src/features/MemberCV/model.js";
import type { CvData, CvSharing } from "../../src/features/MemberCV/types.js";
import {
  distinctDirectoryValues, publishedDepartments,
  type PublishedCvProfile, type SponsorDirectoryMember,
} from "../../src/features/SponsorWorkspace/directory-types.js";
import { isOwnedPdfPath } from "./member-cv-storage.js";

export type PublishedRow = {
  member_id: string; snapshot: unknown; publication_sharing: CvSharing;
  path: string | null; cv_path: string | null; share_cv: boolean; share_email: boolean; share_phone: boolean;
};
type Publication = { member: SponsorDirectoryMember; profile: PublishedCvProfile; path: string | null };
export function publication(row: PublishedRow): Publication {
  const cv: CvData = validateCvData(row.snapshot, true);
  const profile: PublishedCvProfile = {
    fullName: cv.fullName, headline: cv.headline, summary: cv.summary, city: cv.city,
    fieldOfStudy: cv.fieldOfStudy, graduationYear: cv.graduationYear,
    education: cv.education, experience: cv.experience, projects: cv.projects,
    skills: cv.skills, languages: cv.languages, links: cv.links,
    ...(cv.references ? { references: cv.references } : {}),
    ...(row.share_email && row.publication_sharing.email && cv.contactEmail ? { contactEmail: cv.contactEmail } : {}),
    ...(row.share_phone && row.publication_sharing.phone && cv.phone ? { phone: cv.phone } : {}),
  };
  const path = row.share_cv && row.publication_sharing.cv && row.path && row.cv_path === row.path
    && isOwnedPdfPath(row.member_id, row.path) ? row.path : null;
  const member: SponsorDirectoryMember = {
    id: row.member_id, fullName: cv.fullName, headline: cv.headline,
    programme: cv.fieldOfStudy || null, graduationYear: cv.graduationYear || null,
    departments: publishedDepartments(cv), skills: distinctDirectoryValues(cv.skills),
    canViewCv: Boolean(path),
    ...(profile.contactEmail ? { contactEmail: profile.contactEmail } : {}),
    ...(profile.phone ? { phone: profile.phone } : {}),
  };
  return { member, profile, path };
}
