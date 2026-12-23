import { fetchDemoUsers } from "./api.js";
import { clearToken, getToken, getUsers, saveToken, saveUsers } from "./storage.js";

function generateToken() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  return `tok_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

export async function ensureUsersLoaded() {
  const existing = getUsers();
  let demoUsers = [];
  try {
    demoUsers = await fetchDemoUsers();
  } catch {
    return existing;
  }

  if (!existing.length) {
    saveUsers(demoUsers);
    return demoUsers;
  }

  const emails = new Set(existing.map((u) => String(u.email).toLowerCase()));
  let changed = false;
  for (const demo of demoUsers) {
    if (!emails.has(String(demo.email).toLowerCase())) {
      existing.push(demo);
      changed = true;
    }
  }
  if (changed) saveUsers(existing);
  return existing;
}

export function getCurrentUser() {
  const session = getToken();
  if (!session) return null;
  const users = getUsers();
  return users.find((u) => String(u.id) === String(session.userId)) || null;
}

export function isAuthenticated() {
  return getCurrentUser() !== null;
}

export async function login(email, password) {
  const users = await ensureUsersLoaded();
  const normalized = String(email).trim().toLowerCase();
  const user = users.find((u) => String(u.email).trim().toLowerCase() === normalized);

  if (!user || user.password !== password) {
    return { ok: false, error: "Неверный e-mail или пароль." };
  }

  saveToken({
    token: generateToken(),
    userId: user.id,
    createdAt: new Date().toISOString(),
  });

  return { ok: true, user };
}

export async function register({ name, email, phone, password }) {
  const users = await ensureUsersLoaded();
  const normalized = String(email).trim().toLowerCase();

  if (users.some((u) => String(u.email).trim().toLowerCase() === normalized)) {
    return { ok: false, field: "email", error: "Пользователь с таким e-mail уже зарегистрирован." };
  }

  const nextId = users.reduce((max, u) => Math.max(max, Number(u.id) || 0), 0) + 1;
  const newUser = {
    id: nextId,
    name: String(name).trim(),
    email: String(email).trim(),
    phone: String(phone).trim(),

    password,
  };

  users.push(newUser);
  saveUsers(users);
  return { ok: true, user: newUser };
}

export function logout() {
  clearToken();
}

export async function requireAuth() {
  await ensureUsersLoaded();
  const user = getCurrentUser();
  if (!user) {
    const returnUrl = encodeURIComponent(window.location.pathname.split("/").pop() + window.location.search);
    window.location.replace(`403.html?return=${returnUrl}`);
    return null;
  }
  return user;
}
