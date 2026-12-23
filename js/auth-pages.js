import { login, register } from "./auth.js";
import { initShell, showToast } from "./ui.js";

const PHONE_REGEX = /^\+7 \d{3} \d{3}-\d{2}-\d{2}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function setFieldError(input, errorId, message) {
  const errEl = document.getElementById(errorId);
  if (message) {
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", errorId);
    if (errEl) errEl.textContent = message;
    return false;
  }
  input.removeAttribute("aria-invalid");
  if (errEl) errEl.textContent = "";
  return true;
}

function initLoginPage() {
  const form = document.querySelector("[data-login-form]");
  if (!form) return;

  const email = document.getElementById("login-email");
  const password = document.getElementById("login-password");
  const formError = document.querySelector("[data-form-error]");
  const formInfo = document.querySelector("[data-form-info]");

  const params = new URLSearchParams(window.location.search);
  if (params.get("registered") === "1" && formInfo) {
    formInfo.textContent = "Регистрация завершена. Войдите, используя указанные e-mail и пароль.";
    formInfo.hidden = false;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (formError) formError.hidden = true;

    const okEmail = EMAIL_REGEX.test(email.value.trim())
      ? setFieldError(email, "login-email-error", "")
      : setFieldError(email, "login-email-error", "Введите корректный e-mail.");

    const okPass = password.value.trim().length > 0
      ? setFieldError(password, "login-password-error", "")
      : setFieldError(password, "login-password-error", "Введите пароль.");

    if (!okEmail || !okPass) return;

    const result = await login(email.value.trim(), password.value);
    if (!result.ok) {
      if (formError) {
        formError.textContent = result.error;
        formError.hidden = false;
      }
      showToast(result.error, "error");
      return;
    }

    showToast(`Добро пожаловать, ${result.user.name}!`, "success");
    const returnUrl = params.get("return");
    if (returnUrl && !returnUrl.startsWith("http")) {
      window.location.href = returnUrl;
    } else {
      window.location.href = "catalog.html";
    }
  });
}

function initRegistrationPage() {
  const form = document.querySelector("[data-register-form]");
  if (!form) return;

  const name = document.getElementById("reg-name");
  const email = document.getElementById("reg-email");
  const phone = document.getElementById("reg-phone");
  const password = document.getElementById("reg-password");
  const rules = document.getElementById("reg-rules");

  const validateName = () => {
    const val = name.value.trim();
    if (!val) return setFieldError(name, "reg-name-error", "Укажите имя.");
    if (!/^[А-ЯЁA-Z]/.test(val)) {
      return setFieldError(name, "reg-name-error", "Имя должно начинаться с заглавной буквы.");
    }
    return setFieldError(name, "reg-name-error", "");
  };

  const validateEmail = () => {
    const val = email.value.trim();
    if (!val) return setFieldError(email, "reg-email-error", "Укажите e-mail.");
    if (!EMAIL_REGEX.test(val)) {
      return setFieldError(email, "reg-email-error", "Введите корректный адрес e-mail.");
    }
    return setFieldError(email, "reg-email-error", "");
  };

  const validatePhone = () => {
    const val = phone.value.trim();
    if (!val) return setFieldError(phone, "reg-phone-error", "Укажите номер телефона.");
    if (!PHONE_REGEX.test(val)) {
      return setFieldError(phone, "reg-phone-error", "Формат телефона: +7 XXX XXX-XX-XX.");
    }
    return setFieldError(phone, "reg-phone-error", "");
  };

  const validatePassword = () => {
    const val = password.value;
    if (!val) return setFieldError(password, "reg-password-error", "Придумайте пароль.");
    if (val.length < 3 || !/[a-zа-яё]/.test(val) || !/[A-ZА-ЯЁ]/.test(val) || !/\d/.test(val)) {
      return setFieldError(
        password,
        "reg-password-error",
        "Минимум 3 символа: строчная буква, заглавная буква и цифра."
      );
    }
    return setFieldError(password, "reg-password-error", "");
  };

  const validateRules = () => {
    if (!rules.checked) {
      return setFieldError(rules, "reg-rules-error", "Подтвердите согласие с правилами площадки.");
    }
    return setFieldError(rules, "reg-rules-error", "");
  };

  name.addEventListener("blur", validateName);
  email.addEventListener("blur", validateEmail);
  phone.addEventListener("blur", validatePhone);
  password.addEventListener("blur", validatePassword);
  rules.addEventListener("change", validateRules);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const ok = [
      validateName(),
      validateEmail(),
      validatePhone(),
      validatePassword(),
      validateRules(),
    ].every(Boolean);

    if (!ok) {
      showToast("Проверьте правильность заполнения полей.", "error");
      return;
    }

    const result = await register({
      name: name.value.trim(),
      email: email.value.trim(),
      phone: phone.value.trim(),
      password: password.value,
    });

    if (!result.ok) {
      if (result.field === "email") {
        setFieldError(email, "reg-email-error", result.error);
      }
      showToast(result.error, "error");
      return;
    }

    showToast("Аккаунт создан! Выполните вход.", "success");
    window.location.href = "login.html?registered=1";
  });
}

async function init() {
  await initShell();
  initLoginPage();
  initRegistrationPage();
}

init();
