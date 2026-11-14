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
  for (const en of entries) if (en.isIntersecting) { state.last = en.target.id; save(); }
}, { rootMargin: "-70px 0px -70% 0px" });
document.querySelectorAll("main > section[data-entry]").forEach(s => here.observe(s));
if (lastVisit && GUIDE.titles[lastVisit] && !location.hash) {
  $("resume-txt").textContent = `You were up to ${GUIDE.titles[lastVisit]}.`;
  $("resume-go").href = "#" + lastVisit;
  $("resume").classList.remove("hide");
}

$("nostore").classList.toggle("hide", Store.available());
$("reset").onclick = () => $("reset-confirm").classList.remove("hide");
$("reset-no").onclick = () => $("reset-confirm").classList.add("hide");
$("reset-yes").onclick = () => { Store.remove("progress"); location.hash = ""; location.reload(); };

paint();
