const KEYS = {
  USERS: "users",
  TOKEN: "token",
  DRAFTS: "drafts",
  BOOKINGS: "bookings",
};

function safeParse(raw, fallback) {
  if (raw === null || raw === undefined) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function readStorage(key, fallback) {
  try {
    return safeParse(localStorage.getItem(key), fallback);
  } catch {
    return fallback;
  }
}

export function writeStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch {

  }
}

export function getUsers() {
  const data = readStorage(KEYS.USERS, []);
  return Array.isArray(data) ? data : [];
}

export function saveUsers(users) {
  return writeStorage(KEYS.USERS, Array.isArray(users) ? users : []);
}

export function getToken() {
  const data = readStorage(KEYS.TOKEN, null);
  if (data && typeof data === "object" && typeof data.token === "string" && data.userId != null) {
    return data;
  }
  return null;
}

export function saveToken(session) {
  return writeStorage(KEYS.TOKEN, session);
}

export function clearToken() {
  removeStorage(KEYS.TOKEN);
}

export function getDrafts() {
  const data = readStorage(KEYS.DRAFTS, []);
  return Array.isArray(data) ? data : [];
}

export function saveDrafts(drafts) {
  return writeStorage(KEYS.DRAFTS, Array.isArray(drafts) ? drafts : []);
}

export function getBookings() {
  const data = readStorage(KEYS.BOOKINGS, []);
  return Array.isArray(data) ? data : [];
}

export function saveBookings(bookings) {
  return writeStorage(KEYS.BOOKINGS, Array.isArray(bookings) ? bookings : []);
}

export function generateBookingNumber(bookings) {
  const maxNum = bookings.reduce((acc, item) => {
    const match = typeof item?.number === "string" ? /^SB-(\d+)$/.exec(item.number) : null;
    if (!match) return acc;
    const value = Number.parseInt(match[1], 10);
    return Number.isFinite(value) && value > acc ? value : acc;
  }, 0);
  return `SB-${String(maxNum + 1).padStart(4, "0")}`;
}
