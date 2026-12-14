(function () {
  "use strict";

  var state = { jobs: [], generated: null, q: "", country: "", city: "", level: "", type: "", sort: "new" };
  var el = function (id) { return document.getElementById(id); };

  function norm(s) {
    return (s || "")
      .toString()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  var AR_MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

  function iso(d) { return d.toISOString().slice(0, 10); }

  function whenLabel(dateStr) {
    if (!dateStr) return "";
    var d = new Date(dateStr + "T00:00:00");
    if (isNaN(d)) return "";
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var days = Math.round((today - d) / 86400000);
    if (days <= 0) return "نُشرت اليوم";
    if (days === 1) return "نُشرت أمس";
    if (days === 2) return "نُشرت قبل يومين";
    if (days <= 10) return "نُشرت قبل " + days + " أيام";
    return "نُشرت " + d.getDate() + " " + AR_MONTHS[d.getMonth()] + " " + d.getFullYear();
  }

  function esc(s) {
    return (s == null ? "" : String(s)).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function safeUrl(u) {
    return typeof u === "string" && /^https:\/\//i.test(u) ? u : "";
  }

  function passes(j) {
    if (state.country && j.country !== state.country) return false;
    if (state.city && j.city !== state.city) return false;
    if (state.level && j.level !== state.level) return false;
    if (state.type && j.type !== state.type) return false;
    if (state.q) {
      var hay = norm([j.title, j.title_en, j.company, j.city, j.country_ar, j.type, j.level, j.summary].join(" "));
      var needle = norm(state.q);
      var words = needle.split(" ").filter(Boolean);
      for (var i = 0; i < words.length; i++) { if (hay.indexOf(words[i]) === -1) return false; }
    }
    return true;
  }

  function fillSelect(sel, values, keepFirst) {
    var current = sel.value;
    var head = sel.options[0] ? sel.options[0].outerHTML : "";
    sel.innerHTML = head;
    values.forEach(function (v) {
      var o = document.createElement("option");
      o.value = v; o.textContent = v;
      sel.appendChild(o);
    });
    if (values.indexOf(current) !== -1) sel.value = current;
    else if (keepFirst) sel.value = "";
  }

  function refreshSelects() {
    var scope = state.jobs.filter(function (j) { return !state.country || j.country === state.country; });
    var cities = {}, types = {};
    scope.forEach(function (j) { if (j.city) cities[j.city] = (cities[j.city] || 0) + 1; if (j.type) types[j.type] = 1; });
    var cityList = Object.keys(cities).sort(function (a, b) { return cities[b] - cities[a]; });
    fillSelect(el("city"), cityList, true);
    fillSelect(el("type"), Object.keys(types).sort(), true);
  }

  function card(j) {
    var url = safeUrl(j.url);
    var isNew = (function () {
      var d = new Date(j.date + "T00:00:00");
      if (isNaN(d)) return false;
      var today = new Date(); today.setHours(0, 0, 0, 0);
      return Math.round((today - d) / 86400000) <= 2;
    })();
    var parts = [];
    parts.push('<article class="job">');
    parts.push('<div class="job-top">');
    parts.push('<span class="badge">' + esc(j.source || "إعلان") + "</span>");
    parts.push('<span class="badge lvl">' + esc(j.level || "غير محدد") + "</span>");
    if (isNew) parts.push('<span class="badge new">جديد</span>');
    parts.push("</div>");
    parts.push("<h3>" + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener nofollow">' + esc(j.title) + "</a>" : esc(j.title)) + "</h3>");
    parts.push('<div class="meta"><b>' + esc(j.company) + "</b><span>·</span><span>" + esc(j.city || j.country_ar) + "، " + esc(j.country_ar) + "</span></div>");
    if (j.summary) parts.push('<p class="sum">' + esc(j.summary) + "</p>");
    parts.push('<div class="job-foot"><span class="when">' + esc(whenLabel(j.date)) + (j.type ? " · " + esc(j.type) : "") + "</span>");
    parts.push(url ? '<a class="go" href="' + esc(url) + '" target="_blank" rel="noopener nofollow">التفاصيل والتقديم ↗</a>' : "");
    parts.push("</div></article>");
    return parts.join("");
  }

  function render() {
    var list = state.jobs.filter(passes);
    list.sort(function (a, b) {
      var x = a.date || "", y = b.date || "";
      return state.sort === "old" ? (x < y ? -1 : x > y ? 1 : 0) : (x > y ? -1 : x < y ? 1 : 0);
    });
    el("jobs").innerHTML = list.map(card).join("");
    el("empty").hidden = list.length !== 0;
    el("result-count").textContent = list.length + " وظيفة" + (list.length !== state.jobs.length ? " من " + state.jobs.length : "");

    var chips = [];
    if (state.country) chips.push(state.country === "SA" ? "السعودية" : "مصر");
    if (state.city) chips.push(state.city);
    if (state.level) chips.push(state.level);
    if (state.type) chips.push(state.type);
    if (state.q) chips.push('«' + state.q + '»');
    el("active-filters").textContent = chips.length ? "فلتر: " + chips.join(" · ") : "";
    syncUrl();
  }

  function syncUrl() {
    var p = new URLSearchParams();
    ["q", "country", "city", "level", "type", "sort"].forEach(function (k) {
      if (state[k] && !(k === "sort" && state[k] === "new")) p.set(k, state[k]);
    });
    var qs = p.toString();
    history.replaceState(null, "", qs ? "?" + qs : location.pathname);
  }

  function readUrl() {
    var p = new URLSearchParams(location.search);
    ["q", "country", "city", "level", "type", "sort"].forEach(function (k) {
      if (p.get(k)) state[k] = p.get(k);
    });
  }

  function stats() {
    var now = new Date(); now.setHours(0, 0, 0, 0);
    var fresh = state.jobs.filter(function (j) {
      var d = new Date(j.date + "T00:00:00");
      return !isNaN(d) && Math.round((now - d) / 86400000) <= 3;
    }).length;
    el("stat-total").textContent = state.jobs.length;
    el("stat-sa").textContent = state.jobs.filter(function (j) { return j.country === "SA"; }).length;
    el("stat-eg").textContent = state.jobs.filter(function (j) { return j.country === "EG"; }).length;
    el("stat-new").textContent = fresh;
    if (state.generated) {
      var d = new Date(state.generated);
      var t = isNaN(d) ? "" : d.toLocaleDateString("ar-EG", { day: "numeric", month: "long" });
      el("stamp").textContent = "آخر تحديث: " + (t || "اليوم");
    }
  }

  function bind() {
    el("q").addEventListener("input", function (e) { state.q = e.target.value.trim(); render(); });
    el("btn-clear").addEventListener("click", function () {
      state.q = ""; state.city = ""; state.level = ""; state.type = ""; state.country = "";
      el("q").value = ""; el("level").value = ""; el("city").value = ""; el("type").value = "";
      document.querySelectorAll("#country-chips .chip").forEach(function (c) { c.classList.toggle("on", c.dataset.country === ""); });
      refreshSelects(); render();
    });
    document.querySelectorAll("#country-chips .chip").forEach(function (c) {
      c.addEventListener("click", function () {
        state.country = c.dataset.country || "";
        document.querySelectorAll("#country-chips .chip").forEach(function (x) { x.classList.toggle("on", x === c); });
        state.city = ""; refreshSelects(); render();
      });
    });
    ["city", "level", "type", "sort"].forEach(function (k) {
      el(k).addEventListener("change", function (e) { state[k] = e.target.value; render(); });
    });
  }

  function boot() {
    readUrl();
    bind();
    fetch("jobs.json", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("jobs.json " + r.status); return r.json(); })
      .then(function (data) {
        state.jobs = (data.jobs || []).filter(function (j) { return j && j.title && j.url; });
        state.generated = data.generated_at || null;
        if (state.q) el("q").value = state.q;
        if (state.level) el("level").value = state.level;
        if (state.country) document.querySelectorAll("#country-chips .chip").forEach(function (x) { x.classList.toggle("on", x.dataset.country === state.country); });
        refreshSelects();
        if (state.city) el("city").value = state.city;
        if (state.type) el("type").value = state.type;
        el("sort").value = state.sort;
        stats(); render();
      })
      .catch(function (err) {
        el("stamp").textContent = "تعذّر تحميل القايمة";
        el("empty").hidden = false;
        el("empty").textContent = "مش قادرين نحمّل قايمة الوظائف دلوقتي. جرّب تحديث الصفحة بعد شوية.";
        console.error(err);
      });
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
