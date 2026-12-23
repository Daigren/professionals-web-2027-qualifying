import { fetchSites } from "./api.js";
import { getCurrentUser } from "./auth.js";
import { createLunarCalendar } from "./calendar.js";
import { addDaysISO, toISODate } from "./moon.js";
import { calculateBookingPrice } from "./pricing.js";
import { getBookings, getDrafts, saveDrafts } from "./storage.js";
import {
  closeDialog,
  escapeHtml,
  formatPrice,
  initShell,
  openDialog,
  showToast,
  updateHeaderDraftCount,
} from "./ui.js";

function collectBookedDatesForSite(site) {
  const booked = new Set(Array.isArray(site.booked) ? site.booked : []);
  const bookings = getBookings();
  for (const booking of bookings) {
    if (booking.status === "cancelled") continue;
    for (const item of booking.items || []) {
      if (String(item.siteId) !== String(site.id)) continue;
      for (let i = 0; i < (Number(item.nights) || 0); i += 1) {
        booked.add(addDaysISO(item.checkIn, i));
      }
    }
  }
  return booked;
}

function getMinTomorrowISO() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return toISODate(d);
}

function getMaxYearISO() {
  const d = new Date();
  d.setDate(d.getDate() + 365);
  return toISODate(d);
}

async function init() {
  await initShell();

  const params = new URLSearchParams(window.location.search);
  const siteId = params.get("id");
  if (!siteId) {
    window.location.replace("404.html");
    return;
  }

  let data;
  try {
    data = await fetchSites();
  } catch {
    showToast("Не удалось загрузить данные площадки.", "error");
    return;
  }

  const site = data.sites.find((s) => String(s.id) === String(siteId));
  if (!site) {
    window.location.replace("404.html");
    return;
  }

  const extras = data.extras || {};
  document.title = `${site.title} — Звёздный приют`;

  document.querySelector("[data-crumb-title]").textContent = site.title;
  document.querySelector("[data-site-title]").textContent = site.title;
  document.querySelector("[data-site-region]").textContent = site.region;
  const bortleEl = document.querySelector("[data-site-bortle]");
  bortleEl.textContent = `Шкала Бортля: ${site.bortle}`;
  bortleEl.className = `badge badge--bortle-${site.bortle}`;

  const gallery = document.querySelector("[data-site-gallery]");
  const lightbox = document.getElementById("lightbox-dialog");
  const lightboxImg = document.getElementById("lightbox-image");
  const photos = site.gallery?.length ? site.gallery : [site.image];

  gallery.innerHTML = photos
    .map(
      (src, index) => `
      <button type="button" class="gallery-grid__item" data-photo="${escapeHtml(src)}" aria-label="Открыть фото ${index + 1}: ${escapeHtml(site.title)}">
        <img src="${escapeHtml(src)}" alt="${escapeHtml(site.title)} — фото ${index + 1}" width="800" height="600" ${index > 0 ? 'loading="lazy"' : ""}>
      </button>
    `
    )
    .join("");

  gallery.querySelectorAll("[data-photo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      lightboxImg.src = btn.dataset.photo;
      lightboxImg.alt = `${site.title} — увеличенное фото`;
      openDialog(lightbox, btn);
    });
  });

  document.querySelector("[data-site-description]").textContent = site.description;

  const specs = document.querySelector("[data-site-specs]");
  specs.innerHTML = `
    <tr><th>Координаты</th><td>${site.coordinates.lat.toFixed(4)}° с.ш., ${site.coordinates.lon.toFixed(4)}° в.д.</td></tr>
    <tr><th>Высота над уровнем моря</th><td>${site.altitude} м</td></tr>
    <tr><th>Класс неба (шкала Бортля)</th><td>${site.bortle}</td></tr>
    <tr><th>Среднее число ясных ночей в году</th><td>${site.clear_nights}</td></tr>
    <tr><th>Диапазон температур</th><td>от ${site.temperature_c.min} °C до +${site.temperature_c.max} °C</td></tr>
    <tr><th>Вместимость</th><td>до ${site.capacity} чел.</td></tr>
  `;

  const eqBody = document.querySelector("[data-site-equipment]");
  if (site.telescopes && site.telescopes.length > 0) {
    eqBody.innerHTML = site.telescopes
      .map(
        (t) => `
        <tr>
          <td data-label="Телескоп">${escapeHtml(t.title)}</td>
          <td data-label="Апертура">${t.aperture_mm} мм</td>
          <td data-label="Фокусное расстояние">${t.focal_length_mm} мм</td>
          <td data-label="Аренда">${formatPrice(t.price)}/ночь</td>
        </tr>
      `
      )
      .join("");
  } else {
    eqBody.innerHTML = `
      <tr>
        <td colspan="4" class="muted" data-label="Оборудование">На площадке нет телескопа в аренду — оптику нужно привезти с собой.</td>
      </tr>
    `;
  }

  const renderSeasonList = (panel, items) => {
    const el = document.querySelector(`[data-season="${panel}"]`);
    if (!el) return;
    el.innerHTML = (items || [])
      .map(
        (name) => `
        <li>
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.6 6.7L21.5 9l-5.3 4.5 1.7 6.8L12 16.6 6.1 20.3l1.7-6.8L2.5 9l6.9-.3z"/></svg>
          <span>${escapeHtml(name)}</span>
        </li>
      `
      )
      .join("");
  };
  renderSeasonList("spring", site.seasons?.spring);
  renderSeasonList("summer", site.seasons?.summer);
  renderSeasonList("autumn_winter", site.seasons?.autumn_winter);

  document.querySelector("[data-aside-price]").textContent = formatPrice(site.price);
  const form = document.querySelector("[data-booking-form]");
  const checkInInput = document.getElementById("book-checkin");
  const nightsInput = document.getElementById("book-nights");
  const guestsInput = document.getElementById("book-guests");
  const telescopeCb = document.getElementById("extra-telescope");
  const telescopeLabel = document.querySelector("[data-telescope-label]");
  const guideCb = document.getElementById("extra-guide");
  const transferCb = document.getElementById("extra-transfer");
  const errorBox = document.querySelector("[data-booking-error]");
  const summaryBox = document.querySelector("[data-booking-summary]");

  const minDate = getMinTomorrowISO();
  const maxDate = getMaxYearISO();
  checkInInput.min = minDate;
  checkInInput.max = maxDate;
  guestsInput.max = String(site.capacity);
  document.querySelector("[data-guests-hint]").textContent = `Максимум гостей: ${site.capacity}`;

  if (site.telescope_price != null) {
    telescopeCb.disabled = false;
    telescopeLabel.textContent = `Аренда телескопа (${formatPrice(site.telescope_price)}/ночь)`;
  } else {
    telescopeCb.disabled = true;
    telescopeCb.checked = false;
    telescopeLabel.textContent = "Аренда телескопа (недоступно на этой площадке)";
    telescopeCb.closest(".check")?.classList.add("check--disabled");
  }

  document.querySelector("[data-guide-label]").textContent = `${extras.guide?.title || "Гид-астроном"} (${formatPrice(extras.guide?.price || 0)} за проживание)`;
  document.querySelector("[data-transfer-label]").textContent = `${extras.transfer?.title || "Трансфер"} (${formatPrice(extras.transfer?.price || 0)} за гостя)`;

  const bookedDates = collectBookedDatesForSite(site);

  const calendar = createLunarCalendar(document.querySelector("[data-lunar-calendar]"), {
    bookedDates,
    maxNights: 7,
    onInvalidRange: (msg) => {
      showToast(msg, "error");
      errorBox.textContent = msg;
      errorBox.hidden = false;
    },
    onRangeChange: ({ checkIn, nights }) => {
      errorBox.hidden = true;
      if (checkIn) checkInInput.value = checkIn;
      if (nights) nightsInput.value = String(nights);
      updateSummary();
    },
  });

  function validateForm() {
    const checkIn = checkInInput.value;
    const nights = Number.parseInt(nightsInput.value, 10);
    const guests = Number.parseInt(guestsInput.value, 10);

    if (!checkIn) return "Укажите дату заезда.";
    if (checkIn < minDate) return "Дата заезда должна быть не раньше завтрашнего дня.";
    if (checkIn > maxDate) return "Дата заезда должна быть не позднее чем через 365 дней.";
    if (!Number.isFinite(nights) || nights < 1 || nights > 7) return "Количество ночей должно быть от 1 до 7.";
    if (!Number.isFinite(guests) || guests < 1 || guests > site.capacity) {
      return `Количество гостей должно быть от 1 до ${site.capacity}.`;
    }

    for (let i = 0; i < nights; i += 1) {
      const iso = addDaysISO(checkIn, i);
      if (bookedDates.has(iso)) {
        return `Дата ${iso} уже занята. Выберите другой диапазон.`;
      }
    }
    return null;
  }

  function updateSummary() {
    const checkIn = checkInInput.value;
    const nights = Math.min(7, Math.max(1, Number.parseInt(nightsInput.value, 10) || 1));
    const guests = Math.min(site.capacity, Math.max(1, Number.parseInt(guestsInput.value, 10) || 1));

    const calc = calculateBookingPrice({
      site,
      extras,
      checkIn,
      nights,
      guests,
      includeTelescope: telescopeCb.checked && !telescopeCb.disabled,
      includeGuide: guideCb.checked,
      includeTransfer: transferCb.checked,
    });

    let rows = `
      <div class="booking-summary__row">
        <span>Проживание (${calc.nights} ноч.)</span>
        <span>${formatPrice(calc.baseAccommodation)}</span>
      </div>
    `;

    if (calc.darkSkySurcharge > 0) {
      rows += `
        <div class="booking-summary__row booking-summary__note">
          <span>Надбавка «тёмное небо» (${calc.darkSkyNights} ноч., +15%)</span>
          <span>+${formatPrice(calc.darkSkySurcharge)}</span>
        </div>
      `;
    }

    if (calc.discount > 0) {
      rows += `
        <div class="booking-summary__row booking-summary__discount">
          <span>Скидка за 4+ ночей (−10%)</span>
          <span>−${formatPrice(calc.discount)}</span>
        </div>
      `;
    }

    if (calc.telescopeCost > 0) {
      rows += `
        <div class="booking-summary__row">
          <span>Аренда телескопа</span>
          <span>${formatPrice(calc.telescopeCost)}</span>
        </div>
      `;
    }

    if (calc.guideCost > 0) {
      rows += `
        <div class="booking-summary__row">
          <span>Гид-астроном</span>
          <span>${formatPrice(calc.guideCost)}</span>
        </div>
      `;
    }

    if (calc.transferCost > 0) {
      rows += `
        <div class="booking-summary__row">
          <span>Трансфер (${calc.guests} чел.)</span>
          <span>${formatPrice(calc.transferCost)}</span>
        </div>
      `;
    }

    rows += `
      <div class="booking-summary__row booking-summary__row--total">
        <span>Итого</span>
        <span>${formatPrice(calc.total)}</span>
      </div>
    `;

    summaryBox.innerHTML = rows;
    return calc;
  }

  checkInInput.addEventListener("change", () => {
    const nights = Number.parseInt(nightsInput.value, 10) || 1;
    if (checkInInput.value) {
      calendar.setRange(checkInInput.value, nights, { silent: true });
    }
    errorBox.hidden = true;
    updateSummary();
  });

  nightsInput.addEventListener("input", () => {
    const nights = Number.parseInt(nightsInput.value, 10) || 1;
    if (checkInInput.value && nights >= 1 && nights <= 7) {
      calendar.setRange(checkInInput.value, nights, { silent: true });
    }
    errorBox.hidden = true;
    updateSummary();
  });

  [guestsInput, telescopeCb, guideCb, transferCb].forEach((el) => {
    el.addEventListener("change", () => {
      errorBox.hidden = true;
      updateSummary();
    });
    el.addEventListener("input", updateSummary);
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const user = getCurrentUser();
    if (!user) {
      const returnUrl = `site.html?id=${encodeURIComponent(site.id)}#booking`;
      showToast("Войдите, чтобы добавить площадку в бронь.", "info");
      window.location.href = `login.html?return=${encodeURIComponent(returnUrl)}`;
      return;
    }

    const err = validateForm();
    if (err) {
      errorBox.textContent = err;
      errorBox.hidden = false;
      showToast(err, "error");
      return;
    }

    const calc = updateSummary();
    const drafts = getDrafts();
    const draft = {
      id: `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      userId: user.id,
      siteId: site.id,
      siteTitle: site.title,
      siteRegion: site.region,
      checkIn: checkInInput.value,
      checkOut: addDaysISO(checkInInput.value, calc.nights),
      nights: calc.nights,
      guests: calc.guests,
      includeTelescope: telescopeCb.checked && !telescopeCb.disabled,
      includeGuide: guideCb.checked,
      includeTransfer: transferCb.checked,
      priceBreakdown: calc,
      total: calc.total,
      createdAt: new Date().toISOString(),
    };

    drafts.push(draft);
    saveDrafts(drafts);
    updateHeaderDraftCount();
    showToast(`«${site.title}» добавлена в черновик брони.`, "success");
  });

  let defaultStart = minDate;
  for (let i = 0; i < 60; i += 1) {
    const candidate = addDaysISO(minDate, i);
    if (!bookedDates.has(candidate)) {
      defaultStart = candidate;
      break;
    }
  }
  checkInInput.value = defaultStart;
  nightsInput.value = "1";
  calendar.setRange(defaultStart, 1, { silent: true });
  updateSummary();

  lightbox.querySelector("[data-dialog-close]")?.addEventListener("click", () => closeDialog(lightbox));
}

init();
