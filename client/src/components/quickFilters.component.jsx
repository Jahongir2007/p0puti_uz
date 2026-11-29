import { CalendarDays, CalendarRange, CarFront, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";

const PILLS = [
  { group: "day", value: "tomorrow", label: "tomorrow", icon: CalendarDays },
  { group: "day", value: "weekend", label: "weekend", icon: CalendarRange },
  { group: "type", value: "DRIVER", label: "drivers", icon: CarFront },
  { group: "type", value: "PASSENGER", label: "passengers", icon: UserRound },
];

// A row of pills that narrow the list: one day pill and one type pill at most. Tap again to turn off.
// `days={false}` hides the day pills (search results are already for one chosen day).
export function QuickFilters({ value, onChange, days = true }) {
  const { t } = useTranslation();
  const pills = days ? PILLS : PILLS.filter((p) => p.group !== "day");

  return (
    <div
      role="group"
      aria-label={t("quickFilters.label")}
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {pills.map(({ group, value: pill, label, icon: Icon }) => {
        const active = value[group] === pill;
        return (
          <button
            key={pill}
            type="button"
            aria-pressed={active}
            onClick={() => onChange({ ...value, [group]: active ? null : pill })}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold ring-1 transition active:scale-95 ${
              active ? "bg-sky-500 text-white shadow-sm shadow-sky-500/30 ring-sky-500" : "bg-white text-slate-600 ring-slate-200"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {t(`quickFilters.${label}`)}
          </button>
        );
      })}
    </div>
  );
}
