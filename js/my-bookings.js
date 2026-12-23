import { requireAuth } from "./auth.js";
import { parseISODate, toISODate } from "./moon.js";
import { getBookings, saveBookings } from "./storage.js";
import {
  closeDialog,
  escapeHtml,
  formatDateRu,
  formatPrice,
  getStatusMeta,
  initShell,
  openDialog,
  showToast,
} from "./ui.js";

function applyAutoTransitions(bookings) {
  const todayISO = toISODate(new Date());
  let changed = false;

  for (const booking of bookings) {
    const items = booking.items || [];
    if (!items.length) continue;
    const minCheckIn = items.reduce((min, i) => (i.checkIn < min ? i.checkIn : min), items[0].checkIn);
    const maxCheckOut = items.reduce((max, i) => (i.checkOut > max ? i.checkOut : max), items[0].checkOut);

    if (booking.status === "confirmed" && maxCheckOut < todayISO) {
      booking.status = "completed";
      changed = true;
    } else if (booking.status === "pending" && minCheckIn < todayISO) {
      booking.status = "cancelled";
      booking.cancelReason = "Истёк срок подтверждения";
      changed = true;
    }
  }

  if (changed) saveBookings(bookings);
  return bookings;
}

function hoursUntilCheckIn(booking) {
  const items = booking.items || [];
  if (!items.length) return 0;
  const minCheckIn = items.reduce((min, i) => (i.checkIn < min ? i.checkIn : min), items[0].checkIn);
  const start = parseISODate(minCheckIn);
  return (start.getTime() - Date.now()) / 3600000;
}

function formatRange(booking) {
  const items = booking.items || [];
  if (!items.length) return "—";
  const minCheckIn = items.reduce((min, i) => (i.checkIn < min ? i.checkIn : min), items[0].checkIn);
  const maxCheckOut = items.reduce((max, i) => (i.checkOut > max ? i.checkOut : max), items[0].checkOut);
  return `${formatDateRu(minCheckIn)} — ${formatDateRu(maxCheckOut)}`;
}

async function init() {
  await initShell();
  const user = await requireAuth();
  if (!user) return;

  const listEl = document.querySelector("[data-bookings-list]");
  const emptyEl = document.querySelector("[data-bookings-empty]");
  const filterButtons = document.querySelectorAll("[data-status-filter]");

  const detailsDialog = document.getElementById("booking-details-dialog");
  const detailsBody = document.querySelector("[data-details-body]");
  const payBtn = document.querySelector("[data-action-pay]");
  const openCancelBtn = document.querySelector("[data-action-open-cancel]");

  const cancelDialog = document.getElementById("cancel-booking-dialog");
  const cancelForm = document.querySelector("[data-cancel-form]");
  const cancelReasonInput = document.getElementById("cancel-reason");
  const cancelReasonError = document.getElementById("cancel-reason-error");

  let activeFilter = "all";
  let selectedBookingId = null;

  function loadUserBookings() {
    const all = applyAutoTransitions(getBookings());
    return all.filter((b) => String(b.userId) === String(user.id));
  }

  function renderList() {
    const userBookings = loadUserBookings();
    const filtered = activeFilter === "all"
      ? userBookings
      : userBookings.filter((b) => b.status === activeFilter);

    if (!filtered.length) {
      listEl.innerHTML = "";
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    listEl.innerHTML = filtered
      .map((b) => {
        const meta = getStatusMeta(b.status);
        const titles = (b.items || []).map((i) => i.siteTitle).join(", ");
        return `
          <article class="booking-item">
            <div class="booking-item__top">
              <div>
                <h2 class="booking-item__title">
                  <span class="mono">${escapeHtml(b.number)}</span> · ${escapeHtml(titles || "Площадка")}
                </h2>
                <p class="booking-item__meta">${escapeHtml(formatRange(b))}</p>
              </div>
              <span class="badge ${meta.className}">${escapeHtml(meta.label)}</span>
            </div>
            <div class="booking-item__footer">
              <span class="booking-item__price">${formatPrice(b.total)}</span>
              <button type="button" class="btn btn--secondary btn--sm" data-open-details="${escapeHtml(b.id)}">Детали</button>
            </div>
          </article>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-open-details]").forEach((btn) => {
      btn.addEventListener("click", () => openDetails(btn.dataset.openDetails, btn));
    });
  }

  function openDetails(bookingId, trigger) {
    const booking = loadUserBookings().find((b) => b.id === bookingId);
    if (!booking) return;
    selectedBookingId = bookingId;

    const meta = getStatusMeta(booking.status);
    const hoursLeft = hoursUntilCheckIn(booking);
    const canPay = booking.status === "pending";
    const canCancelStatus = booking.status === "pending" || booking.status === "confirmed";
    const canCancelTime = hoursLeft >= 48;

    const itemsHtml = (booking.items || [])
      .map((i) => {
        const extras = [];
        if (i.includeTelescope) extras.push("телескоп");
        if (i.includeGuide) extras.push("гид-астроном");
        if (i.includeTransfer) extras.push("трансфер");
        return `
          <li style="margin-bottom:0.5rem;">
            <strong>${escapeHtml(i.siteTitle)}</strong><br>
            <span class="muted">${escapeHtml(formatDateRu(i.checkIn))} — ${escapeHtml(formatDateRu(i.checkOut))} · ${i.nights} ноч. · ${i.guests} гост.</span><br>
            <span class="muted">Услуги: ${escapeHtml(extras.length ? extras.join(", ") : "без доп. услуг")}</span> — <strong>${formatPrice(i.total)}</strong>
          </li>
        `;
      })
      .join("");

    detailsBody.innerHTML = `
      <div class="stack stack--sm">
        <div class="row row--between">
          <strong class="mono">${escapeHtml(booking.number)}</strong>
          <span class="badge ${meta.className}">${escapeHtml(meta.label)}</span>
        </div>
        <p class="muted" style="margin:0;">Даты: ${escapeHtml(formatRange(booking))}</p>
        <ul style="margin:0.5rem 0;padding-left:1.25rem;">${itemsHtml}</ul>
        ${booking.comment ? `<p><strong>Комментарий:</strong> ${escapeHtml(booking.comment)}</p>` : ""}
        ${booking.status === "cancelled" && booking.cancelReason ? `<p class="form-alert"><strong>Причина отмены:</strong> ${escapeHtml(booking.cancelReason)}</p>` : ""}
        <p style="font-size:1.125rem;font-weight:700;color:var(--color-ink);margin:0;">Итого: ${formatPrice(booking.total)}</p>
      </div>
    `;

    payBtn.disabled = !canPay;
    payBtn.title = canPay ? "Имитация оплаты брони" : "Оплата доступна только в статусе «Ожидает подтверждения»";

    openCancelBtn.disabled = !(canCancelStatus && canCancelTime);
    if (!canCancelStatus) {
      openCancelBtn.title = "Бронь в этом статусе нельзя отменить";
    } else if (!canCancelTime) {
      openCancelBtn.title = "Отмена доступна не позднее чем за 48 часов до заезда";
    } else {
      openCancelBtn.title = "Отменить бронирование";
    }

    openDialog(detailsDialog, trigger);
  }

  payBtn.addEventListener("click", () => {
    const all = getBookings();
    const target = all.find((b) => b.id === selectedBookingId);
    if (!target || target.status !== "pending") return;

    target.status = "confirmed";
    saveBookings(all);
    closeDialog(detailsDialog);
    renderList();
    showToast(`Бронь ${target.number} оплачена и подтверждена.`, "success");
  });

  openCancelBtn.addEventListener("click", () => {
    if (openCancelBtn.disabled) return;
    cancelReasonInput.value = "";
    cancelReasonInput.removeAttribute("aria-invalid");
    cancelReasonError.textContent = "";
    closeDialog(detailsDialog);
    openDialog(cancelDialog);
  });

  cancelForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const reason = cancelReasonInput.value.trim();
    if (reason.length < 5) {
      cancelReasonInput.setAttribute("aria-invalid", "true");
      cancelReasonError.textContent = "Укажите причину отмены (не менее 5 символов).";
      return;
    }

    const all = getBookings();
    const target = all.find((b) => b.id === selectedBookingId);
    if (!target) return;

    target.status = "cancelled";
    target.cancelReason = reason;
    saveBookings(all);
    closeDialog(cancelDialog);
    renderList();
    showToast(`Бронь ${target.number} отменена.`, "info");
  });

  filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeFilter = btn.dataset.statusFilter;
      filterButtons.forEach((b) => {
        const isActive = b === btn;
        b.setAttribute("aria-pressed", String(isActive));
        b.classList.toggle("is-active", isActive);
      });
      renderList();
    });
  });

  renderList();
}

init();
