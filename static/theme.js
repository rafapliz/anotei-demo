(() => {
  const savedTheme = localStorage.getItem("intranet-theme");
  if (savedTheme === "dark") document.documentElement.dataset.theme = "dark";
  document.querySelectorAll(".theme-toggle").forEach((button) => {
    button.addEventListener("click", () => {
      const dark = document.documentElement.dataset.theme !== "dark";
      document.documentElement.dataset.theme = dark ? "dark" : "light";
      localStorage.setItem("intranet-theme", dark ? "dark" : "light");
      document.dispatchEvent(new Event("intranet-theme-change"));
    });
  });
})();
