import { useState } from "react";
import { Check, ChevronLeft, PenLine } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PickerSheet } from "./pickerSheet.component";
import { CAR_BRANDS } from "../utils/cars";

const chip = (selected) =>
  `rounded-2xl p-3 text-left ring-1 transition active:scale-[0.98] ${
    selected ? "bg-sky-50 ring-sky-100" : "bg-slate-50 ring-slate-100"
  }`;
const otherButton =
  "col-span-2 flex items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 p-3 text-xs font-bold text-slate-500 transition active:scale-[0.99]";
const input =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-slate-400";

// Brand, then model, in one sheet. "Other" lets the driver type a car that isn't in the list.
// A car being edited opens on its brand's models (or on "other" if it isn't in the list).
export function CarModelSheet({ brand, model, onSelect, onClose }) {
  const { t } = useTranslation("profile");
  const known = Boolean(brand && CAR_BRANDS[brand]);
  const [step, setStep] = useState(known ? "model" : brand ? "other" : "brand"); // "brand" | "model" | "other"
  const [pickedBrand, setPickedBrand] = useState(known ? brand : "");
  const [typed, setTyped] = useState({ brand: known ? "" : (brand ?? ""), model: known ? "" : (model ?? "") });

  const typeYourOwn = (fromBrand) => {
    setTyped({ brand: fromBrand, model: "" });
    setStep("other");
  };

  const title =
    step === "brand" ? t("vehicle.selectBrand") : step === "model" ? t("vehicle.selectModel") : t("vehicle.otherTitle");

  return (
    <PickerSheet title={title} subtitle={step === "model" ? pickedBrand : undefined} onClose={onClose}>
      {(close) => {
        const choose = (b, m) => close(() => onSelect({ brand: b, model: m }));

        if (step === "brand") {
          return (
            <div className="-mx-1 grid max-h-[60vh] grid-cols-2 gap-2 overflow-y-auto px-1 pb-1">
              {Object.entries(CAR_BRANDS).map(([b, models]) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => {
                    setPickedBrand(b);
                    setStep("model");
                  }}
                  aria-pressed={b === brand}
                  className={chip(b === brand)}
                >
                  <span className="block text-sm font-bold text-slate-900">{b}</span>{" "}
                  <span className="block text-[11px] font-medium text-slate-400">
                    {t("vehicle.modelsCount", { count: models.length })}
                  </span>
                </button>
              ))}
              <button type="button" onClick={() => typeYourOwn("")} className={otherButton}>
                <PenLine className="h-4 w-4" />
                {t("vehicle.otherBrand")}
              </button>
            </div>
          );
        }

        if (step === "model") {
          return (
            <>
              <button
                type="button"
                onClick={() => setStep("brand")}
                className="mb-3 flex items-center gap-1 text-xs font-semibold text-sky-600"
              >
                <ChevronLeft className="h-4 w-4" />
                {t("vehicle.allBrands")}
              </button>
              <div className="-mx-1 grid max-h-[55vh] grid-cols-2 gap-2 overflow-y-auto px-1 pb-1">
                {CAR_BRANDS[pickedBrand].map((m) => {
                  const selected = pickedBrand === brand && m === model;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => choose(pickedBrand, m)}
                      aria-pressed={selected}
                      className={`flex items-center justify-between gap-2 ${chip(selected)}`}
                    >
                      <span className="text-sm font-semibold text-slate-900">{m}</span>
                      {selected && <Check className="h-4 w-4 shrink-0 text-sky-600" />}
                    </button>
                  );
                })}
                <button type="button" onClick={() => typeYourOwn(pickedBrand)} className={otherButton}>
                  <PenLine className="h-4 w-4" />
                  {t("vehicle.notInList")}
                </button>
              </div>
            </>
          );
        }

        // "other": typed by hand; "Done" confirms (not a <form>, so Enter does nothing by surprise)
        const ready = typed.brand.trim() && typed.model.trim();
        return (
          <div className="space-y-3">
            <input
              value={typed.brand}
              onChange={(e) => setTyped({ ...typed, brand: e.target.value })}
              placeholder={t("vehicle.brandInput")}
              aria-label={t("vehicle.brandInput")}
              className={input}
            />
            <input
              value={typed.model}
              onChange={(e) => setTyped({ ...typed, model: e.target.value })}
              placeholder={t("vehicle.modelInput")}
              aria-label={t("vehicle.modelInput")}
              className={input}
            />
            <button
              type="button"
              onClick={() => choose(typed.brand.trim(), typed.model.trim())}
              disabled={!ready}
              className="h-12 w-full rounded-2xl bg-sky-500 text-[15px] font-semibold text-white shadow-lg shadow-sky-500/25 transition active:scale-[0.98] disabled:opacity-40 disabled:shadow-none"
            >
              {t("vehicle.done")}
            </button>
            <button
              type="button"
              onClick={() => setStep("brand")}
              className="flex w-full items-center justify-center gap-1 text-xs font-semibold text-sky-600"
            >
              <ChevronLeft className="h-4 w-4" />
              {t("vehicle.allBrands")}
            </button>
          </div>
        );
      }}
    </PickerSheet>
  );
}
