// Presentaciones reveal.js con el estilo de Material (plantilla overrides/slides.html).
//
// Reparte el HTML que genera MkDocs en diapositivas:
//   h1 / h2  → nueva columna, con una diapositiva de título
//   h3       → nueva diapositiva vertical dentro de la columna
//   hr (---) → nueva diapositiva vertical sin título
// Las clases que se pongan al título con attr_list (### Title { .small }) pasan a la diapositiva.
// En las diapositivas de título, una clase de IDE (## Title { .vscode }) cambia el color de fondo.
//
// Navegación: ← → recorren todas las diapositivas en orden (también las verticales).
// En la vista general (Esc u O) las flechas se mueven por columnas y filas.
// T cambia entre el tema claro y el oscuro (se guarda igual que en los apuntes).
// Pie (abajo a la izquierda): enlace al apartado de los apuntes que resume la diapositiva. Sale del
// enlace "Notes: [...]" (o "Apuntes: [...]" en castellano) de la diapositiva de título de la columna y del número del título ###
// (### 2.2. The Command Palette → apartado 2.2. de esa página); sin número, el de la anterior.

(function () {
  "use strict";

  const source = document.getElementById("slides-source");
  const slides = document.querySelector(".reveal .slides");

  // 1. Construir las diapositivas

  function buildSlides() {
    let column = null;
    let slide = null;

    function newColumn() {
      column = document.createElement("section");
      slides.appendChild(column);
    }

    function newSlide(heading) {
      if (!column) newColumn();
      slide = document.createElement("section");
      slide.className = "md-typeset";
      column.appendChild(slide);
      if (heading) {
        slide.classList.add(...heading.classList);
        heading.removeAttribute("class");
      }
    }

    // Enlaces permanentes (¶) de los títulos: no tienen sentido en una presentación
    source.querySelectorAll(".headerlink").forEach((a) => a.remove());

    for (const node of [...source.childNodes]) {
      const tag = node.nodeType === Node.ELEMENT_NODE ? node.tagName : "";
      if (tag === "H1" || tag === "H2") {
        newColumn();
        newSlide(node);
        slide.classList.add("title-slide", "center");
        // Fondo: --title-bg de slides.css (color principal, o el de un IDE con ## Title { .vscode })
        const bg = getComputedStyle(slide).getPropertyValue("--title-bg").trim() || "var(--md-primary-fg-color)";
        slide.dataset[bg.includes("gradient") ? "backgroundGradient" : "backgroundColor"] = bg;
        slide.dataset.state = "on-title-slide"; // reveal.js pone esta clase en <body>: controles en blanco
        if (tag === "H1") slide.classList.add("cover-slide");
      } else if (tag === "H3") {
        newSlide(node);
      } else if (tag === "HR") {
        newSlide(null);
        continue;
      } else if (!slide) {
        if (tag === "" && !node.textContent.trim()) continue;
        newSlide(null);
      }
      slide.appendChild(node);
    }

    // Página de apuntes de cada columna y número del apartado de cada diapositiva
    for (const column of slides.children) {
      const notes = [...column.querySelectorAll(".title-slide p")].find((p) => /^(Notes|Apuntes):/.test(p.textContent.trim()));
      const link = notes && notes.querySelector("a");
      let number = "";
      for (const s of column.querySelectorAll("section")) {
        const match = (s.querySelector("h3") || { textContent: "" }).textContent.trim().match(/^(\d+(\.\d+)*)\./);
        if (match) number = match[1];
        if (s.classList.contains("title-slide")) number = "";
        if (link) {
          s.dataset.notes = link.getAttribute("href");
          s.dataset.notesTitle = link.textContent.trim();
          s.dataset.section = number;
        }
      }
    }

    // Los enlaces externos se abren en otra pestaña para no perder la presentación
    slides.querySelectorAll("a[href^='http']").forEach((a) => (a.target = "_blank"));
    source.remove();
  }

  // 2. Diagramas Mermaid (antes de construir: necesitan estar visibles para medir el texto)

  function renderMermaid() {
    const blocks = [...source.querySelectorAll("pre.mermaid")];
    if (!blocks.length) return Promise.resolve();
    source.hidden = false;
    source.classList.add("slides-measuring");
    return new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "https://unpkg.com/mermaid@11.4.1/dist/mermaid.min.js";
      script.onload = resolve;
      script.onerror = resolve;
      document.head.appendChild(script);
    })
      .then(async () => {
        if (typeof mermaid === "undefined") return;
        mermaid.initialize({
          startOnLoad: false,
          // Generalización y realización con triángulo hueco (UML), como en los apuntes:
          // el CSS de Material lo rellena con la versión de Mermaid que cargan las diapositivas
          themeCSS:
            (window.MATERIAL_MERMAID_CSS || "") +
            "defs marker.marker.extension.class path{fill:var(--md-mermaid-label-bg-color)!important}",
          sequence: { actorFontSize: "16px", messageFontSize: "16px", noteFontSize: "16px" },
        });
        let n = 0;
        for (const pre of blocks) {
          const div = document.createElement("div");
          div.className = "mermaid";
          const { svg, bindFunctions } = await mermaid.render(`__slides_mermaid_${n++}`, pre.textContent);
          const shadow = div.attachShadow({ mode: "closed" });
          // Altura máxima: --mermaid-max-height de slides.css (las variables CSS atraviesan el shadow DOM)
          shadow.innerHTML = `<style>svg { max-height: var(--mermaid-max-height, none); }</style>${svg}`;
          pre.replaceWith(div);
          if (bindFunctions) bindFunctions(shadow);
        }
      })
      .catch((error) => console.error(error))
      .finally(() => source.classList.remove("slides-measuring"));
  }

  // 3. Tema claro / oscuro con los colores de mkdocs.yml

  function togglePalette() {
    const palette = JSON.parse(document.getElementById("slides-palette").textContent || "[]");
    if (!Array.isArray(palette) || palette.length < 2) return;
    const current = document.body.getAttribute("data-md-color-scheme");
    let index = palette.findIndex((p) => (p.scheme || "default") === current);
    index = (index + 1) % palette.length;
    const color = {
      media: palette[index].media || "",
      scheme: palette[index].scheme || "default",
      primary: (palette[index].primary || "indigo").replace(/ /g, "-"),
      accent: (palette[index].accent || "indigo").replace(/ /g, "-"),
    };
    for (const [key, value] of Object.entries(color)) {
      document.body.setAttribute(`data-md-color-${key}`, value);
    }
    if (typeof __md_set === "function") __md_set("__palette", { index, color });
  }

  // 4. Pie con el enlace a los apuntes

  const footer = document.createElement("a");
  footer.className = "slides-footer";
  footer.href = "index.html";
  document.querySelector(".reveal").appendChild(footer);
  const headings = {}; // página → { "2.2": { id, text } }

  function loadHeadings(page) {
    if (!headings[page]) {
      headings[page] = fetch(page)
        .then((response) => (response.ok ? response.text() : ""))
        .then((html) => {
          const map = {};
          const doc = new DOMParser().parseFromString(html, "text/html");
          doc.querySelectorAll(".md-content h2[id], .md-content h3[id]").forEach((h) => {
            h.querySelectorAll(".headerlink").forEach((a) => a.remove());
            const text = h.textContent.trim();
            const match = text.match(/^(\d+(\.\d+)*)\./);
            if (match && !map[match[1]]) map[match[1]] = { id: h.id, text };
          });
          return map;
        })
        .catch(() => ({}));
    }
    return headings[page];
  }

  const BOOK =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.5c-1.35-.85-3.8-1.5-5.5-1.5-1.65 0-3.35.3-4.75 1.05-.1.05-.15.05-.25.05-.25 0-.5-.25-.5-.5V6c.6-.45 1.25-.75 2-1 1.11-.35 2.33-.5 3.5-.5 1.95 0 4.05.4 5.5 1.5 1.45-1.1 3.55-1.5 5.5-1.5 1.17 0 2.39.15 3.5.5.75.25 1.4.55 2 1v14.6c0 .25-.25.5-.5.5-.1 0-.15 0-.25-.05-1.4-.75-3.1-1.05-4.75-1.05-1.7 0-4.15.65-5.5 1.5m-1-14c-1.36-.6-3.16-1-4.5-1-1.2 0-2.4.15-3.5.5v11.5c1.1-.35 2.3-.5 3.5-.5 1.34 0 3.14.4 4.5 1zM13 19c1.36-.6 3.16-1 4.5-1 1.2 0 2.4.15 3.5.5V7c-1.1-.35-2.3-.5-3.5-.5-1.34 0-3.14.4-4.5 1zm1-2.65c.96-.35 2.12-.52 3.5-.52 1.04 0 1.88.08 2.5.24v-1.5a13.9 13.9 0 0 0-6 .19zm0-2.66c.96-.35 2.12-.53 3.5-.53 1.04 0 1.88.08 2.5.24v-1.5c-.87-.16-1.71-.23-2.5-.23-1.28 0-2.45.15-3.5.45zM14 11c.96-.33 2.12-.5 3.5-.5.91 0 1.76.09 2.5.28V9.23c-.87-.15-1.71-.23-2.5-.23-1.32 0-2.5.15-3.5.46z"/></svg>';

  function setFooter(href, text) {
    footer.href = href;
    footer.innerHTML = BOOK;
    footer.append(text);
  }

  // Texto del pie cuando la diapositiva no tiene apuntes: según el idioma de la página (/es/ con el plugin i18n)
  const UNIT_NOTES = document.documentElement.lang === "es" ? "Apuntes de la unidad" : "Notes of the unit";

  function updateFooter() {
    const slide = Reveal.getCurrentSlide();
    const { notes, notesTitle, section } = slide.dataset;
    if (!notes) return setFooter("index.html", UNIT_NOTES);
    setFooter(notes, notesTitle);
    if (!section) return;
    loadHeadings(notes).then((map) => {
      const heading = map[section];
      if (heading && Reveal.getCurrentSlide() === slide) setFooter(`${notes}#${heading.id}`, `${notesTitle} › ${heading.text}`);
    });
  }

  // 5. Iniciar reveal.js

  renderMermaid().then(() => {
    buildSlides();

    Reveal.initialize({
      width: 1280,
      height: 720,
      margin: 0.04,
      center: false,
      hash: true,
      controls: true,
      controlsLayout: "bottom-right",
      controlsTutorial: false,
      progress: true,
      slideNumber: "c/t",
      showSlideNumber: "all",
      // Modo lineal: ← → (teclas y botones) pasan todas las diapositivas en orden y se ocultan
      // los botones ↑ ↓; en la vista general, las flechas se mueven por columnas y filas
      navigationMode: "linear",
      transition: "slide",
      backgroundTransition: "fade",
      plugins: [RevealNotes, RevealZoom],
    }).then(() => {
      Reveal.on("slidechanged", updateFooter);
      updateFooter();
      Reveal.addKeyBinding({ keyCode: 84, key: "T", description: "Toggle light / dark theme" }, togglePalette);
    });
  });
})();
