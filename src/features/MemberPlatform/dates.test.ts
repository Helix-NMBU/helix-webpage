import { describe, expect, it } from "vitest";
import { dateLabel, dateTimeLabel, shortDateLabel, timeLabel } from "./dates";

describe("shared dates", () => {
  it("shows a calendar date the same way in every view", () => {
    expect(dateLabel("2026-10-20")).toBe("20 Oct 2026");
    expect(shortDateLabel("2026-10-20")).toBe("20 Oct");
    expect(dateLabel("2026-10-20", "nb")).toBe("20. okt. 2026");
  });
  it("shows timestamps in Oslo time", () => {
    expect(dateLabel("2026-10-20T22:30:00Z")).toBe("21 Oct 2026");
    expect(dateTimeLabel("2026-10-20T11:00:00Z")).toBe("20 Oct 2026, 13:00");
    expect(timeLabel("2026-12-20T11:00:00Z")).toBe("12:00");
  });
  it("leaves an unreadable value as it is", () => {
    expect(dateLabel("soon")).toBe("soon");
  });
});
