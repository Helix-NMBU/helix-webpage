/** What belongs to the car but is only looked up now and then. It opens from the "…" menu. */
export const systemTabs = [
  { value: "cost", label: "Cost & CO₂e", /** Only for those who run the vehicle systems. */ managed: true },
  { value: "revisions", label: "Part versions", managed: false },
] as const;
export type SystemTab = typeof systemTabs[number]["value"];
export const isSystemTab = (value: string | null): value is SystemTab => systemTabs.some(tab => tab.value === value);
