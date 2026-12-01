/* Libro 3D interactivo (three.js) — vista previa de la biblioteca */
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

const root = document.querySelector("[data-ebook]");
const pages = (window.OFFER_PAGES && window.OFFER_PAGES.ebook) || [];
const coverSrc = window.OFFER_PAGES && window.OFFER_PAGES.ebookCover;

if (root && pages.length >= 2) initEbook();

function initEbook() {
  const $ = (s) => root.querySelector(s);
  const stage = $("[data-ebook-stage]");
  const canvasHost = $("[data-ebook-canvas]");
  const loadingEl = $("[data-ebook-loading]");
  const fallbackEl = $("[data-ebook-fallback]");
  const openBtn = $("[data-ebook-open]");
  const closeBtn = $("[data-ebook-close]");
  const hintEl = $("[data-ebook-hint]");
  const controls = $("[data-ebook-controls]");
  const prevBtn = $("[data-ebook-prev]");
  const nextBtn = $("[data-ebook-next]");
  const statusEl = $("[data-ebook-status]");
  const subEl = $("[data-ebook-sub]");
  $("[data-ebook-total]").textContent = pages.length;

  const BASE = { x: -0.055, y: -THREE.MathUtils.degToRad(11), z: THREE.MathUtils.degToRad(0.6) };
  const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

  // UI state
  let uiPage = 0, failed = false, busy = false, isOpenUI = false, ready = false;
  const pointer = { x: 0, y: 0 };
  let touchStart = null;
  let lastWheel = 0;
  let S = null; // escena

  function renderUI() {
    loadingEl.hidden = ready || failed;
    stage.classList.toggle("ebookStageOpen", isOpenUI);
    openBtn.hidden = !(ready && !isOpenUI);
    openBtn.disabled = busy;
    openBtn.classList.toggle("ebookOpenButtonLeaving", busy);
    closeBtn.hidden = !isOpenUI;
    closeBtn.disabled = busy;
    hintEl.hidden = !isOpenUI;
    controls.classList.toggle("ebookControlsClosed", !isOpenUI);
    prevBtn.disabled = !ready || !isOpenUI || busy || uiPage === 0;
    nextBtn.disabled = !ready || !isOpenUI || busy || uiPage + 2 >= pages.length;
    const last = Math.min(uiPage + 2, pages.length);
    statusEl.textContent = isOpenUI ? `${uiPage + 1}–${last}` : "BIBLIOTECA";
    subEl.textContent = isOpenUI ? `DE ${pages.length} PÁGINAS` : "PULSA PARA ABRIR";
  }

  function showFallback() {
    failed = true;
    fallbackEl.hidden = false;
    fallbackEl.innerHTML = "";
    pages.slice(0, 2).forEach((p) => {
      const img = document.createElement("img");
      img.src = p.src; img.alt = p.alt; img.width = 440; img.height = 550;
      fallbackEl.appendChild(img);
    });
    renderUI();
  }

  function fitDistance(w, h, cam, margin) {
    const v = THREE.MathUtils.degToRad(cam.fov);
    const hz = 2 * Math.atan(Math.tan(v / 2) * cam.aspect);
    return Math.max((h * margin) / 2 / Math.tan(v / 2), (w * margin) / 2 / Math.tan(hz / 2));
  }
  function prepTexture(t, renderer) {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 16);
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    return t;
  }
  function curledPage(side) {
    const g = new THREE.PlaneGeometry(1.76, 2.2, 40, 4);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const o = (pos.getX(i) + 0.88) / 1.76;
      const l = side === "left" ? o : 1 - o;
      pos.setZ(i, -(0.012 * Math.pow(Math.max(l, 0), 7)));
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  }
  function syncBack(s) {
    const a = s.flipGeometry.attributes.position;
    const b = s.flipBackGeometry.attributes.position;
    b.array.set(a.array);
    b.needsUpdate = true;
    s.flipBackGeometry.computeVertexNormals();
  }
  function resetFlip(s) {
    const a = s.flipGeometry.attributes.position;
    a.array.set(s.flipBasePositions);
    a.needsUpdate = true;
    s.flipGeometry.computeVertexNormals();
    syncBack(s);
  }
  function bendFlip(s, t) {
    const pos = s.flipGeometry.attributes.position;
    const k = Math.sin(t * Math.PI);
    for (let i = 0; i < pos.count; i++) {
      const x = s.flipBasePositions[3 * i];
      const y = s.flipBasePositions[3 * i + 1];
      const n = Math.min(Math.max(x / 1.76, 0), 1);
      const sn = Math.sin(n * Math.PI);
      const d = Math.pow(n, 2.1) * k;
      pos.setXYZ(i, x, y + sn * k * 0.028, sn * k * 0.22 + 0.035 * d);
    }
    pos.needsUpdate = true;
    s.flipGeometry.computeVertexNormals();
    syncBack(s);
  }

  let started = false;
  let visible = true;
  let raf = 0;

  async function start() {
    if (started) return;
    started = true;
    try {
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.setClearColor(0, 0);
      renderer.domElement.setAttribute("aria-hidden", "true");
      canvasHost.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
      camera.position.set(0, 0.04, 5);
      scene.add(new THREE.HemisphereLight(0xf7faf9, 667718, 0.72));
      const key = new THREE.DirectionalLight(0xfff4df, 4.1);
      key.position.set(3.4, 4.8, 5.2);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 0.1;
      key.shadow.camera.far = 14;
      key.shadow.bias = -35e-5;
      scene.add(key);
      const fill = new THREE.DirectionalLight(7856344, 1.08);
      fill.position.set(-3.6, 1.2, 3.4);
      scene.add(fill);
      const rim = new THREE.DirectionalLight(0x9bc8ca, 1.2);
      rim.position.set(-3, 3.2, -1.6);
      scene.add(rim);

      const loader = new THREE.TextureLoader();
      const textures = new Map();
      const pending = new Map();
      const disposables = new Set();
      const loadPage = (i) => {
        if (textures.has(i)) return Promise.resolve(textures.get(i));
        if (pending.has(i)) return pending.get(i);
        const pr = loader.loadAsync(pages[i].src).then((t) => {
          prepTexture(t, renderer);
          textures.set(i, t);
          pending.delete(i);
          disposables.add(t);
          return t;
        });
        pending.set(i, pr);
        return pr;
      };

      const [coverTex, p0, p1] = await Promise.all([loader.loadAsync(coverSrc), loadPage(0), loadPage(1)]);
      prepTexture(coverTex, renderer);
      disposables.add(coverTex);

      // Texturas procedurales
      const paperTex = (() => {
        const c = document.createElement("canvas"); c.width = 256; c.height = 256;
        const x = c.getContext("2d"); if (!x) return null;
        x.fillStyle = "#f1eadf"; x.fillRect(0, 0, 256, 256);
        for (let e = 2; e < 256; e += 3) {
          x.fillStyle = e % 9 === 0 ? "rgba(126,107,82,.12)" : "rgba(126,107,82,.045)";
          x.fillRect(0, e, 256, 1);
        }
        const t = new THREE.CanvasTexture(c);
        t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(1, 2.2); t.colorSpace = THREE.SRGBColorSpace;
        return t;
      })();
      const foldTex = (() => {
        const c = document.createElement("canvas"); c.width = 128; c.height = 8;
        const x = c.getContext("2d"); if (!x) return null;
        const g = x.createLinearGradient(0, 0, 128, 0);
        g.addColorStop(0, "rgba(8,18,30,0)"); g.addColorStop(0.5, "rgba(8,18,30,.28)"); g.addColorStop(1, "rgba(8,18,30,0)");
        x.fillStyle = g; x.fillRect(0, 0, 128, 8);
        return new THREE.CanvasTexture(c);
      })();
      const shadowTex = (() => {
        const c = document.createElement("canvas"); c.width = 256; c.height = 128;
        const x = c.getContext("2d"); if (!x) return null;
        const g = x.createRadialGradient(128, 64, 8, 128, 64, 116);
        g.addColorStop(0, "rgba(0,0,0,.32)"); g.addColorStop(0.55, "rgba(0,0,0,.14)"); g.addColorStop(1, "rgba(0,0,0,0)");
        x.fillStyle = g; x.fillRect(0, 0, 256, 128);
        return new THREE.CanvasTexture(c);
      })();
      [paperTex, foldTex, shadowTex].forEach((t) => t && disposables.add(t));

      const book = new THREE.Group();
      book.position.set(-0.88, 0.1, 0);
      book.rotation.set(BASE.x, BASE.y, BASE.z);
      scene.add(book);

      const coverMat = new THREE.MeshPhysicalMaterial({ color: 402748, roughness: 0.58, clearcoat: 0.16, clearcoatRoughness: 0.72, metalness: 0.02 });
      const coverFrontMat = new THREE.MeshBasicMaterial({ map: coverTex, side: THREE.FrontSide, toneMapped: false });
      const coverInsideMat = new THREE.MeshStandardMaterial({ color: 801621, roughness: 0.9, side: THREE.BackSide });
      const blockMat = new THREE.MeshStandardMaterial({ color: 0xf3ecdf, map: paperTex, roughness: 0.96 });
      const pageMat = (t) => new THREE.MeshBasicMaterial({ map: t, side: THREE.FrontSide, toneMapped: false });

      const backCover = new THREE.Mesh(new RoundedBoxGeometry(1.9, 2.34, 0.075, 4, 0.035), coverMat);
      backCover.position.set(0.88, 0, -0.13); backCover.castShadow = true; book.add(backCover);

      const block = new THREE.Mesh(new RoundedBoxGeometry(1.775, 2.165, 0.145, 3, 0.012), blockMat);
      block.position.set(0.888, 0, -0.035); block.castShadow = true; book.add(block);

      const spine = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 2.16, 6, 28), coverMat);
      spine.position.set(-0.035, 0, -0.008); spine.castShadow = true; book.add(spine);

      const leftGeo = curledPage("left");
      const rightGeo = curledPage("right");
      const leftMat = pageMat(p0);
      const rightMat = pageMat(p1);

      const leftStack = new THREE.Group();
      leftStack.visible = false;
      for (let e = 0; e < 8; e++) {
        const m = new THREE.Mesh(leftGeo, new THREE.MeshStandardMaterial({ color: e % 2 ? 0xeee5d8 : 0xf9f5ed, roughness: 0.98 }));
        m.position.set(-0.876, 0, 0.028 - 0.006 * e); m.castShadow = true; leftStack.add(m);
      }
      book.add(leftStack);
      const rightStack = new THREE.Group();
      for (let e = 0; e < 9; e++) {
        const m = new THREE.Mesh(rightGeo, new THREE.MeshStandardMaterial({ color: e % 2 ? 0xeee5d8 : 0xf9f5ed, roughness: 0.98 }));
        m.position.set(0.876, 0, 0.042 - 0.006 * e); m.castShadow = true; rightStack.add(m);
      }
      book.add(rightStack);

      const leftPage = new THREE.Mesh(leftGeo, leftMat);
      leftPage.position.set(-0.876, 0, 0.07); leftPage.visible = false; leftPage.castShadow = true; book.add(leftPage);
      const rightPage = new THREE.Mesh(rightGeo, rightMat);
      rightPage.position.set(0.876, 0, 0.072); rightPage.castShadow = true; book.add(rightPage);

      const foldShadow = new THREE.Mesh(new THREE.PlaneGeometry(0.006, 2.18), new THREE.MeshBasicMaterial({ map: foldTex, transparent: true, depthWrite: false, opacity: 0.08 }));
      foldShadow.position.set(0, 0, 0.078); foldShadow.visible = false; book.add(foldShadow);

      const coverPivot = new THREE.Group();
      coverPivot.position.z = 0.095;
      const frontBoard = new THREE.Mesh(new RoundedBoxGeometry(1.9, 2.34, 0.075, 4, 0.035), coverMat);
      frontBoard.position.x = 0.88; frontBoard.castShadow = true; coverPivot.add(frontBoard);
      const coverPlane = new THREE.PlaneGeometry(1.76, 2.2);
      coverPlane.translate(0.88, 0, 0);
      const coverFace = new THREE.Mesh(coverPlane, coverFrontMat);
      coverFace.position.z = 0.039; coverPivot.add(coverFace);
      const coverInside = new THREE.Mesh(coverPlane, coverInsideMat);
      coverInside.position.z = -0.039; coverPivot.add(coverInside);
      book.add(coverPivot);

      const flipGeometry = new THREE.PlaneGeometry(1.76, 2.2, 44, 4);
      flipGeometry.translate(0.88, 0, 0);
      const flipBasePositions = new Float32Array(flipGeometry.attributes.position.array);
      const flipBackGeometry = flipGeometry.clone();
      const uv = flipBackGeometry.attributes.uv;
      for (let e = 0; e < uv.count; e++) uv.setX(e, 1 - uv.getX(e));
      uv.needsUpdate = true;
      const flipFrontMaterial = pageMat(p1);
      const flipBackMaterial = new THREE.MeshBasicMaterial({ map: p0, side: THREE.BackSide, toneMapped: false });
      const flipPivot = new THREE.Group();
      flipPivot.position.z = 0.087; flipPivot.visible = false;
      const flipFront = new THREE.Mesh(flipGeometry, flipFrontMaterial);
      const flipBack = new THREE.Mesh(flipBackGeometry, flipBackMaterial);
      flipFront.castShadow = true; flipBack.castShadow = true; flipBack.position.z = -0.001;
      flipPivot.add(flipFront, flipBack);
      book.add(flipPivot);

      const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 0.85), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.72 }));
      contactShadow.position.set(0, -1.17, -0.32);
      scene.add(contactShadow);

      S = {
        book, camera, closedSpine: spine, contactShadow, coverAnimation: null, coverPivot, foldShadow,
        flipBackGeometry, flipBackMaterial, flipBasePositions, flipFrontMaterial, flipGeometry, flipPivot,
        fitClosed: 5, fitOpen: 5, isOpen: false, leftMaterial: leftMat, leftPage, leftStack, loadPage,
        pageIndex: 0, pageTextures: textures,
        reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        rightMaterial: rightMat, turnAnimation: null
      };

      const resize = () => {
        const w = Math.max(canvasHost.clientWidth, 280);
        const h = Math.max(canvasHost.clientHeight, 300);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        S.fitClosed = fitDistance(2.05, 2.46, camera, 1.18);
        S.fitOpen = fitDistance(3.86, 2.5, camera, camera.aspect < 1.05 ? 1.14 : 1.16);
        if (!S.coverAnimation) camera.position.z = S.isOpen ? S.fitOpen : S.fitClosed;
      };
      new ResizeObserver(resize).observe(canvasHost);
      new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(canvasHost);
      resize();
      ready = true;
      renderUI();
      loadPage(2); loadPage(3);

      const tick = (now) => {
        if (!visible) { raf = requestAnimationFrame(tick); return; }
        const s = S;
        if (s.coverAnimation) {
          const dur = s.reducedMotion ? 1 : 1180;
          const a = Math.min((now - s.coverAnimation.startedAt) / dur, 1);
          const t = ease(a);
          const l = s.coverAnimation.closing ? 1 - t : t;
          s.coverPivot.rotation.y = -Math.PI * l;
          s.book.position.x = -0.88 * (1 - l);
          s.book.position.y = 0.1 * (1 - l);
          s.book.rotation.set(BASE.x - 0.035 * l, BASE.y * (1 - l), BASE.z * (1 - l));
          s.camera.position.z = THREE.MathUtils.lerp(s.fitClosed, s.fitOpen, l);
          s.leftStack.visible = l > 0.34;
          s.closedSpine.visible = l < 0.16;
          s.foldShadow.visible = l > 0.72;
          s.contactShadow.scale.x = THREE.MathUtils.lerp(0.62, 1, l);
          if (a === 1) {
            s.isOpen = !s.coverAnimation.closing;
            s.leftPage.visible = s.isOpen;
            s.coverPivot.position.z = s.isOpen ? -0.105 : 0.095;
            s.coverAnimation = null;
            isOpenUI = s.isOpen; busy = false; renderUI();
          }
        } else if (!s.isOpen && !s.reducedMotion) {
          const sway = Math.sin(42e-5 * now) * THREE.MathUtils.degToRad(0.45);
          s.book.rotation.x = BASE.x + pointer.y * THREE.MathUtils.degToRad(0.8);
          s.book.rotation.y = BASE.y + pointer.x * THREE.MathUtils.degToRad(1.2) + sway;
        }
        if (s.turnAnimation) {
          const dur = s.reducedMotion ? 1 : 920;
          const a = Math.min((now - s.turnAnimation.startedAt) / dur, 1);
          const t = ease(a);
          s.flipPivot.rotation.y = THREE.MathUtils.lerp(s.turnAnimation.from, s.turnAnimation.to, t);
          bendFlip(s, t);
          if (a === 1) {
            s.pageIndex = s.turnAnimation.targetPage;
            s.leftMaterial.map = s.pageTextures.get(s.pageIndex) || null;
            s.rightMaterial.map = s.pageTextures.get(s.pageIndex + 1) || null;
            s.leftMaterial.needsUpdate = true;
            s.rightMaterial.needsUpdate = true;
            s.turnAnimation = null;
            s.flipPivot.visible = false;
            resetFlip(s);
            uiPage = s.pageIndex; busy = false; renderUI();
            if (s.pageIndex + 3 < pages.length) { s.loadPage(s.pageIndex + 2); s.loadPage(s.pageIndex + 3); }
          }
        }
        renderer.render(scene, camera);
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    } catch (err) {
      showFallback();
    }
  }

  function openBook() {
    const s = S;
    if (!s || s.coverAnimation || s.isOpen) return;
    s.coverAnimation = { closing: false, startedAt: performance.now() };
    busy = true; renderUI();
  }
  function closeBook() {
    const s = S;
    if (!s || s.coverAnimation || s.turnAnimation || !s.isOpen) return;
    Promise.all([s.loadPage(0), s.loadPage(1)]).then(([a, b]) => {
      s.pageIndex = 0;
      s.leftMaterial.map = a; s.rightMaterial.map = b;
      s.leftMaterial.needsUpdate = true; s.rightMaterial.needsUpdate = true;
      s.leftPage.visible = false;
      s.coverPivot.position.z = 0.095;
      s.coverAnimation = { closing: true, startedAt: performance.now() };
      uiPage = 0; busy = true; renderUI();
    });
  }
  async function turn(dir) {
    const s = S;
    if (!s || !s.isOpen || s.turnAnimation || s.coverAnimation) return;
    const next = dir === "next";
    const target = s.pageIndex + (next ? 2 : -2);
    if (target < 0 || target + 1 >= pages.length) return;
    busy = true; renderUI();
    const [tl, tr, cl, cr] = await Promise.all([s.loadPage(target), s.loadPage(target + 1), s.loadPage(s.pageIndex), s.loadPage(s.pageIndex + 1)]);
    if (next) {
      s.rightMaterial.map = tr;
      s.flipFrontMaterial.map = cr;
      s.flipBackMaterial.map = tl;
      s.flipPivot.rotation.y = 0;
      s.turnAnimation = { from: 0, startedAt: performance.now(), targetPage: target, to: -Math.PI };
    } else {
      s.leftMaterial.map = tl;
      s.flipFrontMaterial.map = cl;
      s.flipBackMaterial.map = tr;
      s.flipPivot.rotation.y = -Math.PI;
      s.turnAnimation = { from: -Math.PI, startedAt: performance.now(), targetPage: target, to: 0 };
    }
    s.rightMaterial.needsUpdate = true;
    s.leftMaterial.needsUpdate = true;
    s.flipFrontMaterial.needsUpdate = true;
    s.flipBackMaterial.needsUpdate = true;
    resetFlip(s);
    s.flipPivot.visible = true;
  }

  // Eventos
  openBtn.addEventListener("click", openBook);
  closeBtn.addEventListener("click", closeBook);
  prevBtn.addEventListener("click", () => turn("previous"));
  nextBtn.addEventListener("click", () => turn("next"));
  stage.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") turn("next");
    if (e.key === "ArrowLeft") turn("previous");
    if ((e.key === "Enter" || e.key === " ") && !isOpenUI) openBook();
  });
  stage.addEventListener("pointerleave", () => { pointer.x = 0; pointer.y = 0; });
  stage.addEventListener("pointermove", (e) => {
    if (isOpenUI || busy) return;
    const r = stage.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width - 0.5) * 2;
    pointer.y = ((e.clientY - r.top) / r.height - 0.5) * 2;
  });
  stage.addEventListener("touchstart", (e) => {
    const t = e.changedTouches[0];
    touchStart = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    const a = touchStart, t = e.changedTouches[0];
    touchStart = null;
    if (!a || !isOpenUI || busy) return;
    const dx = t.clientX - a.x, dy = t.clientY - a.y;
    if (Math.abs(dx) >= 42 && Math.abs(dx) >= 1.1 * Math.abs(dy)) turn(dx < 0 ? "next" : "previous");
  });
  stage.addEventListener("wheel", (e) => {
    if (!isOpenUI || busy || Math.abs(e.deltaX) < Math.abs(e.deltaY) || Math.abs(e.deltaX) < 24) return;
    const now = performance.now();
    if (now - lastWheel < 950) return;
    lastWheel = now;
    turn(e.deltaX > 0 ? "next" : "previous");
  }, { passive: true });

  renderUI();

  // Inicia cuando se acerca al viewport
  const lazy = new IntersectionObserver(([e]) => {
    if (e.isIntersecting) { lazy.disconnect(); start(); }
  }, { rootMargin: "420px 0px" });
  lazy.observe(canvasHost);
}
