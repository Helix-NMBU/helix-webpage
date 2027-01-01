import { isLocalPlatformTester } from "../MemberPlatform/local-platform-profile";
import type { FinanceReview, FinanceReviewCandidate, FinanceReviewRepository } from "./repository";

const key = "helix-member-local-finance-reviews-v1";
function assertLocal() {
  if (!isLocalPlatformTester()) throw Object.assign(new Error("Finance access required."), { status: 403 });
}
function read(): FinanceReview[] {
  assertLocal();
  const stored = localStorage.getItem(key);
  return stored ? JSON.parse(stored) as FinanceReview[] : [{
    id: "local-review-summit", partner: "Summit engineering", season: "S27", amountOre: "2500000", linkedFunding: null,
    candidates: [{ id: "local-funding-summit", revision: 1, reference: "F-S27-100", status: "secured", amountOre: "2500000", expectedDate: null }],
  }];
}
function sameCandidates(a: FinanceReviewCandidate[], b: FinanceReviewCandidate[]) {
  return a.length === b.length && a.every(item => b.some(other => other.id === item.id && other.revision === item.revision));
}

export const localFinanceReviews: FinanceReviewRepository = {
  async load() { return read(); },
  async resolve(id, resolution, fundingId, revision, snapshot) {
    const items = read();
    const item = items.find(review => review.id === id);
    if (!item) throw Object.assign(new Error("This review has changed. Reload reviews."), { status: 409 });
    if (resolution === "separate") {
      if (item.linkedFunding || !snapshot || !sameCandidates(item.candidates, snapshot)) {
        throw Object.assign(new Error("Funding records changed. Reload reviews."), { status: 409 });
      }
    } else if (resolution === "link") {
      const candidate = item.candidates.find(candidate => candidate.id === fundingId && candidate.revision === revision);
      if (!candidate || item.linkedFunding || !["secured", "received"].includes(candidate.status) || (!item.manualFunding && candidate.amountOre !== item.amountOre)) {
        throw Object.assign(new Error("This funding record cannot be linked. Reload reviews."), { status: 409 });
      }
      item.linkedFunding = { ...candidate, matchesAgreement: candidate.amountOre === item.amountOre };
      localStorage.setItem(key, JSON.stringify(items));
      return;
    } else if (resolution === "align") {
      const record = item.linkedFunding ?? item.candidates.find(candidate => candidate.id === fundingId);
      if (!item.agreed || !record || record.id !== fundingId || record.revision !== revision || !["prospect", "applied", "secured"].includes(record.status)) {
        throw Object.assign(new Error("Funding records changed. Reload reviews."), { status: 409 });
      }
    } else if (!item.linkedFunding || item.linkedFunding.id !== fundingId || item.linkedFunding.revision !== revision) {
      throw Object.assign(new Error("Funding records changed. Reload reviews."), { status: 409 });
    } else if (resolution === "unlink") {
      if (item.linkedFunding.canUnlink === false) throw new Error("This funding record does not match the agreement. Ask an administrator to correct it.");
      item.linkedFunding = null;
      localStorage.setItem(key, JSON.stringify(items));
      return;
    } else if (!item.linkedFunding.matchesAgreement) throw new Error("This funding record does not match the agreement. Ask an administrator to correct it.");
    localStorage.setItem(key, JSON.stringify(items.filter(review => review.id !== id)));
  },
};
