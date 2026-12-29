import { describe, expect, it } from "vitest";
import { hasCycle, makePlan, stepDeadlines, type PlannedStep } from "./plan";

type Step = PlannedStep & { machine: string };
const step = (id: string, days: number, waitsFor: string[] = [], changes: Partial<Step> = {}): Step =>
  ({ id, days, waitsFor, componentId: "uprights", status: "todo", startedOn: null, machine: "", ...changes });
const monday = "2027-01-04";
const due = (uprights: string, hubs?: string) => new Map([["uprights", uprights], ...(hubs ? [["hubs", hubs] as const] : [])]);
const chain = [step("order", 10), step("make", 5, ["order"]), step("inspect", 1, ["make"]), step("assemble", 2, ["inspect"])];

describe("schedule calculation", () => {
  it("counts working days forwards from today and backwards from the finish date", () => {
    // 18 working days from Monday 4 January end on Wednesday 27 January. Friday 29 January leaves two more.
    const { steps, slack } = makePlan(chain, due("2027-01-29"), monday);
    expect(slack.get("uprights")).toBe(2);
    expect(steps.get("order")).toEqual({ start: "2027-01-04", finish: "2027-01-15", latest: "2027-01-19", slack: 2, critical: true });
    expect(steps.get("make")).toMatchObject({ start: "2027-01-18", finish: "2027-01-22", latest: "2027-01-26" });
    expect(steps.get("assemble")).toMatchObject({ start: "2027-01-26", finish: "2027-01-27", latest: "2027-01-29" });
  });
  it("treats a weekend as the working days beside it", () => {
    for (const end of ["2027-01-29", "2027-01-30", "2027-01-31"]) expect(makePlan(chain, due(end), monday).slack.get("uprights")).toBe(2);
    for (const today of ["2027-01-02", "2027-01-03", monday]) expect(makePlan(chain, due("2027-01-29"), today).steps.get("order")!.start).toBe(monday);
  });
  it("marks only the longest way through as critical", () => {
    const steps = [step("order", 10), step("make", 5), step("assemble", 1, ["order", "make"])];
    const plan = makePlan(steps, due("2027-01-22"), monday);
    expect([...plan.steps].map(([id, { slack, critical }]) => [id, slack, critical])).toEqual([["order", 4, true], ["make", 9, false], ["assemble", 4, true]]);
  });
  it("shows how late a component is", () => {
    const { steps, slack } = makePlan(chain, due("2027-01-20"), monday);
    expect(slack.get("uprights")).toBe(-5);
    expect(steps.get("order")!.latest).toBe("2027-01-08");
  });
  it("follows the work that has started or finished", () => {
    const running = (startedOn: string | null, today: string) => makePlan([step("order", 10, [], { status: "done" }), step("make", 5, ["order"], { status: "in_progress", startedOn }), step("assemble", 2, ["make"])], due("2027-01-29"), today);
    expect(running("2027-01-06", "2027-01-08").steps.get("make")).toMatchObject({ start: "2027-01-06", finish: "2027-01-12" });
    // Work that has taken longer than planned pushes everything after it.
    expect(running("2027-01-06", "2027-01-20").steps.get("assemble")!.start).toBe("2027-01-21");
    expect(running(null, monday).steps.get("make")!.start).toBe(monday);
    expect(running(null, monday).steps.get("order")).toMatchObject({ slack: null, critical: false });
    const finished = makePlan(chain.map(item => ({ ...item, status: "done" as const })), due("2027-01-29"), monday);
    expect(finished.slack.size).toBe(0);
  });
  it("carries a deadline across components", () => {
    const steps = [step("hub", 5, [], { componentId: "hubs" }), step("assemble", 2, ["hub"])];
    // The hubs could finish in March, but the uprights need them before 14 January.
    const plan = makePlan(steps, due("2027-01-15", "2027-03-31"), monday);
    expect(plan.steps.get("hub")).toMatchObject({ latest: "2027-01-13", slack: 3 });
    expect(plan.slack.get("hubs")).toBe(3);
    expect(stepDeadlines(steps, due("2027-01-15", "2027-03-31"), monday)).toEqual(new Map([["hub", "2027-01-13"], ["assemble", "2027-01-15"]]));
    // A finished step no longer needs anything.
    expect(stepDeadlines([steps[0], { ...steps[1], status: "done" }], due("2027-01-15", "2027-03-31"), monday).get("hub")).toBe("2027-03-31");
  });
  it("leaves out components without a finish date", () => {
    const plan = makePlan([step("make", 5, [], { machine: "CNC mill" })], new Map(), monday);
    expect([plan.steps.size, plan.slack.size, plan.machines.length]).toEqual([0, 0, 0]);
  });
  it("finds circular links", () => {
    expect(hasCycle(chain)).toBe(false);
    expect(hasCycle([...chain.slice(1), step("order", 10, ["assemble"])])).toBe(true);
    expect(hasCycle([step("a", 1, ["a"])])).toBe(true);
    // Two ways to the same step are not a circle, and an unknown step is ignored.
    expect(hasCycle([step("a", 1), step("b", 1, ["a"]), step("c", 1, ["a"]), step("d", 1, ["b", "c", "gone"])])).toBe(false);
  });
});

describe("shared machines", () => {
  const mill = (id: string, days: number, changes: Partial<Step> = {}) => step(id, days, [], { machine: "CNC mill", ...changes });
  it("runs one job at a time and shows which ones the queue makes late", () => {
    const steps = [mill("uprights", 5), mill("hubs", 5, { componentId: "hubs" })];
    const { machines, slack } = makePlan(steps, due("2027-01-13", "2027-01-11"), monday);
    // Both fit alone, but not after each other. The one that has to start first goes first.
    expect([slack.get("uprights"), slack.get("hubs")]).toEqual([3, 1]);
    expect(machines).toEqual([{ machine: "CNC mill", days: 10, jobs: [
      { stepId: "hubs", start: "2027-01-04", finish: "2027-01-08", late: 0 }, { stepId: "uprights", start: "2027-01-11", finish: "2027-01-15", late: 2 }] }]);
  });
  it("lets the running job finish, skips finished ones and puts the worst queue first", () => {
    const steps = [mill("next", 1, { componentId: "hubs" }), mill("running", 5, { status: "in_progress", startedOn: "2027-01-04" }), mill("old", 9, { status: "done" }), step("weld", 2, [], { machine: "Welder" })];
    const { machines } = makePlan(steps, due("2027-01-29", "2027-01-05"), "2027-01-06");
    expect(machines.map(queue => [queue.machine, queue.days, queue.jobs.map(job => [job.stepId, job.start, job.late])])).toEqual([
      ["CNC mill", 6, [["running", "2027-01-04", 0], ["next", "2027-01-11", 4]]], ["Welder", 2, [["weld", "2027-01-06", 0]]]]);
  });
});
