import { addDaysISO, createMoonSvg, diffDaysISO, getMoonInfo, toISODate } from "./moon.js";

const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

export function createLunarCalendar(container, options = {}) {
  const {
    bookedDates = new Set(),
    onRangeChange = () => {},
    onInvalidRange = () => {},
    maxNights = 7,
  } = options;

  const today = new Date();
  const todayISO = toISODate(today);
  const minMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const maxMonth = new Date(today.getFullYear(), today.getMonth() + 12, 1);

  let viewYear = minMonth.getFullYear();
  let viewMonth = minMonth.getMonth();
  let checkIn = null;
  let nights = 0;

  function isUnavailable(iso) {
    return iso <= todayISO || bookedDates.has(iso);
  }

  function hasUnavailableInRange(startISO, nightCount) {
    for (let i = 0; i < nightCount; i += 1) {
      if (isUnavailable(addDaysISO(startISO, i))) {
        return true;
      }
    }
    return false;
  }

  function setRange(startISO, nightCount, { silent = false } = {}) {
    if (!startISO || !nightCount) {
      checkIn = null;
      nights = 0;
      render();
      if (!silent) onRangeChange({ checkIn: null, nights: 0 });
      return true;
    }

    const clampedNights = Math.min(maxNights, Math.max(1, nightCount));
    if (hasUnavailableInRange(startISO, clampedNights)) {
      checkIn = null;
      nights = 0;
      render();
      onInvalidRange("Выбранный диапазон включает занятую или прошедшую ночь.");
      if (!silent) onRangeChange({ checkIn: null, nights: 0 });
      return false;
    }

    checkIn = startISO;
    nights = clampedNights;
    const d = new Date(startISO);
    if (!Number.isNaN(d.getTime())) {
      const target = new Date(d.getFullYear(), d.getMonth(), 1);
      if (target >= minMonth && target <= maxMonth) {
        viewYear = target.getFullYear();
        viewMonth = target.getMonth();
      }
    }
    render();
    if (!silent) onRangeChange({ checkIn, nights });
    return true;
  }

  function handleDayClick(iso) {
    if (isUnavailable(iso)) return;

    if (!checkIn || nights > 0) {
      checkIn = iso;
      nights = 0;
      render();
      onRangeChange({ checkIn, nights: 1, partial: true });
      return;
    }

    if (iso === checkIn) {
      setRange(checkIn, 1);
      return;
    }

    if (iso < checkIn) {
      checkIn = iso;
      nights = 0;
      render();
      onRangeChange({ checkIn, nights: 1, partial: true });
      return;
    }

    const selectedNights = diffDaysISO(checkIn, iso);
    if (selectedNights > maxNights) {
      onInvalidRange(`Можно выбрать не более ${maxNights} ночей подряд.`);
      return;
    }

    setRange(checkIn, selectedNights);
  }

  function render() {
    const viewDate = new Date(viewYear, viewMonth, 1);
    const monthTitle = viewDate.toLocaleDateString("ru-RU", { month: "long", year: "numeric" });
    const canPrev = viewDate > minMonth;
    const canNext = viewDate < maxMonth;

    const firstWeekday = (viewDate.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    const checkOutISO = checkIn && nights > 0 ? addDaysISO(checkIn, nights) : null;

    let cellsHtml = "";
    for (let i = 0; i < firstWeekday; i += 1) {
      cellsHtml += `<span class="cal-day cal-day--empty" aria-hidden="true"></span>`;
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const moon = getMoonInfo(iso);
      const isPast = iso <= todayISO;
      const isBooked = bookedDates.has(iso);
      const isToday = iso === todayISO;
      const isSelected = iso === checkIn || (checkOutISO && iso === checkOutISO);
      const isInRange =
        checkIn && checkOutISO && iso > checkIn && iso < checkOutISO;

      const classes = ["cal-day"];
      if (isToday) classes.push("cal-day--today");
      if (isPast) classes.push("cal-day--past");
      if (isBooked) classes.push("cal-day--booked");
      if (moon.isNewMoon && !isPast && !isBooked) classes.push("cal-day--new-moon");
      if (isInRange) classes.push("cal-day--in-range");
      if (isSelected) classes.push("cal-day--selected");

      const statusText = isBooked ? "занято" : isPast ? "недоступно" : "свободно";
      const label = `${day} ${viewDate.toLocaleDateString("ru-RU", { month: "long" })}, ${moon.phaseName}, освещённость Луны ${moon.percent}%, ${statusText}`;

      cellsHtml += `
        <button
          type="button"
          class="${classes.join(" ")}"
          data-date="${iso}"
          title="${moon.phaseName}: ${moon.percent}% Луны (${statusText})"
          aria-label="${label}"
          ${isSelected ? 'aria-pressed="true"' : 'aria-pressed="false"'}
          ${isPast || isBooked ? "disabled" : ""}
        >
          <span class="cal-day__num">${day}</span>
          ${createMoonSvg(moon.illumination, moon.age, 14)}
        </button>
      `;
    }

    container.innerHTML = `
      <div class="calendar__header">
        <button type="button" class="btn btn--secondary btn--sm" data-cal-prev aria-label="Предыдущий месяц" ${canPrev ? "" : "disabled"}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
        </button>
        <h3 class="calendar__title">${monthTitle}</h3>
        <button type="button" class="btn btn--secondary btn--sm" data-cal-next aria-label="Следующий месяц" ${canNext ? "" : "disabled"}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>
        </button>
      </div>
      <div class="calendar__weekdays" aria-hidden="true">
        ${WEEKDAYS.map((d) => `<span>${d}</span>`).join("")}
      </div>
      <div class="calendar__grid" role="grid" aria-label="Календарь доступности">
        ${cellsHtml}
      </div>
      <div class="calendar__legend">
        <span class="legend-item"><span class="legend-swatch legend-swatch--new-moon"></span>Новолуние (≤10%, +15%)</span>
        <span class="legend-item"><span class="legend-swatch legend-swatch--selected"></span>Выбранные даты</span>
        <span class="legend-item"><span class="legend-swatch legend-swatch--booked"></span>Занято</span>
      </div>
    `;

    container.querySelector("[data-cal-prev]")?.addEventListener("click", () => {
      const prev = new Date(viewYear, viewMonth - 1, 1);
      if (prev >= minMonth) {
        viewYear = prev.getFullYear();
        viewMonth = prev.getMonth();
        render();
      }
    });

    container.querySelector("[data-cal-next]")?.addEventListener("click", () => {
      const next = new Date(viewYear, viewMonth + 1, 1);
      if (next <= maxMonth) {
        viewYear = next.getFullYear();
        viewMonth = next.getMonth();
        render();
      }
    });

    container.querySelectorAll("[data-date]").forEach((btn) => {
      btn.addEventListener("click", () => handleDayClick(btn.dataset.date));
    });
  }

  render();

  return {
    setRange,
    getRange: () => ({ checkIn, nights }),
    setBookedDates: (nextBooked) => {
      bookedDates.clear();
      for (const d of nextBooked) bookedDates.add(d);
      render();
    },
  };
}
