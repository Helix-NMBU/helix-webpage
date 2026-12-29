import { isLocalMemberMode } from "../MemberPlatform/local-mode";
import { projectRequest } from "../ProjectComponents/components-repository";
import { clearProjectWorkspaceCache } from "../ProjectManagement/repository";
import type { Schedule, ScheduleRepository } from "./schedule";

const remote: ScheduleRepository = {
  load: () => projectRequest<Schedule>({ view: "schedule" }),
  change: change => projectRequest<Schedule>({ view: "schedule" }, change),
};
const repository = async () => isLocalMemberMode() ? (await import("./local-schedule")).localSchedule : remote;

export const scheduleRepository: ScheduleRepository = {
  load: async () => (await repository()).load(),
  async change(change) {
    // Steps are tasks, so open task lists have to load again.
    try { return await (await repository()).change(change); } finally { clearProjectWorkspaceCache(); }
  },
};
