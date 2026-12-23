import { fetchSites, shouldSimulateError } from "./api.js";
import { formatPrice, getTypeLabel, initShell, showToast } from "./ui.js";

let forceErrorOnce = shouldSimulateError();

const elements = {
  count: document.querySelector("[data-catalog-count]"),
  grid: document.querySelector("[data-catalog-grid]"),
  loading: document.querySelector("[data-state-loading]"),
  empty: document.querySelector("[data-state-empty]"),
  error: document.querySelector("[data-state-error]"),
  retryBtn: document.querySelector("[data-retry-btn]"),
  template: document.getElementById("site-card-template"),
};

function showState(state) {
  if (elements.loading) elements.loading.hidden = state !== "loading";
  if (elements.empty) elements.empty.hidden = state !== "empty";
  if (elements.error) elements.error.hidden = state !== "error";
  if (elements.grid) elements.grid.hidden = state !== "ready";
}

function pluralSites(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return `${n} площадка`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} площадки`;
  return `${n} площадок`;
}

function renderSites(sites) {
  if (elements.count) {
    elements.count.textContent = pluralSites(sites.length);
  }

  if (!sites.length) {
    showState("empty");
    return;
  }

  elements.grid.innerHTML = "";
  for (const site of sites) {
    const node = elements.template.content.cloneNode(true);
    const img = node.querySelector("[data-field='image']");
    img.src = site.image;
    img.alt = `${site.title}, ${site.region}`;

    const badge = node.querySelector("[data-field='bortle']");
    badge.textContent = `Бортль ${site.bortle}`;
    badge.className = `badge badge--bortle-${site.bortle} site-card__badge`;

    node.querySelector("[data-field='region']").textContent = `${site.region} · ${getTypeLabel(site.type)}`;
    node.querySelector("[data-field='title']").textContent = site.title;
    node.querySelector("[data-field='altitude']").textContent = `${site.altitude} м`;
    node.querySelector("[data-field='price']").textContent = `от ${formatPrice(site.price)}/ночь`;

    node.querySelector("[data-field='details']").href = `site.html?id=${site.id}`;
    node.querySelector("[data-field='book']").href = `site.html?id=${site.id}#booking`;

    elements.grid.appendChild(node);
  }

  showState("ready");
}

async function loadCatalog() {
  showState("loading");
  if (elements.count) elements.count.textContent = "Загрузка площадок…";
  try {
    const data = await fetchSites({ minDelayMs: 600, forceError: forceErrorOnce, bypassCache: true });
    renderSites(data.sites);
  } catch (err) {
    if (elements.count) elements.count.textContent = "Ошибка загрузки";
    showState("error");
    showToast(err.message || "Не удалось загрузить каталог.", "error");
  }
}

elements.retryBtn?.addEventListener("click", () => {
  forceErrorOnce = false;
  loadCatalog();
});

async function init() {
  await initShell();
  await loadCatalog();
}

init();
