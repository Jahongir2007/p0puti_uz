import { addDays, mondayIndex, tashkentToday } from "./calendar";

// day: null | "tomorrow" | "weekend"; type: null | "DRIVER" | "PASSENGER"
export const NO_QUICK_FILTERS = { day: null, type: null };
export const hasQuickFilter = ({ day, type }) => Boolean(day || type);

// The ad's own `type`; older ads without one: "has a car = driver"
export const adType = (ad) => ad.type ?? (ad.vehicle ? "DRIVER" : "PASSENGER");

// The day an ad leaves, in Tashkent
export const adDay = (ad) => tashkentToday(Date.parse(ad.departureTime));

// This week's Saturday and Sunday that are still ahead: Monday–Saturday → Saturday + Sunday, Sunday → today
export function weekendDays(today = tashkentToday()) {
  const i = mondayIndex(today); // 0 Monday … 6 Sunday
  if (i === 6) return [today];
  const saturday = addDays(today, 5 - i);
  return [saturday, addDays(saturday, 1)];
}

// A test for "does this ad fit the pills"
export function quickFilterMatcher({ day, type }, today = tashkentToday()) {
  const days = day === "tomorrow" ? [addDays(today, 1)] : day === "weekend" ? weekendDays(today) : null;
  return (ad) => (!type || adType(ad) === type) && (!days || days.includes(adDay(ad)));
}
