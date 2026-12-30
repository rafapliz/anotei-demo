(() => {
  "use strict";

  const fillButtons = document.querySelectorAll("[data-demo-fill-user]");
  if (fillButtons.length) {
    const userSelect = document.getElementById("username");
    const passwordInput = document.getElementById("password");
    const submitBtn = document.querySelector(".login-form button[type='submit']");

    fillButtons.forEach((button) => {
      button.addEventListener("click", () => {
        const username = button.getAttribute("data-demo-fill-user") || "";
        const password = button.getAttribute("data-demo-fill-pass") || "";
        if (userSelect) {
          userSelect.value = username;
        }
        if (passwordInput) {
          passwordInput.value = password;
        }
        if (submitBtn) {
          submitBtn.focus();
        }
      });
    });
  }

  document.querySelectorAll("form[data-demo-confirm]").forEach((form) => {
    form.addEventListener("submit", (event) => {
      const message =
        form.getAttribute("data-demo-confirm") ||
        "Tem certeza que deseja restaurar os dados fictícios originais?";
      if (!window.confirm(message)) {
        event.preventDefault();
      }
    });
  });
})();
