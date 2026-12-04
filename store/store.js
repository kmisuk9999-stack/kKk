/* Storefront behaviour: checkout button state, lightbox, small touches. */
(function () {
  var cfg = window.STORE_CONFIG || { products: {}, launchNote: "" };

  // ---- checkout buttons -------------------------------------------------
  document.querySelectorAll(".btn.buy").forEach(function (btn) {
    var key = btn.getAttribute("data-product");
    var product = (cfg.products || {})[key] || {};
    var note = document.querySelector('[data-soon="' + key + '"]');

    if (product.gumroad && /^https?:\/\//.test(product.gumroad)) {
      btn.href = product.gumroad;
      btn.target = "_blank";
      btn.rel = "noopener";
      btn.textContent = "Buy on Gumroad · " + (cfg.currency || "$") + product.price;
      if (note) note.remove();
    } else {
      // No listing yet: replace the anchor with a quiet, honest state.
      var span = document.createElement("span");
      span.className = "btn soon";
      span.setAttribute("aria-disabled", "true");
      span.textContent = "On Gumroad — launching shortly";
      btn.replaceWith(span);
      if (note) {
        note.innerHTML = "<b>Not on sale yet.</b> " + (cfg.launchNote || "");
      }
    }
  });

  // ---- lightbox ---------------------------------------------------------
  var lb = document.getElementById("lb");
  var lbImg = document.getElementById("lb-img");
  var closeBtn = document.getElementById("lb-close");

  function open(src, alt) {
    lbImg.src = src;
    lbImg.alt = alt || "Preview";
    lb.classList.add("open");
    document.body.style.overflow = "hidden";
    closeBtn.focus();
  }
  function close() {
    lb.classList.remove("open");
    lbImg.src = "";
    document.body.style.overflow = "";
  }

  document.querySelectorAll(".thumbs button").forEach(function (b) {
    b.addEventListener("click", function () {
      var img = b.querySelector("img");
      open(b.getAttribute("data-full"), img ? img.alt : "Preview");
    });
  });

  if (lb) {
    lb.addEventListener("click", function (e) { if (e.target === lb) close(); });
    closeBtn.addEventListener("click", close);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
  }

  // ---- current year in the footer --------------------------------------
  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });
})();
