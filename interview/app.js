(function () {
  "use strict";
  var QA = (window.MIHNA_QA || []).slice();
  var state = { q: "", level: "", topic: "" };
  var el = function (id) { return document.getElementById(id); };
  function norm(s) {
    return (s || "").toString().replace(/[\u064B-\u0652\u0670]/g, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .toLowerCase().replace(/\s+/g, " ").trim();
  }
  function esc(s) {
    return (s == null ? "" : String(s)).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function passes(item) {
    if (state.level && item.level !== state.level) return false;
    if (state.topic && item.topic !== state.topic) return false;
    if (state.q) {
      var hay = norm(item.q + " " + item.a + " " + item.topic);
      var w = norm(state.q).split(" ").filter(Boolean);
      for (var i = 0; i < w.length; i++) if (hay.indexOf(w[i]) === -1) return false;
    }
    return true;
  }
  function render() {
    var list = QA.filter(passes);
    el("qa").innerHTML = list.map(function (x, i) {
      return '<article class="qa"><div class="qa-top"><span class="badge lvl">' + esc(x.level) + '</span><span class="badge">' + esc(x.topic) + "</span></div>" +
        "<h3>" + esc(x.q) + "</h3><p>" + esc(x.a) + "</p></article>";
    }).join("");
    el("empty").hidden = list.length !== 0;
    el("result-count").textContent = list.length + " سؤال" + (list.length !== QA.length ? " من " + QA.length : "");
  }
  function stats() {
    el("stat-total").textContent = QA.length;
    el("stat-entry").textContent = QA.filter(function (x) { return x.level === "مبتدئ"; }).length;
    el("stat-mid").textContent = QA.filter(function (x) { return x.level === "متوسط"; }).length;
    el("stat-senior").textContent = QA.filter(function (x) { return x.level === "خبير"; }).length;
    var topics = {}, sel = el("topic");
    QA.forEach(function (x) { topics[x.topic] = (topics[x.topic] || 0) + 1; });
    Object.keys(topics).forEach(function (t) {
      var o = document.createElement("option"); o.value = t; o.textContent = t + " (" + topics[t] + ")"; sel.appendChild(o);
    });
  }
  function bind() {
    el("q").addEventListener("input", function (e) { state.q = e.target.value.trim(); render(); });
    el("btn-clear").addEventListener("click", function () {
      state.q = ""; state.level = ""; state.topic = ""; el("q").value = ""; el("topic").value = "";
      document.querySelectorAll("#level-chips .chip").forEach(function (c) { c.classList.toggle("on", c.dataset.level === ""); });
      render();
    });
    document.querySelectorAll("#level-chips .chip").forEach(function (c) {
      c.addEventListener("click", function () {
        state.level = c.dataset.level || "";
        document.querySelectorAll("#level-chips .chip").forEach(function (x) { x.classList.toggle("on", x === c); });
        render();
      });
    });
    el("topic").addEventListener("change", function (e) { state.topic = e.target.value; render(); });
  }
  document.addEventListener("DOMContentLoaded", function () { stats(); bind(); render(); });
})();
