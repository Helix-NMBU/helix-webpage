// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProjectRequestError } from "../ProjectManagement/repository";
import { clearKeptRecords, takeEarlyLoad, useEarlyLoad } from "./kept-records";
import { useSharedRecord, type SharedRecord } from "./useSharedRecord";

vi.mock("./MemberNotifications", () => { const notify = vi.fn(); return { useNotify: () => notify }; });
vi.mock("./MemberLanguage", () => { const t = (text: string) => text; return { useMemberLanguage: () => ({ t, language: "en" }) }; });

const load = vi.fn<() => Promise<string>>();
const record: SharedRecord<string, string> = { keep: "test", id: "test", loadError: "Failed", saveError: "Failed", load, change: async change => change };
let root: Root, container: HTMLDivElement, save: ReturnType<typeof useSharedRecord<string, string>>["save"];
function Shown() {
  const shared = useSharedRecord(record);
  save = shared.save;
  return <>{shared.data ?? "Loading"}</>;
}
function Page({ waiting }: { waiting: boolean }) {
  useEarlyLoad("test", load, waiting);
  return null;
}
const show = (page = <Shown />) => act(async () => root.render(page));
const leave = () => act(async () => root.render(null));
/** An answer that arrives when the test says so. */
function later() {
  let arrive!: (value: string) => void;
  load.mockReturnValueOnce(new Promise(resolve => { arrive = resolve; }));
  return (value: string) => act(async () => arrive(value));
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  load.mockReset();
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(async () => { await act(async () => root.unmount()); clearKeptRecords(); vi.unstubAllGlobals(); });

it("opens with the latest answer and always loads again", async () => {
  load.mockResolvedValueOnce("First");
  await show();
  await act(async () => { await save(() => "Saved"); });
  await leave();
  const arrive = later();
  await show();
  expect(container.textContent).toBe("Saved");
  await arrive("Newer");
  expect(container.textContent).toBe("Newer");
  expect(load).toHaveBeenCalledTimes(2);
});

it("forgets what it kept when access changes, also for an answer that was on its way", async () => {
  load.mockResolvedValueOnce("Private");
  await show();
  await leave();
  clearKeptRecords();
  let arrive = later();
  await show();
  expect(container.textContent).toBe("Loading");
  clearKeptRecords();
  await arrive("Read with the old access");
  await leave();
  arrive = later();
  await show();
  expect(container.textContent).toBe("Loading");
  await arrive("Now");
});

it("removes what it kept when the server refuses", async () => {
  load.mockResolvedValueOnce("Private");
  await show();
  await leave();
  load.mockRejectedValueOnce(new ProjectRequestError("Denied", 403));
  await show();
  expect(container.textContent).toBe("Loading");
  await leave();
  const arrive = later();
  await show();
  expect(container.textContent).toBe("Loading");
  await arrive("Now");
});

it("gives a request that started early to one reader, and only while its page is open", async () => {
  load.mockResolvedValue("Early");
  await show(<Page waiting />);
  const request = takeEarlyLoad<string>("test");
  await expect(request).resolves.toBe("Early");
  expect(takeEarlyLoad("test")).toBeUndefined();
  await leave();
  await show(<Page waiting />);
  await leave();
  expect(takeEarlyLoad("test")).toBeUndefined();
  await show(<Page waiting={false} />);
  expect(load).toHaveBeenCalledTimes(2);
});
