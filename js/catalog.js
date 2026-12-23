import { fetchSites, shouldSimulateError } from "./api.js";
import { formatPrice, getTypeLabel, initShell, showToast } from "./ui.js";

let allSites = [];
let forceErrorOnce = shouldSimulateError();

const elements = {
  form: document.querySelector("[data-filters-form]"),
  search: document.getElementById("filter-search"),
  bortle: document.getElementById("filter-bortle"),
  price: document.getElementById("filter-price"),
  priceValue: document.querySelector("[data-price-value]"),
  telescope: document.getElementById("filter-telescope"),
  sort: document.getElementById("filter-sort"),
  resetBtn: document.querySelector("[data-filters-reset]"),
  count: document.querySelector("[data-catalog-count]"),
  grid: document.querySelector("[data-catalog-grid]"),
  loading: document.querySelector("[data-state-loading]"),
  empty: document.querySelector("[data-state-empty]"),
  error: document.querySelector("[data-state-error]"),
  retryBtn: document.querySelector("[data-retry-btn]"),
  details: document.querySelector(".filter-bar"),
  template: document.getElementById("site-card-template"),
};

function syncFiltersDisclosure() {
  if (!elements.details) return;
  if (window.innerWidth <= 768) {
    elements.details.removeAttribute("open");
  } else {
    elements.details.setAttribute("open", "");
  }
}

function readFiltersFromForm() {
  const types = Array.from(document.querySelectorAll("input[name='type']:checked")).map((el) => el.value);
  return {
    q: elements.search?.value.trim() || "",
    bortle: elements.bortle?.value || "",
    maxPrice: Number(elements.price?.value) || 10000,
    types,
    telescope: Boolean(elements.telescope?.checked),
    sort: elements.sort?.value || "price-asc",
  };
}

function applyFiltersToForm(filters) {
  if (elements.search) elements.search.value = filters.q || "";
  if (elements.bortle) elements.bortle.value = filters.bortle || "";
  if (elements.price) {
    elements.price.value = String(filters.maxPrice || 10000);
    if (elements.priceValue) elements.priceValue.textContent = formatPrice(elements.price.value);
  }
  document.querySelectorAll("input[name='type']").forEach((cb) => {
    cb.checked = filters.types.includes(cb.value);
  });
  if (elements.telescope) elements.telescope.checked = Boolean(filters.telescope);
  if (elements.sort) elements.sort.value = filters.sort || "price-asc";
}

function readFiltersFromURL() {
  const params = new URLSearchParams(window.location.search);
  return {
    q: params.get("q") || "",
    bortle: params.get("bortle") || "",
    maxPrice: Number(params.get("maxPrice")) || 10000,
    types: params.get("type") ? params.get("type").split(",").filter(Boolean) : [],
    telescope: params.get("telescope") === "1",
    sort: params.get("sort") || "price-asc",
  };
}

function writeFiltersToURL(filters) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.bortle) params.set("bortle", filters.bortle);
  if (filters.maxPrice && filters.maxPrice < 10000) params.set("maxPrice", String(filters.maxPrice));
  if (filters.types.length) params.set("type", filters.types.join(","));
  if (filters.telescope) params.set("telescope", "1");
  if (filters.sort && filters.sort !== "price-asc") params.set("sort", filters.sort);

  const query = params.toString();
  const url = `${window.location.pathname}${query ? `?${query}` : ""}`;
  window.history.replaceState(null, "", url);
}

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

function filterAndRender({ updateURL = true } = {}) {
  const filters = readFiltersFromForm();
  if (updateURL) writeFiltersToURL(filters);

  if (elements.priceValue && elements.price) {
    elements.priceValue.textContent = formatPrice(elements.price.value);
  }

  let list = allSites.filter((site) => {
    if (filters.q && !site.title.toLowerCase().includes(filters.q.toLowerCase()) && !site.region.toLowerCase().includes(filters.q.toLowerCase())) {
      return false;
    }
    if (filters.bortle && site.bortle > Number(filters.bortle)) {
      return false;
    }
    if (site.price > filters.maxPrice) {
      return false;
    }
    if (filters.types.length && !filters.types.includes(site.type)) {
      return false;
    }
    if (filters.telescope && site.telescope_price == null) {
      return false;
    }
    return true;
  });

  switch (filters.sort) {
    case "price-desc":
      list = list.sort((a, b) => b.price - a.price);
      break;
    case "title-asc":
      list = list.sort((a, b) => a.title.localeCompare(b.title, "ru"));
      break;
    case "bortle-asc":
      list = list.sort((a, b) => a.bortle - b.bortle || a.price - b.price);
      break;
    case "price-asc":
    default:
      list = list.sort((a, b) => a.price - b.price);
      break;
  }

  if (elements.count) {
    elements.count.textContent = `Найдено: ${pluralSites(list.length)}`;
  }

  if (!list.length) {
    showState("empty");
    return;
  }

  elements.grid.innerHTML = "";
  for (const site of list) {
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
    allSites = data.sites;
    filterAndRender({ updateURL: false });
  } catch (err) {
    if (elements.count) elements.count.textContent = "Ошибка загрузки";
    showState("error");
    showToast(err.message || "Не удалось загрузить каталог.", "error");
  }
}

function bindEvents() {
  elements.form?.addEventListener("submit", (e) => {
    e.preventDefault();
    filterAndRender();
  });

  elements.form?.addEventListener("input", () => filterAndRender());
  elements.form?.addEventListener("change", () => filterAndRender());

  elements.resetBtn?.addEventListener("click", () => {
    applyFiltersToForm({
      q: "",
      bortle: "",
      maxPrice: 10000,
      types: [],
      telescope: false,
      sort: "price-asc",
    });
    filterAndRender();
    showToast("Фильтры сброшены.", "info");
  });

  elements.retryBtn?.addEventListener("click", () => {
    forceErrorOnce = false;
    loadCatalog();
  });

  window.addEventListener("resize", syncFiltersDisclosure);
}

async function init() {
  await initShell();
  syncFiltersDisclosure();
  applyFiltersToForm(readFiltersFromURL());
  bindEvents();
  await loadCatalog();
}

init();
