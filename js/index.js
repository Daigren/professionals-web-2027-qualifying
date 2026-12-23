import { fetchSites } from "./api.js";
import { createMoonSvg, findNextNewMoon } from "./moon.js";
import { escapeHtml, formatDateRu, formatPrice, initShell } from "./ui.js";

function renderNewMoonBlock() {
  const container = document.querySelector("[data-moon-banner]");
  if (!container) return;

  const moon = findNextNewMoon(new Date());
  container.innerHTML = `
    <div class="moon-banner__graphic" aria-hidden="true">
      ${createMoonSvg(moon.illumination, moon.age, 72)}
    </div>
    <div>
      <h2 class="moon-banner__title">Ближайшее новолуние — ${escapeHtml(formatDateRu(moon.iso))}</h2>
      <p class="moon-banner__desc">Лучшее время для наблюдений за галактиками и туманностями: лунный свет не мешает слабым объектам глубокого космоса.</p>
    </div>
    <div class="moon-banner__stat">
      <span class="moon-banner__percent">${moon.percent}%</span>
      <span class="moon-banner__label">освещённость Луны</span>
    </div>
  `;
}

function renderPopularSites(sites) {
  const grid = document.querySelector("[data-popular-sites]");
  const tpl = document.getElementById("site-card-template");
  if (!grid || !tpl) return;

  const popular = sites.filter((s) => s.popular).slice(0, 3);
  const items = popular.length >= 3 ? popular : sites.slice(0, 3);
  grid.innerHTML = "";

  for (const site of items) {
    const node = tpl.content.cloneNode(true);
    const img = node.querySelector("[data-field='image']");
    img.src = site.image;
    img.alt = `${site.title}, ${site.region}`;

    const badge = node.querySelector("[data-field='bortle']");
    badge.textContent = `Бортль ${site.bortle}`;
    badge.className = `badge badge--bortle-${site.bortle} site-card__badge`;

    node.querySelector("[data-field='region']").textContent = site.region;
    node.querySelector("[data-field='title']").textContent = site.title;
    node.querySelector("[data-field='altitude']").textContent = `${site.altitude} м`;
    node.querySelector("[data-field='price']").textContent = `от ${formatPrice(site.price)}/ночь`;

    const detailsLink = node.querySelector("[data-field='details']");
    detailsLink.href = `site.html?id=${site.id}`;
    const bookLink = node.querySelector("[data-field='book']");
    bookLink.href = `site.html?id=${site.id}#booking`;

    grid.appendChild(node);
  }
}

async function init() {
  await initShell();
  renderNewMoonBlock();
  try {
    const { sites } = await fetchSites();
    renderPopularSites(sites);
  } catch {
    const grid = document.querySelector("[data-popular-sites]");
    if (grid) {
      grid.innerHTML = `<div class="state-box state-box--error"><p class="state-box__desc">Не удалось загрузить популярные площадки.</p></div>`;
    }
  }
}

init();
