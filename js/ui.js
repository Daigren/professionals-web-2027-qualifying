import { ensureUsersLoaded, getCurrentUser, logout } from "./auth.js";
import { parseISODate } from "./moon.js";
import { getDrafts } from "./storage.js";

const TYPE_LABELS = {
  mountain: "Горная",
  steppe: "Степная",
  forest: "Лесная",
  coast: "Побережье",
};

const STATUS_META = {
  pending: { label: "Ожидает подтверждения", className: "badge--pending" },
  confirmed: { label: "Подтверждена", className: "badge--confirmed" },
  cancelled: { label: "Отменена", className: "badge--cancelled" },
  completed: { label: "Завершена", className: "badge--completed" },
};

export function getTypeLabel(type) {
  return TYPE_LABELS[type] || type;
}

export function getStatusMeta(status) {
  return STATUS_META[status] || STATUS_META.pending;
}

export function formatPrice(amount) {
  const num = Math.round(Number(amount) || 0);
  return `${new Intl.NumberFormat("ru-RU").format(num)} ₽`;
}

export function formatDateRu(iso, options = { day: "numeric", month: "long", year: "numeric" }) {
  if (!iso) return "—";
  const d = parseISODate(iso);
  return d.toLocaleDateString("ru-RU", options);
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function ensureToastContainer() {
  let container = document.querySelector(".toast-container");
  if (!container) {
    container = document.createElement("div");
    container.className = "toast-container";
    container.setAttribute("aria-live", "polite");
    container.setAttribute("aria-atomic", "false");
    document.body.appendChild(container);
  }
  return container;
}

function getToastIcon(type) {
  if (type === "success") {
    return `<svg class="toast__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>`;
  }
  if (type === "error") {
    return `<svg class="toast__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m15 9-6 6M9 9l6 6"/></svg>`;
  }
  return `<svg class="toast__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>`;
}

export function showToast(message, type = "info", durationMs = 4000) {
  const container = ensureToastContainer();
  const el = document.createElement("div");
  el.className = `toast toast--${type}`;
  el.setAttribute("role", type === "error" ? "alert" : "status");
  el.innerHTML = `${getToastIcon(type)}<span class="toast__text">${escapeHtml(message)}</span>`;
  container.appendChild(el);

  window.setTimeout(() => {
    el.remove();
  }, durationMs);
}

function getUserDraftCount(user) {
  if (!user) return 0;
  return getDrafts().filter((d) => String(d.userId) === String(user.id)).length;
}

export function updateHeaderDraftCount() {
  const user = getCurrentUser();
  const count = getUserDraftCount(user);
  document.querySelectorAll("[data-draft-count]").forEach((badge) => {
    badge.textContent = String(count);
    badge.classList.toggle("header-bookings__count--zero", count === 0);
  });
}

function getCurrentPage() {
  const part = window.location.pathname.split("/").pop();
  return part || "index.html";
}

export function renderHeader(root = document.querySelector("[data-site-header]")) {
  if (!root) return;
  const user = getCurrentUser();
  const current = getCurrentPage();
  const draftCount = getUserDraftCount(user);
  const bookingsHref = user ? "booking.html" : "login.html";

  const authHtml = user
    ? `
      <a class="header-bookings" href="${bookingsHref}" aria-label="Мои брони и черновики">
        <svg class="header-bookings__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <rect x="3" y="4" width="18" height="17" rx="2"/>
          <path d="M16 2v4M8 2v4M3 10h18"/>
        </svg>
        <span>Мои брони</span>
        <span class="header-bookings__count ${draftCount === 0 ? "header-bookings__count--zero" : ""}" data-draft-count>${draftCount}</span>
      </a>
      <div class="header-user">
        <a class="header-user__name" href="my-bookings.html" title="Перейти в мои брони">${escapeHtml(user.name)}</a>
        <button type="button" class="btn btn--secondary btn--sm" data-logout-btn>Выйти</button>
      </div>
    `
    : `
      <a class="header-bookings" href="my-bookings.html" aria-label="Мои брони">
        <svg class="header-bookings__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <rect x="3" y="4" width="18" height="17" rx="2"/>
          <path d="M16 2v4M8 2v4M3 10h18"/>
        </svg>
        <span>Мои брони</span>
        <span class="header-bookings__count header-bookings__count--zero" data-draft-count>0</span>
      </a>
      <a class="btn btn--ghost btn--sm" href="login.html">Войти</a>
      <a class="btn btn--primary btn--sm" href="registration.html">Регистрация</a>
    `;

  root.innerHTML = `
    <div class="container site-header__inner">
      <a class="brand" href="index.html">
        <img class="brand__logo" src="media/images/Mylogo.svg" alt="Звёздный приют" width="34" height="34">
        <span class="brand__text">
          <span class="brand__name">Звёздный приют</span>
          <span class="brand__tagline">Ночи под тёмным небом</span>
        </span>
      </a>

      <input type="checkbox" id="nav-toggle" class="nav-toggle" aria-label="Открыть меню">
      <label for="nav-toggle" class="burger-btn" aria-label="Меню навигации">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16"/>
        </svg>
      </label>

      <nav class="site-nav" aria-label="Основная навигация">
        <ul class="site-nav__links">
          <li>
            <a class="site-nav__link" href="catalog.html" ${current === "catalog.html" ? 'aria-current="page"' : ""}>Каталог площадок</a>
          </li>
          <li>
            <a class="site-nav__link" href="index.html#how-it-works">Как это работает</a>
          </li>
        </ul>
        <div class="site-nav__actions">
          ${authHtml}
        </div>
      </nav>
    </div>
  `;

  const logoutBtn = root.querySelector("[data-logout-btn]");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => {
      logout();
      renderHeader(root);
      showToast("Вы вышли из аккаунта.", "info");
      if (current === "booking.html" || current === "my-bookings.html") {
        window.location.href = "index.html";
      }
    });
  }
}

export async function initShell() {
  await ensureUsersLoaded();
  renderHeader();
  setupGlobalDialogs();
}

const dialogReturnFocus = new WeakMap();

export function openDialog(dialog, trigger = document.activeElement) {
  if (!dialog) return;
  if (trigger instanceof HTMLElement) {
    dialogReturnFocus.set(dialog, trigger);
  }
  if (!dialog.open) {
    dialog.showModal();
  }
}

export function closeDialog(dialog) {
  if (!dialog) return;
  if (dialog.open) {
    dialog.close();
  }
}

function setupGlobalDialogs() {
  document.querySelectorAll("dialog:not(.dialog--static)").forEach((dialog) => {
    dialog.addEventListener("close", () => {
      const trigger = dialogReturnFocus.get(dialog);
      if (trigger && document.body.contains(trigger)) {
        trigger.focus();
      }
    });

    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) {
        closeDialog(dialog);
      }
    });

    dialog.querySelectorAll("[data-dialog-close]").forEach((btn) => {
      btn.addEventListener("click", () => closeDialog(dialog));
    });
  });
}
