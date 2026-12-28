export const APPLICATION_STAGES = ["new", "reviewing", "interview", "offer", "accepted", "rejected"] as const;
export type ApplicationStage = (typeof APPLICATION_STAGES)[number];

export const STAGE_LABELS: Record<ApplicationStage, string> = {
  new: "New",
  reviewing: "Reviewing",
  interview: "Interview",
  offer: "Offer",
  accepted: "Accepted",
  rejected: "Rejected",
};

/** Stated to applicants in the form. Rejected applications and their files are erased after this. */
export const REJECTED_RETENTION_DAYS = 60;

export function isApplicationStage(value: unknown): value is ApplicationStage {
  return APPLICATION_STAGES.some((stage) => stage === value);
}

export function erasureDate(rejectedAt: string): Date {
  return new Date(new Date(rejectedAt).getTime() + REJECTED_RETENTION_DAYS * 86_400_000);
}
