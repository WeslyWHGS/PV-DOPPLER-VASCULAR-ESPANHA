/* =========================================================
   CONFIGURACIÓN DE LA OFERTA — edita solo este archivo
   (precios y moneda — los enlaces de pago están en index.html)
   ========================================================= */
window.OFFER_CONFIG = {
  currency: "EUR",
  currencySymbol: "€",
  basic: {
    name: "Biblioteca Esencial",
    price: 10
  },
  complete: {
    name: "Biblioteca Completa",
    price: 19.9
  }
};

/* Páginas que aparecen en el libro 3D y en los carruseles */
(function () {
  function page(book, n, label) {
    return {
      src: "assets/img/samples/" + book + "-" + String(n).padStart(3, "0") + ".webp",
      label: label,
      alt: "Página " + n + ": " + label + ". Muestra del material digital de Doppler vascular."
    };
  }
  var main = [
    page("system", 1, "Qué información aporta el Doppler"),
    page("system", 20, "Primera lectura integrada"),
    page("system", 42, "Cambio de dirección vertebral"),
    page("system", 75, "Patrones que pueden confundir"),
    page("system", 103, "Varices y patrón de reflujo"),
    page("system", 125, "Filtro de pared y flujo lento"),
    page("atlas", 12, "Compresible vs. no compresible"),
    page("atlas", 27, "TVP proximal vs. distal"),
    page("atlas", 50, "Insuficiencia venosa y síndrome postrombótico"),
    page("atlas", 68, "Suboclusión vs. oclusión verdadera"),
    page("cases", 13, "Caso: trombosis venosa superficial"),
    page("cases", 37, "Caso: insuficiencia venosa superficial"),
    page("cases", 65, "Caso: trombosis axilosubclavia"),
    page("cases", 89, "Caso: endofuga tipo II post-EVAR")
  ];
  var bonus = [
    page("checklists", 3, "Lista de verificación: carótidas"),
    page("checklists", 14, "Lista de verificación: fístula arteriovenosa"),
    page("indices", 8, "Evaluación venosa superficial"),
    page("indices", 12, "Doppler venoso de miembros superiores"),
    page("artefacts", 7, "Ensanchamiento espectral"),
    page("artefacts", 16, "Ausencia de flujo: error u oclusión"),
    page("dictionary", 7, "Ángulo de insonación"),
    page("dictionary", 15, "Power Doppler")
  ];
  window.OFFER_PAGES = {
    main: main,
    bonus: bonus,
    ebook: main.slice(0, 8),
    ebookCover: "assets/img/cover.webp"
  };
})();
