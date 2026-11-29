import { CarFront, Check, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { PickerSheet } from "./pickerSheet.component";
import { vehicleDetails, vehicleId, vehicleName } from "../utils/vehicles";

// The driver's cars as a list: tap one to choose it. The last row goes to the profile to add a new one.
export function VehiclePickerSheet({ vehicles, value, onSelect, onAddNew, onClose }) {
  const { t } = useTranslation("createAd");

  return (
    <PickerSheet title={t("vehicle.pick")} onClose={onClose}>
      {(close) => (
        <div className="-mx-1 max-h-[60vh] space-y-1.5 overflow-y-auto px-1 pb-1">
          {vehicles.map((v) => {
            const id = vehicleId(v);
            const selected = String(id) === String(value);
            return (
              <button
                key={id}
                type="button"
                onClick={() => close(() => onSelect(id))}
                aria-pressed={selected}
                className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 transition active:scale-[0.99] ${
                  selected ? "bg-sky-50 ring-sky-100" : "bg-slate-50 ring-slate-100"
                }`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    selected ? "bg-sky-500 text-white" : "bg-white text-slate-500"
                  }`}
                >
                  <CarFront className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-slate-900">{vehicleName(v)}</span>
                  <span className="block truncate text-[11px] font-medium text-slate-400">{vehicleDetails(v)}</span>
                </span>
                {selected && <Check className="h-5 w-5 shrink-0 text-sky-600" />}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => close(onAddNew)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 p-3 text-xs font-bold text-slate-500 transition active:scale-[0.99]"
          >
            <Plus className="h-4 w-4" />
            {t("vehicle.addNew")}
          </button>
        </div>
      )}
    </PickerSheet>
  );
}
