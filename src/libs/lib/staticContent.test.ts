import { afterEach, describe, expect, it, vi } from "vitest";
import { loadCars, loadMembers, loadSponsors } from "./staticContent";

function mockFetch(body: unknown, status = 200) {
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => vi.unstubAllGlobals());

describe.each([
  { name: "loadSponsors", load: loadSponsors, path: "/sponsor.json" },
  { name: "loadCars", load: loadCars, path: "/CarInfo.json" },
  { name: "loadMembers", load: loadMembers, path: "/members.json" },
])("$name", ({ load, path }) => {
  it("returns the records", async () => {
    const records = [{ id: 1, name: "Example" }];
    const fetchMock = mockFetch(records);

    await expect(load()).resolves.toEqual(records);
    expect(fetchMock).toHaveBeenCalledWith(path);
  });

  it("rejects a failed response", async () => {
    mockFetch([], 500);

    await expect(load()).rejects.toThrow(`Failed to load ${path}: 500`);
  });

  it("returns an empty list when the data is not an array", async () => {
    mockFetch({ records: [] });

    await expect(load()).resolves.toEqual([]);
  });
});
