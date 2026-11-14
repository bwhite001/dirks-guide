// Progress lives only in this browser (see storage.js). Nothing is sent anywhere.
const $ = id => document.getElementById(id);
const state = Object.assign({ done: {}, quiz: {}, last: null }, Store.get("progress", {}));
const save = () => Store.set("progress", state);
const tracked = [...document.querySelectorAll(".toc a[data-track]")];

function paint() {
  for (const a of tracked) a.classList.toggle("ticked", !!state.done[a.hash.slice(1)]);
  for (const box of document.querySelectorAll("[data-done]")) box.checked = !!state.done[box.dataset.done];
  for (const ul of document.querySelectorAll(".toc ul")) {
    const links = [...ul.querySelectorAll("a[data-track]")], c = ul.previousElementSibling.querySelector(".count");
    if (c) c.textContent = `${links.filter(a => a.classList.contains("ticked")).length} of ${links.length}`;
  }
  const n = tracked.filter(a => state.done[a.hash.slice(1)]).length;
  $("progfill").style.width = `${(100 * n) / tracked.length}%`;
  $("progtxt").textContent = `${n} of ${tracked.length} done`;
}

document.addEventListener("change", e => {
  const slug = e.target.dataset.done;
  if (!slug) return;
  if (e.target.checked) state.done[slug] = true; else delete state.done[slug];
  save(); paint();
});

// Quizzes: each option becomes a big button; Dirk's explanation shows once you pick.
for (const [slug, key] of Object.entries(GUIDE.answers)) {
  const sec = $(slug), picked = (state.quiz[slug] ||= {});
  const score = document.createElement("p");
  score.className = "score"; score.setAttribute("aria-live", "polite");
  sec.querySelector(".done-row").before(score);
  const show = () => {
    const tried = Object.keys(picked).length;
    const right = Object.entries(picked).filter(([q, l]) => key[q - 1]?.letter === l).length;
    score.textContent = tried ? `${right} right so far, ${tried} of ${key.length} answered` : "";
    if (tried === key.length && !state.done[slug]) { state.done[slug] = true; save(); paint(); }
  };
  const mark = (ol, letter) => {
    const ans = key[ol.dataset.q - 1];
    for (const b of ol.querySelectorAll(".opt")) {
      const r = b.dataset.letter === ans.letter, w = b.dataset.letter === letter && !r;
      b.classList.toggle("right", r); b.classList.toggle("wrong", w);
      b.setAttribute("aria-pressed", b.dataset.letter === letter);
      b.querySelector(".mk").textContent = r ? "✓" : w ? "✗" : "";
    }
    let why = ol.nextElementSibling;
    if (!why?.classList.contains("explain")) {
      why = document.createElement("div"); why.className = "explain"; why.setAttribute("aria-live", "polite"); ol.after(why);
    }
    why.innerHTML = (letter === ans.letter ? '<span class="ok">✓ Spot on.</span> ' : '<span class="no">✗ Not quite.</span> ') + ans.html;
  };
  for (const ol of sec.querySelectorAll("ol[data-q]")) {
    for (const li of ol.querySelectorAll("li")) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "opt"; b.dataset.letter = li.dataset.letter; b.setAttribute("aria-pressed", "false");
      b.innerHTML = `<span class="l">${li.dataset.letter}</span><span>${li.innerHTML}</span><span class="mk" aria-hidden="true"></span>`;
      b.addEventListener("click", () => { picked[ol.dataset.q] = b.dataset.letter; save(); mark(ol, b.dataset.letter); show(); });
      li.replaceChildren(b);
    }
    if (picked[ol.dataset.q]) mark(ol, picked[ol.dataset.q]);
  }
  show();
}

// Remember the lesson on screen so the next visit can pick up there.
const lastVisit = state.last;
const here = new IntersectionObserver(entries => {
  if (!deck.on) for (const en of entries) if (en.isIntersecting) { state.last = en.target.id; save(); }
}, { rootMargin: "-70px 0px -70% 0px" });
document.querySelectorAll("main > section[data-entry]").forEach(s => here.observe(s));
if (lastVisit && GUIDE.titles[lastVisit] && !location.hash) {
  $("resume-txt").textContent = `You were up to ${GUIDE.titles[lastVisit]}.`;
  $("resume-go").href = "#" + lastVisit;
  $("resume").classList.remove("hide");
}

// ---- Phones: one slide at a time ----
// A slide starts at each part of a lesson (section), quiz question (div.q) or, on plain pages, heading (h2).
// Text before the first one joins the first slide, so a quiz intro sits with question 1.
const entries = [...document.querySelectorAll("main > section[data-entry]")];
const deck = { on: false, e: -1, i: 0 };

function slidesOf(entry) {
  const kids = [...entry.children];
  const head = kids.filter(k => k.matches(".kicker, h1, .subtitle"));
  const tail = kids.filter(k => k.matches(".done-row, .score"));
  let body = kids.filter(k => !head.includes(k) && !tail.includes(k));
  if (entry.classList.contains("page") && body.length === 1 && body[0].tagName === "SECTION") body = [...body[0].children];
  const slides = [];
  for (const el of body) {
    const cut = el.matches("section, div.q, h2");
    if (!slides.length || (cut && slides.at(-1).some(x => x.matches("section, div.q, h2")))) slides.push([]);
    slides.at(-1).push(el);
  }
  if (!slides.length) slides.push([]);
  slides[0].unshift(...head);
  slides.at(-1).push(...tail);
  return slides;
}

function show(e, i = 0) {
  deck.e = e; deck.i = i;
  document.body.classList.toggle("deck-open", e >= 0);
  $("contents").classList.toggle("off", e >= 0);
  $("resume").classList.toggle("off", e >= 0);
  entries.forEach((en, n) => en.classList.toggle("off", n !== e));
  if (e >= 0) {
    const entry = entries[e], slides = slidesOf(entry);
    slides.forEach((els, n) => els.forEach(el => el.classList.toggle("off", n !== i)));
    $("d-pos").textContent = `${GUIDE.titles[entry.id]} · ${i + 1} of ${slides.length}`;
    $("d-prev").disabled = e === 0 && i === 0;
    $("d-next").disabled = e === entries.length - 1 && i === slides.length - 1;
    $("d-next").textContent = i === slides.length - 1 ? "Next lesson ›" : "Next ›";
    state.last = entry.id; state.lastSlide = i; save();
    history.replaceState(null, "", "#" + entry.id);
  }
  scrollTo(0, 0);
}

function step(d) {
  if (deck.e < 0) return;
  const n = slidesOf(entries[deck.e]).length, i = deck.i + d;
  if (i >= 0 && i < n) show(deck.e, i);
  else if (d > 0 && deck.e < entries.length - 1) show(deck.e + 1, 0);
  else if (d < 0 && deck.e > 0) show(deck.e - 1, slidesOf(entries[deck.e - 1]).length - 1);
}

function route() {
  // A link straight to a lesson counts as being there, even before smooth scrolling arrives
  if (entries.some(en => "#" + en.id === location.hash)) { state.last = location.hash.slice(1); save(); }
  if (!deck.on) return;
  const e = entries.findIndex(en => "#" + en.id === location.hash);
  if (e >= 0) show(e, 0);
  else if (location.hash !== "#main") show(-1);
}

function setDeck(on) {
  deck.on = on;
  document.body.classList.toggle("deck", on);
  if (on) return route();
  route();
  document.body.classList.remove("deck-open");
  document.querySelectorAll(".off").forEach(el => el.classList.remove("off"));
  if (deck.e >= 0) entries[deck.e].scrollIntoView();
}

$("d-prev").onclick = () => step(-1);
$("d-next").onclick = () => step(1);
addEventListener("hashchange", route);
addEventListener("keydown", e => {
  if (!deck.on || deck.e < 0 || e.target.matches("input, textarea, select")) return;
  if (e.key === "ArrowRight") step(1);
  if (e.key === "ArrowLeft") step(-1);
});
let touch = null;
$("main").addEventListener("touchstart", e => {
  touch = e.target.closest("table") ? null : [e.touches[0].clientX, e.touches[0].clientY];
}, { passive: true });
$("main").addEventListener("touchend", e => {
  if (!touch || !deck.on) return;
  const dx = e.changedTouches[0].clientX - touch[0], dy = e.changedTouches[0].clientY - touch[1];
  if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
});
$("resume-go").addEventListener("click", e => {
  const n = entries.findIndex(en => en.id === lastVisit);
  if (deck.on && n >= 0) { e.preventDefault(); show(n, Math.min(state.lastSlide || 0, slidesOf(entries[n]).length - 1)); }
});
const phone = matchMedia("(max-width: 700px)");
phone.addEventListener("change", () => setDeck(phone.matches));

$("nostore").classList.toggle("hide", Store.available());
$("reset").onclick = () => $("reset-confirm").classList.remove("hide");
$("reset-no").onclick = () => $("reset-confirm").classList.add("hide");
$("reset-yes").onclick = () => { Store.remove("progress"); location.hash = ""; location.reload(); };

paint();
setDeck(phone.matches);
