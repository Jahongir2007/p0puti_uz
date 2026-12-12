import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import i18n from "../i18n";
import { RateLimitSheet } from "./rateLimitSheet.component";
import { useRateLimitStore } from "../stores/rateLimit.store";
import { renderWithApp } from "../test/render";

const limited = (seconds) => act(() => useRateLimitStore.getState().markLimited(seconds));
const tick = (ms) => act(() => vi.advanceTimersByTime(ms));
const finishAnimation = () => fireEvent.animationEnd(screen.getByRole("alertdialog"));

beforeEach(() => {
  useRateLimitStore.setState({ open: false, until: null });
  // Only the clock and the countdown's interval: Suspense and findBy keep real timeouts
  vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
  vi.setSystemTime(new Date("2026-12-08T09:00:00Z"));
});
afterEach(async () => {
  vi.useRealTimers();
  await i18n.changeLanguage("uz");
});

describe("RateLimitSheet", () => {
  it("is hidden until the server says 'too many requests'", async () => {
    renderWithApp(<RateLimitSheet />);
    await act(async () => {}); // let the translations load
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("says how long to wait, in minutes, then seconds, then that it's fine now", async () => {
    renderWithApp(<RateLimitSheet />);
    limited(150);

    const sheet = await screen.findByRole("alertdialog", { name: "Juda tez" });
    expect(sheet.textContent).toContain("3 daqiqadan keyin qayta urinib ko‘ring"); // 2.5 min, rounded up

    tick(100_000); // 50 s left
    expect(sheet.textContent).toContain("50 soniyadan keyin qayta urinib ko‘ring");

    tick(49_000);
    expect(sheet.textContent).toContain("1 soniyadan keyin");

    tick(1_000);
    expect(sheet.textContent).toContain("Endi qayta urinib ko‘rishingiz mumkin.");
  });

  it("asks to wait a little when the server didn't say how long", async () => {
    renderWithApp(<RateLimitSheet />);
    limited(null);
    const sheet = await screen.findByRole("alertdialog", { name: "Juda tez" });
    expect(sheet.textContent).toContain("Birozdan keyin qayta urinib ko‘ring.");
  });

  it("closes with its button, and opens again on the next refusal", async () => {
    renderWithApp(<RateLimitSheet />);
    limited(30);
    fireEvent.click(await screen.findByRole("button", { name: "Tushunarli" }));
    finishAnimation();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(useRateLimitStore.getState()).toMatchObject({ open: false, until: null });

    limited(30);
    expect(await screen.findByRole("alertdialog", { name: "Juda tez" })).toBeTruthy();
  });

  it("closes with Escape", async () => {
    renderWithApp(<RateLimitSheet />);
    limited(30);
    await screen.findByRole("alertdialog");
    fireEvent.keyDown(document, { key: "Escape" });
    finishAnimation();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("speaks Russian too", async () => {
    await i18n.changeLanguage("ru");
    renderWithApp(<RateLimitSheet />);
    limited(45);
    const sheet = await screen.findByRole("alertdialog", { name: "Слишком быстро" });
    expect(sheet.textContent).toContain("Попробуйте ещё раз через 45 сек.");
    expect(screen.getByRole("button", { name: "Понятно" })).toBeTruthy();
  });
});
