import React, { useState, useEffect } from "react";
import {
  ArrowLeft,
  Calendar as CalendarIcon,
  CalendarClock,
  CarFront,
  CircleCheck,
  CircleX,
  Clock,
  History,
  TriangleAlert,
  Loader2,
  Minus,
  Plus,
  Send,
  UserCheck,
  UserRound,
  Users,
  Luggage,
  ChevronRight,
  MapPin,
  Timer,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { getTelegramUserVehicles } from "../api/vehicle.api";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { postTelegramUserAd } from "../api/ad.api";
import { CityInput } from "../components/cityInput.component";
import { samePlace } from "../utils/locations";
import { BottomSheet } from "../components/bottomSheet.component";
import { PriceInput } from "../components/priceInput.component";
import { VehiclePickerSheet } from "../components/vehiclePicker.component";
import { vehicleDetails, vehicleId, vehicleName } from "../utils/vehicles";
import { DatePickerSheet } from "../components/datePicker.component";
import { ExactTimePickerSheet } from "../components/exactTimePicker.component";
import { DurationPickerSheet } from "../components/durationPicker.component";
import { defaultDeparture, earliestDeparture, fromHHMM, toHHMM } from "../utils/calendar";
import { useShortDate } from "../hooks/useShortDate.hook";

// How each outcome is shown. Texts: result.<key>.title / .message in createAd.json
const RESULTS = {
  posted: { tone: "success", icon: CircleCheck, key: "posted" }, // saved right away (sync mode)
  success: { tone: "success", icon: CircleCheck, key: "success" }, // queued, the bot confirms (async mode)
  VEHICLE_NOT_FOUND: { tone: "error", icon: CarFront, key: "errors.VEHICLE_NOT_FOUND" },
  AD_DUPLICATE: { tone: "warning", icon: CalendarClock, key: "errors.AD_DUPLICATE" },
  AD_TOO_CLOSE: { tone: "warning", icon: Clock, key: "errors.AD_TOO_CLOSE" },
  AD_IN_PAST: { tone: "warning", icon: History, key: "errors.AD_IN_PAST" },
  SAME_CITY: { tone: "warning", icon: MapPin, key: "errors.SAME_CITY" },
  INVALID_INPUT: { tone: "warning", icon: TriangleAlert, key: "errors.INVALID_INPUT" },
  unknown: { tone: "error", icon: CircleX, key: "error" },
};

// The server's error code if we have a text for it; a 400 means the form failed validation
function resultForError(error) {
  const code = error.serverCode ?? (error.response?.status === 400 ? "INVALID_INPUT" : null);
  return RESULTS[code] ?? RESULTS.unknown;
}

// A date + time tile that opens its picker sheet
function PickerTile({ icon: Icon, iconClass, label, value, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      className="flex min-w-0 items-center gap-2 rounded-2xl bg-slate-50 px-2.5 py-3 text-left ring-1 ring-slate-100 transition active:scale-[0.98]"
    >
      <Icon className={`h-4 w-4 shrink-0 ${iconClass}`} />
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-medium text-slate-400">{label}</span>
        <span className="block truncate text-xs font-semibold text-slate-900">{value}</span>
      </span>
    </button>
  );
}

function CreateAdPage({ onNavigate }) {
  const { t } = useTranslation("createAd");
  const queryClient = useQueryClient();

  const [role, setRole] = useState("driver");

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  // Starts at 08:00 today, or the next full hour once 08:00 has passed
  const [initial] = useState(defaultDeparture);
  const [date, setDate] = useState(initial.date);
  const [time, setTime] = useState(initial.time);
  const [openPicker, setOpenPicker] = useState(null); // "date" | "time" | "duration" | "vehicle" while a sheet is open
  const [price, setPrice] = useState("");
  const [seats, setSeats] = useState(3);
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [note, setNote] = useState("");

  // How long the trip takes; the app works out the arrival from it
  const [tripMinutes, setTripMinutes] = useState(120);

  const [allowGroupJoin, setAllowGroupJoin] = useState(true);
  const [allowLuggage, setAllowLuggage] = useState(true);
  const [result, setResult] = useState(null); // one of RESULTS while its popup is open

  const incrementSeats = () => seats < 8 && setSeats((prev) => prev + 1);
  const decrementSeats = () => seats > 1 && setSeats((prev) => prev - 1);

  const { data: vehicles, isLoading: isVehiclesLoading } = useQuery({
    queryKey: ["vehicles"],
    queryFn: getTelegramUserVehicles,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 10,
  });

  const { mutate: createAdMutation, isPending: isCreatingAd } = useMutation({
    mutationFn: postTelegramUserAd,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["userAds"] });
      queryClient.invalidateQueries({ queryKey: ["latestAds"] });
    },
  });

  useEffect(() => {
    if (vehicles && vehicles.length > 0 && !selectedVehicleId) {
      setSelectedVehicleId(vehicles[0].id || vehicles[0]._id);
    }
  }, [vehicles]);

  // The server refuses departures that aren't in the future
  const earliest = earliestDeparture();
  const minTime = date === earliest.date ? earliest.time : null;

  const departure = fromHHMM(time);
  const arrival = toHHMM(departure + tripMinutes);
  const arrivesNextDay = departure + tripMinutes >= 1440;
  const tripText = (mins) => {
    const hours = Math.floor(mins / 60);
    const minutes = mins % 60;
    if (hours && minutes) return t("duration.value", { hours, minutes });
    return hours ? t("duration.hours", { hours }) : t("duration.minutes", { minutes });
  };

  const shortDate = useShortDate();

  const handleSelectDate = (newDate) => {
    setDate(newDate);
    // 07:00 picked for tomorrow, then the day changed to today at 10:20: start at the next hour instead
    const first = earliestDeparture();
    if (newDate === first.date && fromHHMM(time) < fromHHMM(first.time)) {
      const suggested = defaultDeparture();
      setTime(suggested.date === newDate ? suggested.time : first.time);
    }
    setOpenPicker(null);
  };

  // A driver without a saved car can't post (vehicleId would be 0)
  const chosenVehicle = vehicles?.find((v) => String(vehicleId(v)) === String(selectedVehicleId));

  // Nothing goes from a city to itself (the server refuses it too: SAME_CITY)
  const sameCity = samePlace(from, to);

  const driverHasNoVehicle =
    role === "driver" && !isVehiclesLoading && !(vehicles?.length > 0);

  const handleSubmit = (e) => {
    e.preventDefault();

    const selectedVehicle = vehicles?.find((v) => String(vehicleId(v)) === String(selectedVehicleId));

    const adData = {
      role,
      from,
      to,
      date,
      time,
      price: Number(price),
      seats,
      note,
      ...(role === "driver"
        ? {
            vehicleId: Number(selectedVehicleId),
            carModel: selectedVehicle
              ? `${selectedVehicle.model} (${selectedVehicle.color})`
              : "",
            allowLuggage,
            estimatedDurationHours: Math.floor(tripMinutes / 60),
            estimatedDurationMinutes: tripMinutes % 60,
            calculatedArrivalTime: arrival,
          }
        : { allowGroupJoin }),
    };

    createAdMutation(adData, {
      onSuccess: (data) => setResult(data.queued === false ? RESULTS.posted : RESULTS.success),
      onError: (error) => {
        if (error.sessionExpired) return; // the session popup is already showing
        console.error("Failed to create ad:", error);
        setResult(resultForError(error));
      },
    });
  };

  return (
    <main className="min-h-screen bg-slate-50 pb-24 text-slate-900">
      <div className="mx-auto w-full max-w-md px-4 pt-5">
        {/* Header */}
        <header className="flex items-center justify-between">
          <button
            type="button"
            aria-label={t("back")}
            onClick={() => onNavigate("home")}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-slate-100 transition active:scale-95"
          >
            <ArrowLeft className="h-5 w-5 text-slate-700" />
          </button>
          <h1 className="text-lg font-bold tracking-tight">{t("title")}</h1>
          <div className="w-11" />
        </header>

        {/* Tab Switcher */}
        <div className="mt-5 flex rounded-2xl bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setRole("driver")}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition-all ${
              role === "driver"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <CarFront className="h-4 w-4" />
            {t("role.driver")}
          </button>
          <button
            type="button"
            onClick={() => setRole("passenger")}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition-all ${
              role === "passenger"
                ? "bg-white text-slate-900 shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            <UserRound className="h-4 w-4" />
            {t("role.passenger")}
          </button>
        </div>

        {/* Form Card */}
        <form onSubmit={handleSubmit} className="mt-4">
          <div className="rounded-3xl bg-white p-5 shadow-lg shadow-slate-200/60 ring-1 ring-slate-100 space-y-4">
            {/* Route */}
            <div className="space-y-3">
              <CityInput
                label={t("route.from")}
                value={from}
                onChange={setFrom}
                placeholder={t("route.fromPlaceholder")}
                iconClass="text-sky-500"
                required
              />
              <CityInput
                label={t("route.to")}
                value={to}
                onChange={setTo}
                placeholder={t("route.toPlaceholder")}
                iconClass="text-rose-500"
                required
              />
              {sameCity && (
                <p role="alert" className="px-1 text-xs font-medium text-rose-500">
                  {t("route.same")}
                </p>
              )}
            </div>

            {/* Date and time: each opens its own sheet */}
            <div className="grid grid-cols-2 gap-2">
              <PickerTile
                icon={CalendarIcon}
                iconClass="text-sky-500"
                label={t("date")}
                value={shortDate(date)}
                onClick={() => setOpenPicker("date")}
              />
              <PickerTile
                icon={Clock}
                iconClass="text-violet-500"
                label={t("time")}
                value={time}
                onClick={() => setOpenPicker("time")}
              />
            </div>

            {/* Driver: how long the trip takes; the app shows when they arrive */}
            {role === "driver" && (
              <button
                type="button"
                onClick={() => setOpenPicker("duration")}
                aria-haspopup="dialog"
                className="flex w-full items-center gap-3 rounded-2xl bg-emerald-50/70 p-3 text-left ring-1 ring-emerald-100/80 transition active:scale-[0.99]"
              >
                <Timer className="h-5 w-5 shrink-0 text-emerald-600" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[10px] font-medium text-emerald-700">{t("duration.title")}</span>
                  <span className="block text-sm font-bold text-emerald-900">{tripText(tripMinutes)}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block text-[10px] font-medium text-emerald-700">{t("arrival.label")}</span>
                  <span className="block text-sm font-bold tabular-nums text-emerald-900">{arrival}</span>
                  {arrivesNextDay && (
                    <span className="block text-[10px] font-medium text-emerald-600">{t("arrival.nextDay")}</span>
                  )}
                </span>
              </button>
            )}

            {/* Seats and price */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="flex items-center justify-between rounded-2xl bg-slate-50 p-2.5 ring-1 ring-slate-100">
                <div className="flex items-center gap-2 pl-1">
                  <Users className="h-4 w-4 shrink-0 text-slate-500" />
                  <div>
                    <p className="text-[10px] font-medium text-slate-400">
                      {role === "driver" ? t("seats.driverLabel") : t("seats.passengerLabel")}
                    </p>
                    <p className="text-xs font-semibold text-slate-900">
                      {role === "driver"
                        ? t("seatCount", { count: seats })
                        : t("peopleCount", { count: seats })}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={decrementSeats}
                    disabled={seats <= 1}
                    aria-label={t("seats.decrease")}
                    className="flex h-7 w-7 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-slate-200 transition active:scale-90 disabled:opacity-40"
                  >
                    <Minus className="h-3.5 w-3.5 text-slate-700" />
                  </button>
                  <span className="w-3 text-center text-xs font-bold">{seats}</span>
                  <button
                    type="button"
                    onClick={incrementSeats}
                    disabled={seats >= 8}
                    aria-label={t("seats.increase")}
                    className="flex h-7 w-7 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-slate-200 transition active:scale-90 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5 text-slate-700" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-100">
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-slate-400">
                    {role === "driver" ? t("price.driverLabel") : t("price.passengerLabel")}
                  </p>
                  <PriceInput
                    required
                    value={price}
                    onChange={setPrice}
                    aria-label={role === "driver" ? t("price.driverLabel") : t("price.passengerLabel")}
                    placeholder={t("price.placeholder")}
                    className="w-full bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:text-slate-400"
                  />
                </div>
                <span className="text-xs font-bold text-slate-400">{t("price.currency")}</span>
              </div>
            </div>

            {/* Driver: their car, chosen in a sheet */}
            {role === "driver" &&
              (isVehiclesLoading ? (
                <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-100">
                  <CarFront className="h-5 w-5 shrink-0 text-slate-500" />
                  <div className="flex items-center gap-2 py-1 text-xs font-medium text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin text-sky-500" />
                    <span>{t("vehicle.loading")}</span>
                  </div>
                </div>
              ) : chosenVehicle ? (
                <button
                  type="button"
                  onClick={() => setOpenPicker("vehicle")}
                  aria-haspopup="dialog"
                  className="flex w-full items-center gap-3 rounded-2xl bg-slate-50 p-3 text-left ring-1 ring-slate-100 transition active:scale-[0.99]"
                >
                  <CarFront className="h-5 w-5 shrink-0 text-slate-500" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] font-medium text-slate-400">{t("vehicle.label")}</span>
                    <span className="block truncate text-sm font-semibold text-slate-900">{vehicleName(chosenVehicle)}</span>
                    <span className="block truncate text-[11px] font-medium text-slate-400">{vehicleDetails(chosenVehicle)}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate?.("profile")}
                  className="flex w-full items-center gap-3 rounded-2xl bg-rose-50/60 p-3 text-left ring-1 ring-rose-100 transition active:scale-[0.99]"
                >
                  <CarFront className="h-5 w-5 shrink-0 text-rose-500" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-rose-500">{t("vehicle.none")}</span>
                    <span className="block text-[11px] font-medium text-slate-500">{t("vehicle.addInProfile")}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                </button>
              ))}

            {/* Driver: luggage */}
            {role === "driver" && (
              <div className="rounded-2xl bg-sky-50/60 p-3.5 ring-1 ring-sky-100">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500 text-white">
                      <Luggage className="h-4 w-4" />
                    </div>
                    <p className="text-xs font-bold text-slate-900">{t("luggage.title")}</p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={allowLuggage}
                    aria-label={t("luggage.title")}
                    onClick={() => setAllowLuggage(!allowLuggage)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      allowLuggage ? "bg-sky-500" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        allowLuggage ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                <p className="mt-2 text-[11px] leading-4 text-slate-500">
                  {allowLuggage ? t("luggage.yes") : t("luggage.no")}
                </p>
              </div>
            )}

            {/* Passenger: group join */}
            {role === "passenger" && (
              <div className="rounded-2xl bg-sky-50/60 p-3.5 ring-1 ring-sky-100">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-500 text-white">
                      <UserCheck className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-900">{t("group.title")}</p>
                      <p className="text-[10px] text-slate-500">{t("group.subtitle")}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={allowGroupJoin}
                    aria-label={t("group.title")}
                    onClick={() => setAllowGroupJoin(!allowGroupJoin)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      allowGroupJoin ? "bg-sky-500" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        allowGroupJoin ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>

                <p className="mt-2 text-[11px] leading-4 text-slate-500">
                  {allowGroupJoin ? t("group.yes") : t("group.no")}
                </p>
              </div>
            )}

            {/* Note */}
            <div className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-100">
              <p className="text-[11px] font-medium text-slate-400">{t("note.label")}</p>
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t("note.placeholder")}
                className="mt-1 w-full bg-transparent text-xs font-medium text-slate-900 outline-none placeholder:text-slate-400 resize-none"
              />
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={isCreatingAd || (role === "driver" && isVehiclesLoading) || driverHasNoVehicle || sameCity}
              className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {isCreatingAd ? t("submit.pending") : t("submit.idle")}
            </button>
          </div>
        </form>
      </div>

      {openPicker === "vehicle" && (
        <VehiclePickerSheet
          vehicles={vehicles}
          value={selectedVehicleId}
          onSelect={(id) => {
            setSelectedVehicleId(id);
            setOpenPicker(null);
          }}
          onAddNew={() => onNavigate?.("profile")}
          onClose={() => setOpenPicker(null)}
        />
      )}
      {openPicker === "date" && (
        <DatePickerSheet
          value={date}
          min={earliest.date}
          onSelect={handleSelectDate}
          onClose={() => setOpenPicker(null)}
        />
      )}
      {openPicker === "time" && (
        <ExactTimePickerSheet
          title={t("time")}
          value={time}
          min={minTime}
          onSelect={(newTime) => {
            setTime(newTime); // the trip length stays, so the arrival moves along
            setOpenPicker(null);
          }}
          onClose={() => setOpenPicker(null)}
        />
      )}
      {openPicker === "duration" && (
        <DurationPickerSheet
          value={tripMinutes}
          departure={time}
          onSelect={(minutes) => {
            setTripMinutes(minutes);
            setOpenPicker(null);
          }}
          onClose={() => setOpenPicker(null)}
        />
      )}

      {result && (
        <BottomSheet
          tone={result.tone}
          icon={result.icon}
          title={t(`result.${result.key}.title`)}
          message={t(`result.${result.key}.message`)}
          actionLabel={t("result.ok")}
          onClose={() => setResult(null)}
        />
      )}
    </main>
  );
}

export default CreateAdPage;