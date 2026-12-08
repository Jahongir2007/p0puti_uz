import { describe, expect, it } from "vitest";
import { adFromStartLink } from "./telegram";
import { fakeTelegram } from "../test/telegram";

describe("adFromStartLink", () => {
  it("reads start_param from Telegram's data", () => {
    fakeTelegram({ initDataUnsafe: { start_param: "ad_42" } });
    expect(adFromStartLink()).toBe("42");
  });

  it("falls back to the tgWebAppStartParam that Telegram also puts in the address", () => {
    fakeTelegram({ initDataUnsafe: {} });
    window.history.replaceState({}, "", "/?tgWebAppStartParam=ad_9");
    try {
      expect(adFromStartLink()).toBe("9");
    } finally {
      window.history.replaceState({}, "", "/");
    }
  });

  it("is null outside Telegram and for other links", () => {
    delete window.Telegram;
    expect(adFromStartLink()).toBeNull();
    fakeTelegram({ initDataUnsafe: { start_param: "ad_1;DROP" } });
    expect(adFromStartLink()).toBeNull();
  });
});
