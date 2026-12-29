(function () {
  function parseBrlValue(text) {
    if (!text) return 0;
    var normalized = String(text).replace(/R\$/gi, "").replace(/\s+/g, "");
    if (normalized.indexOf(",") !== -1) {
      normalized = normalized.replace(/\./g, "").replace(",", ".");
    }
    var val = parseFloat(normalized);
    return Number.isFinite(val) && val > 0 ? val : 0;
  }

  function formatBrl(value) {
    return "R$ " + value.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  }

  var form = document.querySelector("[data-import-review-form]");
  if (form) {
    var rows = Array.prototype.slice.call(form.querySelectorAll("[data-import-row]"));
    var regularRows = rows.filter(function (row) { return !row.hasAttribute("data-future-row"); });
    var futureRows = rows.filter(function (row) { return row.hasAttribute("data-future-row"); });
    var submitBtn = form.querySelector("[data-import-submit]");
    var checkedCountEl = document.querySelector("[data-import-checked-count]");
    var saidasEl = document.querySelector("[data-import-saidas]");
    var entradasEl = document.querySelector("[data-import-entradas]");
    var estornosEl = document.querySelector("[data-import-estornos]");
    var estornosCountEl = document.querySelector("[data-import-estornos-count]");
    var filterWarningsToggle = form.querySelector("[data-filter-warnings]");
    var originalDateToggle = form.querySelector("[data-original-date-toggle]");
    var createFuturesToggle = form.querySelector("[data-create-futures-toggle]");
    var futureSummaryEl = form.querySelector("[data-future-summary]");

    function syncRowDirection(row) {
      var dirSelect = row.querySelector("[data-import-direction]");
      var methodSelect = row.querySelector("[data-import-method]");
      var accountSelect = row.querySelector("[data-import-account]");
      if (!dirSelect || !methodSelect || !accountSelect) return;
      var isExpense = dirSelect.value === "saida";
      methodSelect.hidden = !isExpense;
      methodSelect.disabled = !isExpense;
      accountSelect.hidden = isExpense;
      accountSelect.disabled = isExpense;
    }

    function updateSummary() {
      var checked = 0;
      var saidas = 0;
      var entradas = 0;
      var estornos = 0;
      var estornosCount = 0;
      regularRows.forEach(function (row) {
        var inc = row.querySelector("[data-import-include]");
        if (!inc || !inc.checked) return;
        checked += 1;
        var amountInput = row.querySelector("[data-import-amount]");
        var val = parseBrlValue(amountInput ? amountInput.value : "0");
        if (row.hasAttribute("data-refund-row")) {
          estornos += val;
          estornosCount += 1;
          return;
        }
        var dirSelect = row.querySelector("[data-import-direction]");
        if (dirSelect && dirSelect.value === "entrada") {
          entradas += val;
        } else {
          saidas += val;
        }
      });
      var futureChecked = 0;
      var futureSum = 0;
      futureRows.forEach(function (row) {
        var inc = row.querySelector("[data-import-include]");
        if (!inc || !inc.checked) return;
        futureChecked += 1;
        var amountInput = row.querySelector("[data-import-amount]");
        futureSum += parseBrlValue(amountInput ? amountInput.value : "0");
      });
      if (checkedCountEl) checkedCountEl.textContent = String(checked);
      if (saidasEl) saidasEl.textContent = formatBrl(saidas);
      if (entradasEl) entradasEl.textContent = formatBrl(entradas);
      if (estornosEl) estornosEl.textContent = formatBrl(estornos);
      if (estornosCountEl) estornosCountEl.textContent = estornosCount + " marcado(s)";
      if (futureSummaryEl) {
        futureSummaryEl.textContent =
          "Parcelas futuras a criar (" + futureChecked + ", " + formatBrl(futureSum) + ")";
      }
      if (submitBtn) {
        var baseLabel =
          "Importar " + checked + (checked === 1 ? " lançamento" : " lançamentos");
        var createFutures = !createFuturesToggle || createFuturesToggle.checked;
        if (createFutures && futureChecked > 0) {
          baseLabel +=
            " (+" +
            futureChecked +
            (futureChecked === 1 ? " parcela futura)" : " parcelas futuras)");
        }
        submitBtn.textContent = baseLabel;
      }
    }

    rows.forEach(function (row) {
      syncRowDirection(row);
      var dirSelect = row.querySelector("[data-import-direction]");
      if (dirSelect) {
        dirSelect.addEventListener("change", function () {
          syncRowDirection(row);
          updateSummary();
        });
      }
      var inc = row.querySelector("[data-import-include]");
      if (inc) {
        inc.addEventListener("change", function () {
          row.classList.toggle("is-excluded", !inc.checked);
          updateSummary();
        });
      }
      var userSel = row.querySelector("[data-import-user]");
      if (userSel) {
        userSel.addEventListener("change", function () {
          row.classList.toggle("is-blocked", !userSel.value);
        });
      }
      var amt = row.querySelector("[data-import-amount]");
      if (amt) amt.addEventListener("input", updateSummary);
    });

    if (filterWarningsToggle) {
      filterWarningsToggle.addEventListener("change", function () {
        var onlyWarnings = filterWarningsToggle.checked;
        regularRows.forEach(function (row) {
          var hasWarn = row.getAttribute("data-has-warnings") === "1";
          row.hidden = onlyWarnings && !hasWarn;
        });
      });
    }

    if (createFuturesToggle) {
      createFuturesToggle.addEventListener("change", updateSummary);
    }

    if (originalDateToggle) {
      originalDateToggle.addEventListener("change", function () {
        var useOriginal = originalDateToggle.checked;
        rows.forEach(function (row) {
          var dateInput = row.querySelector("input[type='date']");
          if (!dateInput || dateInput.getAttribute("data-has-parcel") !== "1") return;
          var orig = dateInput.getAttribute("data-original-date");
          var adj = dateInput.getAttribute("data-adjusted-date");
          if (orig && adj) {
            dateInput.value = useOriginal ? adj : orig;
          }
        });
      });
    }

    var bulkApply = form.querySelector("[data-bulk-apply]");
    if (bulkApply) {
      bulkApply.addEventListener("click", function () {
        var bulkUser = form.querySelector("[data-bulk-user]");
        var bulkTarget = form.querySelector("[data-bulk-target]");
        var bulkCategory = form.querySelector("[data-bulk-category]");
        var bulkDirection = form.querySelector("[data-bulk-direction]");

        rows.forEach(function (row) {
          if (row.hasAttribute("data-refund-row")) return;
          var inc = row.querySelector("[data-import-include]");
          if (!inc || !inc.checked) return;
          if (bulkDirection && bulkDirection.value) {
            var dirSel = row.querySelector("[data-import-direction]");
            if (dirSel) {
              dirSel.value = bulkDirection.value;
              syncRowDirection(row);
            }
          }
          if (bulkUser && bulkUser.value) {
            var userSel = row.querySelector("[data-import-user]");
            if (userSel) userSel.value = bulkUser.value;
          }
          if (bulkTarget && bulkTarget.value) {
            var parts = bulkTarget.value.split(":");
            if (parts[0] === "meio") {
              var methodSel = row.querySelector("[data-import-method]");
              if (methodSel) methodSel.value = parts[1];
            } else if (parts[0] === "conta") {
              var accountSel = row.querySelector("[data-import-account]");
              if (accountSel) accountSel.value = parts[1];
            }
          }
          if (bulkCategory && bulkCategory.value) {
            var catSel = row.querySelector("[data-import-category]");
            if (catSel) catSel.value = bulkCategory.value;
          }
        });
        updateSummary();
      });
    }
  }

  var b3Form = document.querySelector("[data-b3-review-form]");
  if (b3Form) {
    var b3Rows = Array.prototype.slice.call(b3Form.querySelectorAll("[data-b3-row]"));
    var b3SubmitBtn = b3Form.querySelector("[data-b3-submit]");
    var b3CheckedCountEl = document.querySelector("[data-b3-checked-count]");
    var b3StickyCountEl = b3Form.querySelector("[data-b3-sticky-count]");
    var b3WarnToggle = b3Form.querySelector("[data-b3-filter-warnings]");
    var b3PendingToggle = b3Form.querySelector("[data-b3-filter-pending]");
    var b3SelectAllBtn = b3Form.querySelector("[data-b3-select-all]");
    var b3ClearAllBtn = b3Form.querySelector("[data-b3-clear-all]");
    var b3BulkApply = b3Form.querySelector("[data-b3-bulk-apply]");
    var b3HighlightTimer = null;
    var b3ErrorCursor = -1;
    var b3ScrollKey = "b3-scroll:" + window.location.pathname;

    try {
      var savedScroll = window.sessionStorage.getItem(b3ScrollKey);
      if (savedScroll !== null) {
        window.sessionStorage.removeItem(b3ScrollKey);
        if (!window.location.hash) {
          var scrollY = parseInt(savedScroll, 10);
          if (Number.isFinite(scrollY) && scrollY > 0) {
            window.setTimeout(function () {
              window.scrollTo(0, scrollY);
            }, 0);
          }
        }
      }
    } catch (_err) {
      // Ignora indisponibilidade de sessionStorage.
    }

    b3Form.addEventListener("submit", function () {
      try {
        window.sessionStorage.setItem(b3ScrollKey, String(window.scrollY || 0));
      } catch (_err) {
        // Ignora indisponibilidade de sessionStorage.
      }
    });

    function applyB3RowFilters() {
      var onlyWarnings = Boolean(b3WarnToggle && b3WarnToggle.checked);
      var onlyPending = Boolean(
        b3PendingToggle &&
          b3PendingToggle.checked &&
          b3PendingToggle.getAttribute("data-b3-server-filtered") !== "1"
      );
      b3Rows.forEach(function (row) {
        var hasWarn = row.getAttribute("data-has-warnings") === "1";
        var hasErr = row.getAttribute("data-has-error") === "1";
        row.hidden = (onlyWarnings && !hasWarn) || (onlyPending && !hasErr);
      });
    }

    function highlightB3Row(row) {
      if (!row) return;
      if (row.hidden) {
        row.hidden = false;
      }
      b3Rows.forEach(function (other) { other.classList.remove("is-highlighted"); });
      row.classList.add("is-highlighted");
      row.scrollIntoView({ behavior: "smooth", block: "center" });
      if (b3HighlightTimer) window.clearTimeout(b3HighlightTimer);
      b3HighlightTimer = window.setTimeout(function () {
        row.classList.remove("is-highlighted");
      }, 3500);
    }

    document.querySelectorAll("[data-b3-jump-line]").forEach(function (link) {
      link.addEventListener("click", function () {
        var lineNum = link.getAttribute("data-b3-jump-line");
        var target = document.getElementById("linha-" + lineNum);
        if (target) highlightB3Row(target);
      });
    });

    document.querySelectorAll("[data-b3-focus-target]").forEach(function (link) {
      link.addEventListener("click", function (event) {
        var targetId = link.getAttribute("data-b3-focus-target");
        var target = targetId ? document.getElementById(targetId) : null;
        if (!target) return;
        event.preventDefault();
        var row = target.closest("tr");
        if (row && row.hidden) row.hidden = false;
        var fieldGroup = target.closest(".import-field-group");
        var highlightNode = fieldGroup || row;
        document.querySelectorAll(".is-highlighted").forEach(function (node) {
          node.classList.remove("is-highlighted");
        });
        if (highlightNode) {
          highlightNode.classList.add("is-highlighted");
          if (b3HighlightTimer) window.clearTimeout(b3HighlightTimer);
          b3HighlightTimer = window.setTimeout(function () {
            highlightNode.classList.remove("is-highlighted");
          }, 3500);
        }
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        window.setTimeout(function () {
          try {
            target.focus({ preventScroll: true });
          } catch (_err) {
            target.focus();
          }
        }, 120);
      });
    });

    document.querySelectorAll("[data-b3-next-error]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var targets = b3Rows.filter(function (row) {
          return row.getAttribute("data-has-error") === "1";
        });
        if (!targets.length) {
          targets = b3Rows.filter(function (row) {
            return row.getAttribute("data-has-warnings") === "1";
          });
        }
        if (!targets.length) return;
        b3ErrorCursor = (b3ErrorCursor + 1) % targets.length;
        highlightB3Row(targets[b3ErrorCursor]);
      });
    });

    function updateB3Summary() {
      var checked = 0;
      b3Rows.forEach(function (row) {
        var inc = row.querySelector("[data-b3-include]");
        if (inc && inc.checked) checked += 1;
      });
      if (b3CheckedCountEl) b3CheckedCountEl.textContent = String(checked);
      if (b3StickyCountEl) {
        b3StickyCountEl.textContent = checked + (checked === 1 ? " movimento selecionado." : " movimentos selecionados.");
      }
      if (b3SubmitBtn) {
        b3SubmitBtn.textContent = "Importar " + checked + (checked === 1 ? " movimento" : " movimentos");
      }
    }

    b3Rows.forEach(function (row) {
      var inc = row.querySelector("[data-b3-include]");
      if (inc) {
        inc.addEventListener("change", function () {
          row.classList.toggle("is-excluded", !inc.checked);
          updateB3Summary();
        });
      }
      var detailsEl = row.querySelector(".import-mobile-details");
      if (detailsEl) {
        detailsEl.addEventListener("toggle", function () {
          row.classList.toggle("is-details-open", detailsEl.open);
        });
      }
    });

    if (b3WarnToggle) {
      b3WarnToggle.addEventListener("change", applyB3RowFilters);
    }

    if (b3PendingToggle) {
      b3PendingToggle.addEventListener("change", function () {
        if (
          b3PendingToggle.getAttribute("data-b3-server-filtered") === "1" &&
          !b3PendingToggle.checked
        ) {
          var url = new URL(window.location.href);
          url.searchParams.delete("pendencias");
          window.location.href = url.toString();
          return;
        }
        applyB3RowFilters();
      });
    }

    if (b3SelectAllBtn) {
      b3SelectAllBtn.addEventListener("click", function () {
        b3Rows.forEach(function (row) {
          if (row.hidden) return;
          var inc = row.querySelector("[data-b3-include]");
          if (inc && !inc.disabled) {
            inc.checked = true;
            row.classList.remove("is-excluded");
          }
        });
        updateB3Summary();
      });
    }

    if (b3ClearAllBtn) {
      b3ClearAllBtn.addEventListener("click", function () {
        b3Rows.forEach(function (row) {
          if (row.hidden) return;
          var inc = row.querySelector("[data-b3-include]");
          if (inc && !inc.disabled) {
            inc.checked = false;
            row.classList.add("is-excluded");
          }
        });
        updateB3Summary();
      });
    }

    if (b3BulkApply) {
      b3BulkApply.addEventListener("click", function () {
        var bulkUser = b3Form.querySelector("[data-b3-bulk-user]");
        b3Rows.forEach(function (row) {
          var inc = row.querySelector("[data-b3-include]");
          if (!inc || !inc.checked) return;
          if (bulkUser && bulkUser.value) {
            var sel = row.querySelector("[data-b3-user]");
            if (sel && !sel.disabled) sel.value = bulkUser.value;
          }
        });
      });
    }
  }

  document.querySelectorAll("[data-confirm]").forEach(function (formEl) {
    formEl.addEventListener("submit", function (event) {
      var message = formEl.getAttribute("data-confirm");
      if (message && !window.confirm(message)) {
        event.preventDefault();
      }
    });
  });
})();
