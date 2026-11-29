import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import HomePage from "./home.page";
import { useAuthStore } from "../stores/auth.store";
import { fakeServer } from "../test/http";
import { renderWithApp } from "../test/render";

const ad = (id, toLocation = "Samarqand") => ({
  id,
  type: "DRIVER",
  fromLocation: "Toshkent",
  toLocation,
  departureTime: "2026-12-05T03:00:00Z",
  seats: 3,
});

let observers = [];
const scrollToBottom = () => act(() => observers.forEach((o) => o.callback([{ isIntersecting: true }])));

function renderPage() {
  const onNavigate = vi.fn();
  renderWithApp(<HomePage onNavigate={onNavigate} />, { me: { id: "1" } });
  return onNavigate;
}

beforeEach(() => {
  useAuthStore.setState({ accessToken: "token" });
  observers = [];
  window.IntersectionObserver = class {
    constructor(callback) {
      this.callback = callback;
      observers.push(this);
    }
    observe() {}
    disconnect() {
      observers = observers.filter((o) => o !== this);
    }
  };
});

describe("Home page", () => {
  it("lists the latest ads and opens one when tapped", async () => {
    fakeServer(() => [200, { success: true, data: [ad("1")], nextCursor: null }]);
    const onNavigate = renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Toshkent → Samarqand/ }));
    expect(onNavigate).toHaveBeenCalledWith("ad", "1");
    expect(screen.getByText("Hammasi shu")).toBeTruthy();
  });

  it("loads more ads when scrolled to the bottom", async () => {
    const requests = fakeServer((config) =>
      config.params.cursor === "1"
        ? [200, { success: true, data: [ad("2", "Buxoro")], nextCursor: null }]
        : [200, { success: true, data: [ad("1")], nextCursor: "1" }]
    );
    renderPage();
    await screen.findByRole("button", { name: /Toshkent → Samarqand/ });
    scrollToBottom();
    expect(await screen.findByRole("button", { name: /Toshkent → Buxoro/ })).toBeTruthy();
    expect(requests.map((r) => r.params.cursor)).toEqual([null, "1"]);
  });

  it("says so when there are no ads yet, and offers a retry when they don't load", async () => {
    let calls = 0;
    fakeServer(() => (++calls === 1 ? [500, {}] : [200, { success: true, data: [], nextCursor: null }]));
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: "Qayta urinish" }));
    expect(await screen.findByText("Hozircha e’lonlar yo‘q")).toBeTruthy();
  });

  it("goes to search and to posting an ad", async () => {
    fakeServer(() => [200, { success: true, data: [], nextCursor: null }]);
    const onNavigate = renderPage();
    fireEvent.click((await screen.findAllByRole("button", { name: /Safar topish/ }))[0]);
    expect(onNavigate).toHaveBeenCalledWith("search");
    fireEvent.click(screen.getByRole("button", { name: /E’lon berish/ }));
    expect(onNavigate).toHaveBeenCalledWith("create");
  });
});

describe("Home page: quick filter pills", () => {
  // Wednesday 25 November 2026, 10:00 in Tashkent. Tomorrow: the 26th. The weekend: the 28th and 29th.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-25T05:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  const trip = (id, toLocation, day, type = "DRIVER") => ({
    id, type, fromLocation: "Toshkent", toLocation, departureTime: `2026-11-${day}T03:00:00Z`, seats: 3,
  });
  const pill = (name) => screen.getByRole("button", { name });
  const shown = () =>
    screen.queryAllByRole("button", { name: /Toshkent → / }).map((b) => b.textContent.match(/→ (Samarqand|Buxoro|Xiva|Qarshi)/)[1]);

  // GET /ad/latest pages, by cursor
  function pages(byCursor) {
    return fakeServer((config) => [200, { success: true, ...byCursor[config.params.cursor ?? "first"] }]);
  }

  it("narrow the ads: tomorrow, the weekend, drivers or passengers, and a day + a type together", async () => {
    pages({
      first: {
        data: [trip("1", "Samarqand", 26), trip("2", "Buxoro", 28, "PASSENGER"), trip("3", "Xiva", 26, "PASSENGER"), trip("4", "Qarshi", 30)],
        nextCursor: null,
      },
    });
    renderPage();
    await screen.findByRole("button", { name: /Toshkent → Samarqand/ });

    fireEvent.click(pill("Ertaga"));
    expect(shown()).toEqual(["Samarqand", "Xiva"]);
    fireEvent.click(pill("Hafta oxirida")); // one day pill at a time
    expect(pill("Ertaga").getAttribute("aria-pressed")).toBe("false");
    expect(shown()).toEqual(["Buxoro"]);

    fireEvent.click(pill("Ertaga"));
    fireEvent.click(pill("Faqat yo‘lovchilar"));
    expect(shown()).toEqual(["Xiva"]); // tomorrow's passengers
    fireEvent.click(pill("Faqat haydovchilar"));
    expect(shown()).toEqual(["Samarqand"]);

    fireEvent.click(pill("Faqat haydovchilar")); // tap again: off
    fireEvent.click(pill("Ertaga"));
    expect(shown()).toEqual(["Samarqand", "Buxoro", "Xiva", "Qarshi"]);
  });

  it("load more pages by themselves when nothing fits, and stop at the first match", async () => {
    const requests = pages({
      first: { data: [trip("1", "Qarshi", 30)], nextCursor: "1" },
      1: { data: [trip("2", "Xiva", 30)], nextCursor: "2" },
      2: { data: [trip("3", "Samarqand", 26)], nextCursor: "3" },
      3: { data: [trip("4", "Buxoro", 26)], nextCursor: null },
    });
    renderPage();
    await screen.findByRole("button", { name: /Toshkent → Qarshi/ });

    fireEvent.click(pill("Ertaga"));
    expect(await screen.findByRole("button", { name: /Toshkent → Samarqand/ })).toBeTruthy();
    expect(requests.map((r) => r.params.cursor)).toEqual([null, "1", "2"]); // not page 3: one match is enough
  });

  it("give up after 5 more pages, say so, and offer a button to keep looking", async () => {
    let page = 0;
    const requests = fakeServer(() => [200, { success: true, data: [trip(String(++page), "Qarshi", 30)], nextCursor: String(page) }]);
    renderPage();
    await screen.findByRole("button", { name: /Toshkent → Qarshi/ });

    fireEvent.click(pill("Ertaga"));
    expect(await screen.findByText("Bu filtr bo‘yicha e’lon topilmadi")).toBeTruthy();
    expect(requests).toHaveLength(1 + 5);

    fireEvent.click(screen.getByRole("button", { name: "Ko‘proq e’lon yuklash" }));
    await waitFor(() => expect(requests).toHaveLength(7));

    fireEvent.click(pill("Hafta oxirida")); // a new filter gets its own 5 pages
    await waitFor(() => expect(requests).toHaveLength(12));
    expect(await screen.findByText("Bu filtr bo‘yicha e’lon topilmadi")).toBeTruthy();
  });

  it("say they're still looking while loading more pages", async () => {
    let release;
    const slow = new Promise((resolve) => (release = resolve));
    const requests = fakeServer(async (config) => {
      if (config.params.cursor === "1") await slow;
      return [200, { success: true, data: config.params.cursor ? [trip("2", "Samarqand", 26)] : [trip("1", "Qarshi", 30)], nextCursor: config.params.cursor ? null : "1" }];
    });
    renderPage();
    await screen.findByRole("button", { name: /Toshkent → Qarshi/ });
    fireEvent.click(pill("Ertaga"));
    expect(await screen.findByText("Mos e’lonlar qidirilmoqda...")).toBeTruthy();
    release();
    expect(await screen.findByRole("button", { name: /Toshkent → Samarqand/ })).toBeTruthy();
    expect(requests).toHaveLength(2);
  });
});
