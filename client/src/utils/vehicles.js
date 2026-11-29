export const vehicleId = (v) => v.id || v._id;
export const vehicleName = (v) => [v.brand, v.model].filter(Boolean).join(" ");
// "oq · 01 A 123 BC"
export const vehicleDetails = (v) =>
  [v.color, (v.plateNumber || v.number || "").toUpperCase()].filter(Boolean).join(" · ");
