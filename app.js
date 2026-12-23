"use strict";
(async () => {
  const $ = s => document.querySelector(s);
  const NB = "\u00a0";
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const nn = id => String(id).padStart(2, "0");
  const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? b : c;
  const filled = v => v && !v.startsWith("[");
  const store = {
    get(area, key, def) { try { return JSON.parse(window[area].getItem(key)) ?? def; } catch { return def; } },
    set(area, key, v) { try { window[area].setItem(key, JSON.stringify(v)); } catch { /* хранилище недоступно */ } }
  };

  let data;
  try {
    const r = await fetch("products.json");
    if (!r.ok) throw new Error(r.status);
    data = await r.json();
  } catch (e) {
    console.error(e);
    $("#list").innerHTML = `<p class="loading">Каталог не загрузился. Проверьте интернет и обновите страницу.</p>`;
    return;
  }
  const byId = new Map(data.products.map(p => [p.id, p]));

  /* ---------- Круг, разрезанный на порции ---------- */
  function pie(n, { px, cut = 5, fill = "var(--gold)" } = {}) {
    const fills = [].concat(fill), pt = i => {
      const a = 2 * Math.PI * i / n - Math.PI / 2;
      return `${(49 * Math.cos(a)).toFixed(2)} ${(49 * Math.sin(a)).toFixed(2)}`;
    };
    let body = "";
    if (fills.length === 1) body = `<circle r="49" fill="${esc(fills[0])}"/>`;
    else for (let i = 0; i < n; i++) body += `<path d="M0 0L${pt(i)}A49 49 0 0 1 ${pt(i + 1)}Z" fill="${esc(fills[Math.floor(i * fills.length / n)])}"/>`;
    let cuts = "";
    for (let i = 0; i < n; i++) cuts += `M0 0L${pt(i)}`;
    return `<svg class="dial" viewBox="-50 -50 100 100" ${px ? `width="${px}" height="${px}"` : ""} aria-hidden="true">${body}<path d="${cuts}" fill="none" style="stroke:var(--cut)" stroke-width="${cut}"/></svg>`;
  }
  const dial = s => pie(s.portions, { px: s.weight < 900 ? 25 : 33 });

  /* ---------- Переходы ---------- */
  // Плавная смена состояния страницы. Без поддержки в браузере или при «меньше движения» меняем сразу.
  function smooth(update, after) {
    if (!document.startViewTransition || calm.matches) { update(); after?.(); return false; }
    const t = document.startViewTransition(update);
    t.ready.catch(() => {});
    t.finished.catch(() => {}).then(() => after?.());
    return true;
  }
  const onScreen = el => { const r = el?.getBoundingClientRect(); return !!r && r.width > 0 && r.bottom > 0 && r.top < innerHeight; };
  const seen = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add("seen"); seen.unobserve(e.target); }
  }), { rootMargin: "0px 0px -8% 0px" });
  const watchPhotos = root => root.querySelectorAll(".photo:not(.seen)").forEach(p => seen.observe(p));

  /* ---------- Тексты размеров ---------- */
  const portions = s => (s.portionWeight ? `${s.portions}${NB}×${NB}${s.portionWeight}${NB}г` : s.portions) + `${NB}порц.`;
  const pack = s => `уп.${NB}${s.pack}${NB}шт`;
  const price = s => s.price == null ? "" : `${s.price.toLocaleString("ru-RU")}${NB}${data.currency}`;
  const sizeList = p => `<ul class="sizes">${p.sizes.map(s =>
    `<li><span class="d">${dial(s)}</span><span><b>${s.weight}${NB}г</b> · ${portions(s)} <small>${pack(s)}${price(s) ? `, ${price(s)}` : ""}</small></span></li>`).join("")}</ul>`;

  /* ---------- Фото: img/NN-*.webp, затем photos/NN.jpg, затем заглушка ---------- */
  const photo = (p, sizes, eager) => `<span class="photo">${pie(p.sizes[0].portions, { cut: 1.4, fill: p.tone })}<i aria-hidden="true">[фото ${nn(p.id)}.jpg]</i>
    <img data-id="${nn(p.id)}" src="img/${nn(p.id)}-1200.webp" srcset="${[480, 1200].map(w => `img/${nn(p.id)}-${w}.webp ${w}w`).join(",")}" sizes="${sizes}" alt="${esc(p.name)}" width="960" height="960" decoding="async" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'}></span>`;
  document.addEventListener("load", e => { if (e.target.matches?.(".photo img")) e.target.parentNode.classList.add("on"); }, true);
  document.addEventListener("error", e => {
    const t = e.target;
    if (!t.matches?.(".photo img")) return;
    if (t.srcset) { t.removeAttribute("srcset"); t.src = `photos/${t.dataset.id}.jpg`; }
    else { t.parentNode.classList.add("none"); t.remove(); }
  }, true);

  for (const box of document.querySelectorAll("[data-logo]")) {
    const img = new Image();
        img.alt = "Ayla’s Cake";
    img.onload = () => box.replaceChildren(img);
    img.onerror = () => { box.innerHTML = "<span>[logo.png]</span>"; };
    img.src = "logo.png";
  }

  /* ---------- Каталог ---------- */
  const badge = p => p.new ? `<span class="new">Новинка</span>` : "";
  const card = p => `<article class="card">${photo(p, "(max-width:760px) 50vw, 40vw")}${badge(p)}<h3><button type="button" data-open="${p.id}">${esc(p.name)}</button></h3>${sizeList(p)}<p class="mark" data-mark="${p.id}"></p></article>`;
  const spread = (p, flip) => `<article class="spread${flip ? " flip" : ""}">${photo(p, "(max-width:760px) 100vw, 58vw")}<div class="spread-text">${badge(p)}<h3><button type="button" data-open="${p.id}">${esc(p.name)}</button></h3><p>${esc(p.description)}</p>${sizeList(p)}<p class="mark" data-mark="${p.id}"></p><button type="button" class="btn" data-open="${p.id}" aria-label="Выбрать размер и количество: ${esc(p.name)}">Выбрать размер и количество</button></div></article>`;

  // Каждая 6-я или 7-я позиция — разворот; между ними ряды по две и три карточки разной ширины.
  function layout(items) {
    const n = items.length, k = Math.floor(n / 6), rest = n - 6 * k;
    const extra = rest && rest <= k ? rest : 0, plan = [];
    for (let i = 0; i < k; i++) plan.push(...(i < extra ? [2, 2, 2] : i % 2 ? [3, 2] : [2, 3]), "spread");
    if (rest && !extra) plan.push(...{ 1: [1], 2: [2], 3: [3], 4: [2, 2], 5: [2, 3] }[rest]);
    let at = 0, html = "";
    const turn = { 2: 0, 3: 0, spread: 0 };
    for (const step of plan) {
      const flip = turn[step]++ % 2;
      if (step === "spread") html += spread(items[at++], flip);
      else {
        html += `<div class="row ${["", "one", "pair", "trio"][step]}${flip ? " flip" : ""}">${items.slice(at, at + step).map(card).join("")}</div>`;
        at += step;
      }
    }
    return html;
  }

  const filter = { new: false, size: null };
  const passes = p => (!filter.new || p.new) && (!filter.size || p.sizes.some(s => s.weight === filter.size));
  let watcher;

  function render() {
    const active = filter.new || filter.size, shown = data.products.filter(passes);
    const groups = data.sections.map(s => ({ ...s, items: shown.filter(p => p.section === s.id) }));
    $("#nav").innerHTML = groups.filter(g => g.items.length).map(g => `<a href="#${g.id}">${esc(g.name)} <span>${g.items.length}</span></a>`).join("") + `<i class="slider" aria-hidden="true"></i>`;
    $("#list").innerHTML = groups.filter(g => g.items.length).map((g, i) => {
      const c = byId.get(g.cover), n = g.items.length;
      const text = `<div class="cover-text"><h2 id="h-${g.id}">${esc(g.name)}</h2><p>${n} ${plural(n, "позиция", "позиции", "позиций")}</p>`;
      return `<section class="section" id="${g.id}" aria-labelledby="h-${g.id}">${active || !c
        ? `<div class="cover plain">${text}</div></div>`
        : `<div class="cover${i % 2 ? " flip" : n < 5 ? " small" : ""}">${text}<button type="button" class="cap" data-open="${c.id}">На фото: ${esc(c.name)}</button></div><div class="cover-photo">${photo(c, "(max-width:760px) 95vw, 58vw")}</div></div>`}${layout(g.items)}</section>`;
    }).join("");
    $("#found").innerHTML = active ? `${shown.length ? `Показано ${shown.length} из ${data.products.length}` : "Таких десертов нет"}<button type="button" data-reset>Сбросить фильтры</button>` : "";
    for (const b of document.querySelectorAll("[data-filter]"))
      b.setAttribute("aria-pressed", b.dataset.filter === "new" ? filter.new : filter.size === +b.dataset.filter);

    watchPhotos($("#list"));
    marks();
    watcher?.disconnect();
    watcher = new IntersectionObserver(es => {
      for (const e of es) {
        const a = $(`#nav a[href="#${e.target.id}"]`);
        if (!a) continue;
        if (e.isIntersecting) {
          a.setAttribute("aria-current", "true");
          const nav = $("#nav");
          nav.scrollTo({ left: a.offsetLeft - 24, behavior: calm.matches ? "auto" : "smooth" });
        } else a.removeAttribute("aria-current");
      }
      const now = $("#nav [aria-current]"), slider = $("#nav .slider");
      if (now) { slider.style.width = `${now.offsetWidth}px`; slider.style.transform = `translateX(${now.offsetLeft}px)`; }
      else $("#nav").scrollLeft = 0;
      slider.style.opacity = now ? 1 : 0;
    }, { rootMargin: "-40% 0px -59% 0px" });
    document.querySelectorAll(".section").forEach(s => watcher.observe(s));
  }

  function setFilter(change) {
    smooth(() => {
      Object.assign(filter, change);
      render();
      const top = $("#found").getBoundingClientRect().top;
      if (top < 0) scrollTo({ top: scrollY + top - $(".bar").offsetHeight, behavior: "instant" });
    });
  }

  /* ---------- Панель десерта ---------- */
  const panel = $("#panel");
  let open = null; // { p, size, packs }

  const packsText = n => `${n}${NB}уп.`;
  const inCart = () => cart.find(l => l.id === open.p.id && l.weight === open.p.sizes[open.size].weight);
  // Одно и то же фото «переезжает» из карточки в панель и обратно.
  let from = null;
  const name = (el, v) => { if (el) el.style.viewTransitionName = v; };
  function openPanel(id, trigger) {
    if (!byId.has(id) || panel.open) return;
    from = trigger?.closest(".card,.spread,.cover,.hero")?.querySelector(".photo.on") || null;
    const start = onScreen(from) ? from : null, src = from?.querySelector("img")?.currentSrc;
    name(start, "dish");
    panel.classList.toggle("vt", !!document.startViewTransition && !calm.matches);
    smooth(() => {
      name(start, "");
      fillPanel(id);
      const ph = panel.querySelector(".photo");
      ph.classList.add("seen");
      if (src) ph.style.backgroundImage = `url("${src}")`;
      panel.showModal();
      panel.scrollTop = 0;
      if (start) name(ph, "dish");
    }, () => name(panel.querySelector(".photo"), ""));
  }
  function closePanel() {
    if (!panel.open) return;
    const ph = panel.querySelector(".photo"), both = onScreen(ph) && from?.isConnected && onScreen(from);
    if (both) name(ph, "dish");
    smooth(() => { name(ph, ""); panel.close(); if (both) name(from, "dish"); }, () => name(from, ""));
  }
  panel.addEventListener("cancel", e => { e.preventDefault(); closePanel(); });

  function fillPanel(id) {
    const p = byId.get(id);
    const pre = filter.size ? p.sizes.findIndex(s => s.weight === filter.size) : 0;
    open = { p, size: Math.max(0, pre), packs: 1 };
    $("#panel-body").innerHTML = `<div class="close"><button type="button" data-close>Закрыть</button></div>${photo(p, "(max-width:760px) 100vw, 560px", true)}
      <div class="panel-text">${badge(p)}<h2 id="panel-title">${esc(p.name)}</h2><p class="desc">${esc(p.description)}</p>
      <div class="choose"><div class="big" id="big"></div><fieldset><legend>Размер</legend>${p.sizes.map((s, i) =>
        `<label><input type="radio" name="size" value="${i}"${i === open.size ? " checked" : ""}><span>${s.weight}${NB}г · ${portions(s)}<small>${pack(s)}${price(s) ? `, ${price(s)}` : ""}</small></span></label>`).join("")}</fieldset></div>
      <div class="buy"><div class="add"><div class="step" role="group" aria-label="Количество упаковок"><button type="button" data-packs="-1" aria-label="Меньше">−</button><label class="qty"><input id="packs" inputmode="numeric" maxlength="3" aria-label="Упаковок"> уп.</label><button type="button" data-packs="1" aria-label="Больше">+</button></div>
      <button type="button" class="btn gold" id="add">В заявку</button></div><p class="note" id="panel-note" role="status"></p></div></div>`;
    drawBig(false);
    drawPacks();
  }
  function drawBig(turn) {
    const s = open.p.sizes[open.size], big = $("#big");
    big.innerHTML = pie(s.portions, { cut: 1.6 });
    const svg = big.firstChild, w = s.weight < 900 ? "78%" : "100%";
    svg.style.width = svg.style.height = w;
    if (turn && !calm.matches) svg.animate([{ transform: "rotate(-120deg)" }, { transform: "none" }], { duration: 1600, easing: "cubic-bezier(.2,.6,.2,1)" });
  }
  function drawPacks() {
    const s = open.p.sizes[open.size], had = inCart();
    $("#packs").value = open.packs;
    $("#panel-note").textContent = `${packsText(open.packs)} = ${open.packs * s.pack}${NB}шт.` + (had ? ` Уже в заявке: ${packsText(had.packs)}` : "");
  }
  panel.addEventListener("input", e => {
    if (e.target.id !== "packs") return;
    e.target.value = e.target.value.replace(/\D/g, "");
    if (+e.target.value) { open.packs = +e.target.value; drawPacks(); }
  });
  panel.addEventListener("change", e => {
    if (e.target.id === "packs") drawPacks();
    if (e.target.name === "size") { open.size = +e.target.value; drawBig(true); drawPacks(); }
  });
  panel.addEventListener("click", e => {
    if (e.target === panel || e.target.closest("[data-close]")) return closePanel();
    const step = e.target.closest("[data-packs]");
    if (step) { open.packs = Math.min(999, Math.max(1, open.packs + +step.dataset.packs)); drawPacks(); }
    if (e.target.closest("#add")) {
      const had = inCart();
      if (had) had.packs = Math.min(999, had.packs + open.packs);
      else cart.push({ id: open.p.id, weight: open.p.sizes[open.size].weight, packs: open.packs });
      open.packs = 1;
      saveCart();
      $("#packs").value = 1;
      const add = $("#add");
      add.textContent = "Добавлено";
      add.classList.add("ok");
      clearTimeout(add.timer);
      add.timer = setTimeout(() => { add.textContent = "В заявку"; add.classList.remove("ok"); }, 1800);
      $("#panel-note").textContent = `Добавлено. В заявке: ${packsText(inCart().packs)}`;
    }
  });

  /* ---------- Заявка ---------- */
  const find = l => { const p = byId.get(l.id), s = p?.sizes.find(x => x.weight === l.weight); return s && { p, s }; };
  const clean = list => Array.isArray(list) ? list.filter(l => l && find(l) && l.packs > 0) : [];
  let cart = clean(store.get("localStorage", "ayla-cart", []));
  let last = store.get("localStorage", "ayla-last", null); // последняя отправленная: { date, lines }
  const fields = ["name", "phone", "place", "note"].map(k => $(`#f-${k}`));
  const total = list => list.reduce((n, l) => n + l.packs, 0);
  const summary = list => `${list.length} ${plural(list.length, "позиция", "позиции", "позиций")}, ${packsText(total(list))}`;
  const today = () => new Date().toLocaleDateString("ru-RU");

  function marks() {
    for (const el of document.querySelectorAll("[data-mark]")) {
      const n = total(cart.filter(l => l.id === +el.dataset.mark));
      el.textContent = n ? `В заявке: ${packsText(n)}` : "";
    }
  }

  // Короткий номер, чтобы и покупатель, и производство говорили об одной заявке.
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), n => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32]).join("");
  let id = newId();
  function message() {
    const [name, phone, place, note] = fields.map(f => f.value.trim());
    const lines = cart.map((l, i) => {
      const { p, s } = find(l);
      return `${i + 1}. ${p.name}, ${s.weight} г, ${portions(s)}: *${l.packs} уп.* (${l.packs * s.pack} шт)`;
    });
    return [`*${lines.length ? "Заявка" : "Вопрос"} с сайта Ayla’s Cake № ${id}*, ${today()}`, "",
      ...(lines.length ? [...lines, `Всего: ${summary(cart)}`, ""] : []),
      `Имя: ${name}`, `Телефон: ${phone}`, ...(place ? [`Заведение: ${place}`] : []), ...(note ? [`Комментарий: ${note}`] : [])]
      .join("\n").replace(/\u00a0/g, " ").trim();
  }
  function link() {
    const n = filled(data.contacts.whatsapp) ? data.contacts.whatsapp.replace(/\D/g, "") : "";
    const text = message(), href = `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
    $("#send").href = $("#resend").href = href;
    $("#preview").textContent = text.replace(/\*/g, "");
    $("#sent-long").hidden = href.length < 6000;
  }

  const lineHtml = (l, i) => {
    const { p, s } = find(l), name = esc(p.name);
    return `<div class="line"><span>${dial(s)}</span><div><h3>${name}</h3><p>${s.weight}${NB}г · ${portions(s)}, ${pack(s)}</p><p>Итого ${l.packs * s.pack}${NB}шт</p></div>
      <div class="side"><div class="step" role="group" aria-label="Количество: ${name}, ${s.weight} г"><button type="button" data-line="${i}" data-d="-1" aria-label="Меньше"${l.packs < 2 ? " disabled" : ""}>−</button><label class="qty"><input inputmode="numeric" maxlength="3" data-qty="${i}" value="${l.packs}" aria-label="Упаковок"> уп.</label><button type="button" data-line="${i}" data-d="1" aria-label="Больше">+</button></div>
      <button type="button" class="rm" data-rm="${i}" aria-label="Убрать: ${name}, ${s.weight} г">Убрать</button></div></div>`;
  };
  let undo = null;
  function saveCart() {
    store.set("localStorage", "ayla-cart", cart);
    const n = cart.length, prev = clean(last?.lines);
    $("#cart").innerHTML = (n
      ? cart.map(lineHtml).join("") + `<p class="total">Всего: ${summary(cart)}</p><a class="btn" href="#catalog">Добавить ещё десерты</a>`
      : `<p class="empty">Здесь появятся десерты, которые вы выберете. Откройте любой в каталоге и нажмите «В заявку». Или напишите вопрос в комментарии.</p><a class="btn" href="#catalog">Смотреть каталог</a>${prev.length
        ? `<div class="again"><p>Прошлая заявка${last.date ? ` от ${esc(last.date)}` : ""}: ${summary(prev)}</p><button type="button" class="btn" data-again>Повторить заявку</button></div>` : ""}`)
      + (undo ? `<p class="undo" role="status">Убрано: ${esc(find(undo.line).p.name)} <button type="button" class="text-btn" data-undo>Вернуть</button></p>` : "");
    $("[data-count]").textContent = n ? `:${NB}${n}` : "";
    $("#dock").innerHTML = `Перейти к заявке <span>${summary(cart)}</span>`;
    $("#note-hint").textContent = n ? "необязательно" : "или ваш вопрос";
    marks();
    dock();
    link();
  }
  let requestSeen = false;
  const dock = () => $("#dock").classList.toggle("up", !!cart.length && !requestSeen);
  new IntersectionObserver(([e]) => { requestSeen = e.isIntersecting || e.boundingClientRect.top < 0; dock(); }).observe($("#request"));

  const setPacks = (i, n) => { cart[i].packs = Math.min(999, Math.max(1, n)); undo = null; saveCart(); };
  $("#cart").addEventListener("click", async e => {
    const b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.rm) {
      const i = +b.dataset.rm, row = b.closest(".line"), line = cart[i];
      if (!line || row.dataset.gone) return;
      row.dataset.gone = 1;
      cart = cart.filter(l => l !== line);
      undo = { line, i };
      if (!calm.matches) {
        row.style.overflow = "hidden";
        await row.animate([{ height: `${row.offsetHeight}px`, opacity: 1 }, { height: 0, opacity: 0, paddingBlock: 0 }], { duration: 320, easing: "ease" }).finished.catch(() => {});
      }
      saveCart();
      $("[data-undo]")?.focus({ preventScroll: true });
    } else if ("undo" in b.dataset) {
      cart.splice(undo.i, 0, undo.line);
      const i = Math.min(undo.i, cart.length - 1);
      undo = null;
      saveCart();
      appear($("#cart").children[i]);
      $(`#cart [data-rm="${i}"]`)?.focus({ preventScroll: true });
    } else if ("again" in b.dataset) {
      cart = clean(last?.lines).map(l => ({ ...l }));
      undo = null;
      smooth(saveCart, () => $("#cart .rm")?.focus({ preventScroll: true }));
    } else {
      const { line, d } = b.dataset;
      setPacks(+line, cart[line].packs + +d);
      const same = $(`#cart [data-line="${line}"][data-d="${d}"]`);
      (same.disabled ? $(`#cart [data-line="${line}"][data-d="1"]`) : same).focus({ preventScroll: true });
    }
  });
  $("#cart").addEventListener("input", e => { e.target.value = e.target.value.replace(/\D/g, ""); });
  $("#cart").addEventListener("change", e => {
    const i = e.target.dataset.qty;
    // ждём, чтобы перерисовка не съела нажатие, из-за которого поле потеряло фокус
    if (i !== undefined) { cart[i].packs = Math.max(1, +e.target.value || cart[i].packs); setTimeout(saveCart, 150); }
  });
  function appear(el) { if (el && !calm.matches) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: "ease" }); }

  /* ---------- Форма и отправка ---------- */
  // Имя, телефон и заведение запоминаются на устройстве, чтобы не вводить их в следующий раз.
  const draft = store.get("localStorage", "ayla-form", []);
  fields.forEach((f, i) => { if (typeof draft[i] === "string") f.value = draft[i]; });
  const saveForm = () => { store.set("localStorage", "ayla-form", fields.map(f => f.value)); link(); };

  function formatPhone(v) {
    let d = v.replace(/\D/g, "");
    if (d.length === 10 && !v.trim().startsWith("+")) d = `7${d}`;
    if (d.length === 11 && d[0] === "8") d = `7${d.slice(1)}`;
    return d.length === 11 && d[0] === "7" ? `+7 ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7, 9)} ${d.slice(9)}` : v.trim();
  }
  const phoneOk = v => { const n = formatPhone(v), d = n.replace(/\D/g, "").length; return n.startsWith("+7") ? d === 11 : d >= 10 && d <= 15; };
  const checks = [
    v => v ? "" : "Напишите, как к вам обращаться",
    v => phoneOk(v) ? "" : "Проверьте номер: нужен полный, с кодом",
    () => "",
    v => cart.length || v ? "" : "Добавьте десерты в заявку или напишите вопрос"
  ];
  function check(i) {
    const f = fields[i], text = checks[i](f.value.trim()), out = $(`#${f.id.replace("f-", "e-")}`);
    if (out) { f.setAttribute("aria-invalid", !!text); out.textContent = text; }
    return !text;
  }
  $("#form").addEventListener("input", e => {
    const i = fields.indexOf(e.target);
    if (i < 0) return;
    if (e.target.getAttribute("aria-invalid") === "true") check(i);
    saveForm();
  });
  fields[1].addEventListener("blur", () => {
    if (!fields[1].value.trim()) return;
    fields[1].value = formatPhone(fields[1].value);
    check(1);
    saveForm();
  });
  $("#form").addEventListener("submit", e => e.preventDefault());

  const showSent = (on, target = on ? $("#sent-title") : fields[0]) => swap(on ? "#sent" : "#form", target);
  function swap(show, target) {
    smooth(() => {
      for (const s of ["#form", "#sent", "#received"]) $(s).hidden = s !== show;
      $("#copy-status").textContent = "";
    }, () => {
      const el = target;
      el.focus({ preventScroll: true });
      if (el.getBoundingClientRect().top < $(".bar").offsetHeight || el.getBoundingClientRect().bottom > innerHeight) el.scrollIntoView({ block: "center" });
    });
  }
  function ready() {
    fields[1].value = formatPhone(fields[1].value);
    saveForm();
    const bad = fields.filter((_, i) => !check(i));
    bad[0]?.focus();
    return !bad.length;
  }

  // Прямая отправка: работает, когда в products.json указан contacts.endpoint.
  const endpoint = data.contacts.endpoint, auto = $("#auto");
  function offerChat(on) { $("#send").hidden = $("#send-note").hidden = !on; }
  if (endpoint) { auto.hidden = false; offerChat(false); $("#send").classList.remove("gold"); }
  auto.addEventListener("click", async () => {
    if (auto.getAttribute("aria-busy") === "true" || !ready()) return;
    auto.setAttribute("aria-busy", "true");
    auto.textContent = "Отправляем…";
    $("#auto-error").textContent = "";
    let ok = false;
    const sentId = id;
    try {
      const r = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, text: message(), phone: fields[1].value, website: $("#website").value }),
        signal: AbortSignal.timeout(15000)
      });
      ok = r.ok && (await r.json()).ok === true;
    } catch (e) { console.warn("Заявка не ушла:", e.name); }
    auto.removeAttribute("aria-busy");
    auto.textContent = "Отправить заявку";
    if (!ok) {
      $("#auto-error").textContent = "Заявка не отправилась. Попробуйте ещё раз или отправьте её через чат WhatsApp.";
      offerChat(true);
      return;
    }
    offerChat(false);
    $("#received-title").textContent = `Заявка №${NB}${sentId} отправлена`;
    finish();
    swap("#received", $("#received-title"));
  });
  $("#new").addEventListener("click", () => swap("#form", $("#request-title")));

  $("#send").addEventListener("click", e => {
    if (!ready()) { e.preventDefault(); return; }
    setTimeout(() => showSent(true), 300); // ссылка успевает открыться
  });
  $("#edit").addEventListener("click", () => showSent(false));
  $("#copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(message()); $("#copy-status").textContent = "Текст скопирован. Вставьте его в чат."; }
    catch { $("#copy-status").textContent = "Браузер не разрешил копирование. Откройте WhatsApp ещё раз."; }
  });
  function finish() {
    if (cart.length) { last = { date: today(), lines: cart }; store.set("localStorage", "ayla-last", last); }
    cart = [];
    undo = null;
    fields[3].value = "";
    store.set("localStorage", "ayla-form", fields.map(f => f.value));
    id = newId();
    saveCart();
  }
  $("#done").addEventListener("click", () => { finish(); showSent(false, $("#request-title")); });

  /* ---------- Контакты ---------- */
  const c = data.contacts, li = (label, v, href) => !v ? "" : `<li><small>${label}</small>${filled(v) && href ? `<a href="${esc(href)}">${esc(v)}</a>` : esc(v)}</li>`;
  $("#wa-number").textContent = c.whatsapp;
  if (filled(c.phone)) $("#call").innerHTML = `Не открывается WhatsApp? Позвоните: <a href="tel:${esc(c.phone.replace(/[^\d+]/g, ""))}">${esc(c.phone)}</a>`;
  $("#contacts").innerHTML = li("Телефон", c.phone, `tel:${c.phone.replace(/[^\d+]/g, "")}`)
    + li("Instagram", c.instagram, `https://www.instagram.com/${c.instagram.replace(/^@/, "")}/`)
    + li("Адрес", c.address)
    + (c.pdf ? `<li><small>Каталог в PDF</small>${filled(c.pdf) ? `<a href="${esc(c.pdf)}">Открыть PDF</a>` : esc(c.pdf)}</li>` : "");

  /* ---------- Запуск ---------- */
  document.addEventListener("click", e => {
    const o = e.target.closest("[data-open]"), f = e.target.closest("[data-filter]");
    if (o) openPanel(+o.dataset.open, o);
    else if (f) {
      if (f.dataset.filter === "new") setFilter({ new: !filter.new });
      else setFilter({ size: filter.size === +f.dataset.filter ? null : +f.dataset.filter });
    } else if (e.target.closest("[data-reset]")) { setFilter({ new: false, size: null }); $("[data-filter]").focus({ preventScroll: true }); }
  });
  const h = byId.get(data.hero);
  if (h) $("#hero-photo").innerHTML = photo(h, "(max-width:760px) 90vw, 58vw", true) + `<button type="button" class="cap" data-open="${h.id}">На фото: ${esc(h.name)}</button>`;
  watchPhotos($(".hero"));
  render();
  saveCart();
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
})();
