(() => {
  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-toggle-password]");
    if (!button) return;
    const input = document.getElementById(button.dataset.togglePassword);
    if (!input || button.getAttribute("aria-controls") !== input.id) return;
    const visible = input.type === "password";
    input.type = visible ? "text" : "password";
    button.textContent = visible ? "Ocultar" : "Mostrar";
    button.setAttribute("aria-pressed", String(visible));
    button.setAttribute(
      "aria-label",
      `${visible ? "Ocultar" : "Mostrar"} ${input.labels[0]?.textContent || "senha"}`,
    );
  });

  document.querySelectorAll("[data-profile-photo]").forEach((image) => {
    const show = () => image.classList.add("is-loaded");
    const hide = () => image.remove();
    image.addEventListener("load", show, { once: true });
    image.addEventListener("error", hide, { once: true });
    if (image.complete) {
      if (image.naturalWidth) show();
      else hide();
    }
  });
})();
