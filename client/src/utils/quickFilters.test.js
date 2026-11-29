import { describe, expect, it } from "vitest";
import { adType, quickFilterMatcher, weekendDays } from "./quickFilters";

// 2026-11-23 is a Monday
describe("weekendDays", () => {
  it("is the coming Saturday and Sunday from Monday to Saturday", () => {
    expect(weekendDays("2026-11-23")).toEqual(["2026-11-28", "2026-11-29"]); // Monday
    expect(weekendDays("2026-11-27")).toEqual(["2026-11-28", "2026-11-29"]); // Friday
    expect(weekendDays("2026-11-28")).toEqual(["2026-11-28", "2026-11-29"]); // Saturday: today counts
  });

  it("is just today on a Sunday (the weekend is ending)", () => {
    expect(weekendDays("2026-11-29")).toEqual(["2026-11-29"]);
  });

  it("crosses into the next month", () => {
    expect(weekendDays("2026-12-30")).toEqual(["2027-01-02", "2027-01-03"]); // Wednesday
  });
});

describe("quickFilterMatcher", () => {
  const ad = (type, departureTime, extra = {}) => ({ type, departureTime, ...extra });
  const today = "2026-11-25"; // Wednesday
  const tomorrowMorning = "2026-11-26T03:00:00Z"; // 08:00 Thursday in Tashkent
  const saturday = "2026-11-28T05:00:00Z";

  it("tomorrow: by the day in Tashkent, not UTC", () => {
    const tomorrow = quickFilterMatcher({ day: "tomorrow", type: null }, today);
    expect(tomorrow(ad("DRIVER", tomorrowMorning))).toBe(true);
    expect(tomorrow(ad("DRIVER", "2026-11-25T20:00:00Z"))).toBe(true); // 01:00 Thursday in Tashkent, still Wednesday in UTC
    expect(tomorrow(ad("DRIVER", saturday))).toBe(false);
  });

  it("weekend", () => {
    const weekend = quickFilterMatcher({ day: "weekend", type: null }, today);
    expect(weekend(ad("DRIVER", saturday))).toBe(true);
    expect(weekend(ad("DRIVER", tomorrowMorning))).toBe(false);
  });

  it("drivers or passengers only, and both pills together", () => {
    expect(quickFilterMatcher({ day: null, type: "DRIVER" }, today)(ad("PASSENGER", saturday))).toBe(false);
    const tomorrowsPassengers = quickFilterMatcher({ day: "tomorrow", type: "PASSENGER" }, today);
    expect(tomorrowsPassengers(ad("PASSENGER", tomorrowMorning))).toBe(true);
    expect(tomorrowsPassengers(ad("DRIVER", tomorrowMorning))).toBe(false);
  });

  it("an ad without `type` is a driver's if it has a car", () => {
    expect(adType({ vehicle: { brand: "Chevrolet" } })).toBe("DRIVER");
    expect(adType({})).toBe("PASSENGER");
  });
});
