import { fetchSites } from "./api.js";
import { requireAuth } from "./auth.js";
import { addDaysISO } from "./moon.js";
import { generateBookingNumber, getBookings, getDrafts, saveBookings, saveDrafts } from "./storage.js";
import {
  closeDialog,
  escapeHtml,
  formatDateRu,
  formatPrice,
  initShell,
  openDialog,
  showToast,
  updateHeaderDraftCount,
} from "./ui.js";

function formatExtras(item) {
  const list = [];
  if (item.includeTelescope) list.push("телескоп");
  if (item.includeGuide) list.push("гид-астроном");
  if (item.includeTransfer) list.push("трансфер");
  return list.length ? list.join(", ") : "без доп. услуг";
}

function findDateConflicts(draftItems, sites) {
  const existingBookings = getBookings();
  const occupied = new Map();

  for (const site of sites) {
    const set = new Set(Array.isArray(site.booked) ? site.booked : []);
    occupied.set(String(site.id), set);
  }

  for (const booking of existingBookings) {
    if (booking.status === "cancelled") continue;
    for (const item of booking.items || []) {
      const key = String(item.siteId);
      if (!occupied.has(key)) occupied.set(key, new Set());
      const set = occupied.get(key);
      for (let i = 0; i < (Number(item.nights) || 0); i += 1) {
        set.add(addDaysISO(item.checkIn, i));
      }
    }
  }

  const conflicts = [];
  for (const draft of draftItems) {
    const set = occupied.get(String(draft.siteId)) || new Set();
    for (let i = 0; i < (Number(draft.nights) || 0); i += 1) {
      const iso = addDaysISO(draft.checkIn, i);
      if (set.has(iso)) {
        conflicts.push(`«${draft.siteTitle}» — дата ${formatDateRu(iso)} уже занята`);
        break;
      }
    }
  }
  return conflicts;
}

async function init() {
  await initShell();
  const user = await requireAuth();
  if (!user) return;

  const listEl = document.querySelector("[data-drafts-list]");
  const emptyEl = document.querySelector("[data-drafts-empty]");
  const layoutEl = document.querySelector("[data-booking-layout]");
  const totalEl = document.querySelector("[data-checkout-total]");
  const phoneInput = document.getElementById("checkout-phone");
  const commentInput = document.getElementById("checkout-comment");
  const checkoutForm = document.querySelector("[data-checkout-form]");
  const conflictBox = document.querySelector("[data-conflict-error]");

  const confirmDialog = document.getElementById("confirm-booking-dialog");
  const confirmBody = document.querySelector("[data-confirm-body]");
  const confirmBtn = document.querySelector("[data-confirm-submit]");
  const resultBox = document.querySelector("[data-booking-result]");

  phoneInput.value = user.phone || "";

  let sites = [];
  try {
    const data = await fetchSites();
    sites = data.sites;
  } catch {
    showToast("Не удалось загрузить данные площадок для проверки дат.", "error");
  }

  function getUserDrafts() {
    return getDrafts().filter((d) => String(d.userId) === String(user.id));
  }

  function renderDrafts() {
    const items = getUserDrafts();
    updateHeaderDraftCount();

    if (!items.length) {
      layoutEl.hidden = true;
      emptyEl.hidden = false;
      return;
    }

    layoutEl.hidden = false;
    emptyEl.hidden = true;

    const total = items.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
    totalEl.textContent = formatPrice(total);

    listEl.innerHTML = items
      .map(
        (item) => `
        <article class="draft-card">
          <div class="draft-card__top">
            <div>
              <h2 class="draft-card__title">${escapeHtml(item.siteTitle)}</h2>
              <p class="draft-card__meta">
                ${escapeHtml(formatDateRu(item.checkIn))} — ${escapeHtml(formatDateRu(item.checkOut))}
                · ${item.nights} ноч. · ${item.guests} гост.
              </p>
            </div>
            <button type="button" class="btn btn--danger btn--sm" data-remove-draft="${escapeHtml(item.id)}">Удалить</button>
          </div>
          <p class="muted" style="margin:0;font-size:0.875rem;">Доп. услуги: ${escapeHtml(formatExtras(item))}</p>
          <div class="draft-card__footer">
            <span class="muted">Стоимость позиции</span>
            <span class="draft-card__price">${formatPrice(item.total)}</span>
          </div>
        </article>
      `
      )
      .join("");

    listEl.querySelectorAll("[data-remove-draft]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.removeDraft;
        const next = getDrafts().filter((d) => d.id !== id);
        saveDrafts(next);
        renderDrafts();
        showToast("Черновик удалён.", "info");
      });
    });
  }

  checkoutForm.addEventListener("submit", (e) => {
    e.preventDefault();
    conflictBox.hidden = true;

    const items = getUserDrafts();
    if (!items.length) return;

    const conflicts = findDateConflicts(items, sites);
    if (conflicts.length) {
      conflictBox.textContent = `Конфликт дат: ${conflicts.join("; ")}. Удалите занятую позицию и выберите другие даты.`;
      conflictBox.hidden = false;
      showToast("Некоторые даты уже заняты.", "error");
      return;
    }

    const total = items.reduce((sum, item) => sum + (Number(item.total) || 0), 0);
    confirmBody.innerHTML = `
      <div class="stack stack--sm">
        <p>Проверьте состав бронирования перед подтверждением:</p>
        <ul style="margin:0;padding-left:1.25rem;">
          ${items
            .map(
              (item) => `<li><strong>${escapeHtml(item.siteTitle)}</strong> (${escapeHtml(formatDateRu(item.checkIn))} — ${escapeHtml(formatDateRu(item.checkOut))}) — ${formatPrice(item.total)}</li>`
            )
            .join("")}
        </ul>
        <p class="muted" style="margin-top:0.5rem;">Телефон: ${escapeHtml(phoneInput.value.trim() || "не указан")}</p>
        <p style="font-size:1.125rem;font-weight:700;color:var(--color-ink);margin:0;">Итого к оплате: ${formatPrice(total)}</p>
      </div>
    `;
    confirmBtn.hidden = false;
    resultBox.hidden = true;
    openDialog(confirmDialog);
  });

  confirmBtn.addEventListener("click", () => {
    const items = getUserDrafts();
    if (!items.length) {
      closeDialog(confirmDialog);
      return;
    }

    const conflicts = findDateConflicts(items, sites);
    if (conflicts.length) {
      closeDialog(confirmDialog);
      conflictBox.textContent = `Конфликт дат: ${conflicts.join("; ")}. Бронь не создана.`;
      conflictBox.hidden = false;
      showToast("Обнаружен конфликт дат. Бронь не создана.", "error");
      return;
    }

    const bookings = getBookings();
    const number = generateBookingNumber(bookings);
    const total = items.reduce((sum, item) => sum + (Number(item.total) || 0), 0);

    const newBooking = {
      id: `bk_${Date.now()}`,
      number,
      userId: user.id,
      phone: phoneInput.value.trim(),
      comment: commentInput.value.trim(),
      status: "pending",
      cancelReason: "",
      items,
      total,
      createdAt: new Date().toISOString(),
    };

    bookings.unshift(newBooking);
    saveBookings(bookings);

    const remainingDrafts = getDrafts().filter((d) => String(d.userId) !== String(user.id));
    saveDrafts(remainingDrafts);

    confirmBtn.hidden = true;
    resultBox.innerHTML = `
      <div class="form-alert form-alert--success">
        <strong>Бронь оформлена!</strong><br>
        Номер: <strong class="mono">${escapeHtml(number)}</strong><br>
        Статус: <strong>Ожидает подтверждения</strong><br>
        <a href="my-bookings.html">Перейти в «Мои брони»</a>
      </div>
    `;
    resultBox.hidden = false;

    renderDrafts();
    showToast(`Бронь ${number} создана со статусом «Ожидает подтверждения».`, "success");
  });

  renderDrafts();
}

init();
