let sitesCache = null;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function shouldSimulateError() {
  const params = new URLSearchParams(window.location.search);
  return params.get("error") === "1";
}

export async function fetchSites({ minDelayMs = 0, forceError = false, bypassCache = false } = {}) {
  const startedAt = performance.now();

  if (forceError) {
    if (minDelayMs > 0) await delay(minDelayMs);
    throw new Error("Не удалось загрузить данные площадок. Попробуйте повторить запрос.");
  }

  if (!bypassCache && sitesCache) {
    const elapsed = performance.now() - startedAt;
    if (elapsed < minDelayMs) await delay(minDelayMs - elapsed);
    return sitesCache;
  }

  const response = await fetch("data/sites.json", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Ошибка загрузки площадок (HTTP ${response.status}).`);
  }
  const data = await response.json();

  const elapsed = performance.now() - startedAt;
  if (elapsed < minDelayMs) await delay(minDelayMs - elapsed);

  if (!data || !Array.isArray(data.sites)) {
    throw new Error("Некорректный формат файла data/sites.json.");
  }

  sitesCache = data;
  return data;
}

export async function fetchDemoUsers() {
  const response = await fetch("data/users.json", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Ошибка загрузки пользователей (HTTP ${response.status}).`);
  }
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}
