(function () {
  "use strict";
  var C = window.OFFER_CONFIG;
  var P = window.OFFER_PAGES;

  /* ---------- Formato de precios (es-ES: 9,90 €) ---------- */
  function fmt(v) { return v.toFixed(2).replace(".", ","); }
  function eur(v) { return fmt(v) + " " + C.currencySymbol; }
  var diff = Math.round((C.complete.price - C.basic.price) * 100) / 100;
  var diffShort = (Math.round(diff) === diff ? String(diff) : fmt(diff)) + " " + C.currencySymbol;

  document.querySelectorAll("[data-price-amount]").forEach(function (el) {
    el.textContent = fmt(C[el.getAttribute("data-price-amount")].price);
  });
  document.querySelectorAll("[data-price]").forEach(function (el) {
    var k = el.getAttribute("data-price");
    el.textContent = k === "diff" ? eur(diff) : k === "diff-short" ? diffShort : eur(C[k].price);
  });

  /* Los enlaces de pago están escritos directamente en index.html
     (no se reescriben por JS para que la Utmify pueda añadir las UTMs). */

  /* ---------- Modal de upgrade (botón del plan básico) ---------- */
  var up = document.querySelector("[data-upgrade-dialog]");
  var prevOverflow = "";
  document.querySelector("[data-upgrade-open]").addEventListener("click", function () {
    prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    up.showModal();
  });
  up.querySelector("[data-upgrade-close]").addEventListener("click", function () { up.close(); });
  up.addEventListener("click", function (e) { if (e.target === up) up.close(); });
  up.addEventListener("close", function () { document.body.style.overflow = prevOverflow; });

  /* ---------- Carruseles + modal de ampliación ---------- */
  var tpl = document.getElementById("tpl-sample-dialog");

  function buildGallery(host) {
    var images = P[host.getAttribute("data-gallery")];
    var reverse = host.hasAttribute("data-reverse");
    var idx = 0, dialogOpen = false, paused = false, savedOverflow = "";

    var wrap = document.createElement("div");
    wrap.className = "gallery " + (reverse ? "galleryReverse " : "") + "sg-gallery";
    wrap.setAttribute("aria-label", "Muestras de los materiales");

    var track = document.createElement("div");
    track.className = "galleryTrack";
    track.style.animationDuration = 5 * images.length + "s";

    images.concat(images).forEach(function (img, i) {
      var clone = i >= images.length;
      var fig = document.createElement("figure");
      fig.className = "sampleFigure";
      fig.setAttribute("aria-hidden", clone ? "true" : "false");
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "galleryItem sg-open";
      btn.tabIndex = clone ? -1 : 0;
      btn.setAttribute("aria-label", "Ampliar: " + img.label);
      var im = document.createElement("img");
      im.alt = clone ? "" : img.alt; im.loading = "lazy"; im.decoding = "async"; im.src = img.src;
      im.style.cssText = "position:absolute;height:100%;width:100%;left:0;top:0;right:0;bottom:0;color:transparent";
      var z = document.createElement("span");
      z.className = "sg-zoom"; z.textContent = "Ampliar ↗";
      btn.append(im, z);
      btn.addEventListener("click", function () { openAt(i % images.length); });
      var cap = document.createElement("figcaption");
      cap.textContent = img.label;
      fig.append(btn, cap);
      track.appendChild(fig);
    });

    var hint = document.createElement("div");
    hint.className = "galleryLabel sg-hint";
    hint.append("PULSA UNA PÁGINA PARA AMPLIAR ");
    var pause = document.createElement("button");
    pause.className = "sg-pause"; pause.type = "button";
    pause.setAttribute("aria-pressed", "false");
    pause.textContent = "Pausar carrusel Ⅱ";
    pause.addEventListener("click", function () {
      paused = !paused;
      pause.setAttribute("aria-pressed", String(paused));
      pause.textContent = paused ? "Reanudar carrusel ▷" : "Pausar carrusel Ⅱ";
      syncPlay();
    });
    hint.appendChild(pause);
    wrap.append(track, hint);

    var dlg = tpl.content.firstElementChild.cloneNode(true);
    var dTitle = dlg.querySelector("[data-dlg-title]");
    var dImg = dlg.querySelector("[data-dlg-img]");
    var dCount = dlg.querySelector("[data-dlg-count]");

    function syncPlay() { track.style.animationPlayState = paused || dialogOpen ? "paused" : ""; }
    function render() {
      var it = images[idx];
      dTitle.textContent = it.label;
      dImg.src = it.src; dImg.alt = it.alt;
      dCount.textContent = idx + 1 + " / " + images.length;
    }
    function go(step) { idx = (idx + step + images.length) % images.length; render(); }
    function openAt(i) {
      idx = i; render();
      savedOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      dlg.showModal();
      dialogOpen = true; syncPlay();
    }
    dlg.querySelector("[data-dlg-close]").addEventListener("click", function () { dlg.close(); });
    dlg.querySelector("[data-dlg-prev]").addEventListener("click", function () { go(-1); });
    dlg.querySelector("[data-dlg-next]").addEventListener("click", function () { go(1); });
    dlg.addEventListener("click", function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
    });
    dlg.addEventListener("close", function () {
      document.body.style.overflow = savedOverflow;
      dialogOpen = false; syncPlay();
    });
    render();

    host.replaceWith(wrap);
    wrap.after(dlg);
  }

  document.querySelectorAll("[data-gallery]").forEach(buildGallery);
})();
