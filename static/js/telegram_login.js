const inputs = Array.from(document.querySelectorAll(".code-input"));
const errorText = document.querySelector("[data-error]");
const submitButton = document.querySelector("[data-submit-code]");
let isSubmitting = false;

const botUrl = "https://t.me/ticket_stars_bot";

const focusInput = (index) => {
  if (inputs[index]) {
    inputs[index].focus();
    inputs[index].select();
  }
};

const getCode = () => inputs.map((input) => input.value).join("");

const submitCode = async () => {
  const code = getCode();
  if (code.length !== 9 || isSubmitting) {
    return;
  }
  isSubmitting = true;
  errorText.textContent = "";
  try {
    const response = await fetch("/auth/telegram/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const data = await response.json();
    if (!response.ok) {
      errorText.textContent = data.error || "Ошибка авторизации.";
      isSubmitting = false;
      return;
    }
    window.location.href = data.redirect_url;
  } catch (error) {
    errorText.textContent = "Не удалось связаться с сервером.";
    isSubmitting = false;
  }
};

inputs.forEach((input, index) => {
  input.addEventListener("input", (event) => {
    const value = event.target.value.replace(/\D/g, "");
    event.target.value = value;
    if (value && index < inputs.length - 1) {
      focusInput(index + 1);
    }
    if (getCode().length === 9) {
      submitCode();
    }
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Backspace" && !input.value && index > 0) {
      focusInput(index - 1);
    }
    if (event.key === "Enter") {
      submitCode();
    }
  });

  input.addEventListener("paste", (event) => {
    const pasted = (event.clipboardData || window.clipboardData)
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 9);
    if (!pasted) {
      return;
    }
    event.preventDefault();
    inputs.forEach((field, idx) => {
      field.value = pasted[idx] || "";
    });
    if (pasted.length === 9) {
      submitCode();
    } else {
      focusInput(pasted.length);
    }
  });
});

submitButton.addEventListener("click", () => {
  window.open(botUrl, "_blank", "noopener,noreferrer");
  submitCode();
});
