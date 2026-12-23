import { addDaysISO, getMoonInfo } from "./moon.js";

export function calculateBookingPrice({
  site,
  extras,
  checkIn,
  nights,
  guests,
  includeTelescope = false,
  includeGuide = false,
  includeTransfer = false,
}) {
  const safeNights = Math.max(0, Number.parseInt(nights, 10) || 0);
  const safeGuests = Math.max(1, Number.parseInt(guests, 10) || 1);
  const nightPrice = Number(site?.price) || 0;

  let baseAccommodation = 0;
  let darkSkyNights = 0;
  let darkSkySurcharge = 0;

  for (let i = 0; i < safeNights; i += 1) {
    const dateISO = checkIn ? addDaysISO(checkIn, i) : null;
    const isDark = dateISO ? getMoonInfo(dateISO).isNewMoon : false;
    baseAccommodation += nightPrice;
    if (isDark) {
      darkSkyNights += 1;
      darkSkySurcharge += nightPrice * 0.15;
    }
  }

  const accommodationWithSurcharge = baseAccommodation + darkSkySurcharge;
  const discount = safeNights >= 4 ? accommodationWithSurcharge * 0.1 : 0;
  const accommodationTotal = accommodationWithSurcharge - discount;

  const telescopeAvailable = site?.telescope_price != null && Number(site.telescope_price) > 0;
  const telescopeCost =
    includeTelescope && telescopeAvailable ? Number(site.telescope_price) * safeNights : 0;

  const guidePrice = Number(extras?.guide?.price) || 0;
  const guideCost = includeGuide ? guidePrice : 0;

  const transferUnit = Number(extras?.transfer?.price) || 0;
  const transferCost = includeTransfer ? transferUnit * safeGuests : 0;

  const total = Math.round(accommodationTotal + telescopeCost + guideCost + transferCost);

  return {
    nights: safeNights,
    guests: safeGuests,
    baseAccommodation: Math.round(baseAccommodation),
    darkSkyNights,
    darkSkySurcharge: Math.round(darkSkySurcharge),
    discount: Math.round(discount),
    accommodationTotal: Math.round(accommodationTotal),
    telescopeCost: Math.round(telescopeCost),
    guideCost: Math.round(guideCost),
    transferCost: Math.round(transferCost),
    total,
  };
}
