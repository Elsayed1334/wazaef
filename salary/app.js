(function () {
  "use strict";
  var jobs = [], country = "";
  var el = function (id) { return document.getElementById(id); };
  function esc(s) { return (s == null ? "" : String(s)).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function mid(s) { return Math.round((s.min + s.max) / 2); }
  function cur(code) { return code === "EG" ? "ج.م" : "ر.س"; }
  function fmt(n) { return n.toLocaleString("en-US"); }
  function build() {
    var list = jobs.filter(function (j) { return j.salary && (!country || j.country === country); });
    var byCity = {};
    list.forEach(function (j) {
      var k = j.country + "|" + (j.city || "غير محدد");
      (byCity[k] = byCity[k] || []).push(j);
    });
    var rows = Object.keys(byCity).map(function (k) {
      var arr = byCity[k], vals = arr.map(function (j) { return mid(j.salary); }).sort(function (a, b) { return a - b; });
      var avg = Math.round(vals.reduce(function (a, b) { return a + b; }, 0) / vals.length);
      return { key: k, country: arr[0].country, city: arr[0].city || "غير محدد", n: arr.length, avg: avg, lo: vals[0], hi: vals[vals.length - 1], sample: arr[0] };
    }).sort(function (a, b) { return b.n - a.n || b.avg - a.avg; });

    var html = "";
    ["SA", "EG"].forEach(function (c) {
      if (country && country !== c) return;
      var group = rows.filter(function (r) { return r.country === c; });
      if (!group.length) return;
      html += '<h3 class="sub-h">' + (c === "SA" ? "السعودية" : "مصر") + " — " + cur(c) + "</h3>";
      html += '<div class="qa-list">';
      group.forEach(function (r) {
        var enough = r.n >= 3;
        html += '<article class="qa"><div class="qa-top"><span class="badge">' + esc(r.city) + '</span><span class="badge lvl">' + r.n + " إعلان</span></div>";
        if (enough) {
          html += "<h3>متوسط " + fmt(r.avg) + " " + cur(c) + " · المدى " + fmt(r.lo) + " – " + fmt(r.hi) + "</h3>";
        } else {
          html += "<h3>بيانات غير كافية (أقل من ٣ إعلانات) · المعلن: " + fmt(r.lo) + (r.hi !== r.lo ? " – " + fmt(r.hi) : "") + " " + cur(c) + "</h3>";
        }
        html += '<p>محسوب من ' + r.n + " إعلان" + (r.n === 1 ? "" : "ات") + " فيها راتب مذكور في " + esc(r.city) + ". مثال: " + esc(r.sample.title) + " — " + esc(r.sample.salary.raw) + ' · <a href="' + esc(r.sample.url) + '" target="_blank" rel="noopener nofollow">صفحة الإعلان</a></p></article>';
      });
      html += "</div>";
    });
    el("tables").innerHTML = html || '<p class="empty">مفيش إعلانات فيها راتب معلن للبلد ده دلوقتي.</p>';

    el("s-ads").textContent = list.length;
    el("s-cities").textContent = rows.filter(function (r) { return r.n >= 3; }).length;
    function avgOf(c) {
      var v = list.filter(function (j) { return j.country === c; }).map(function (j) { return mid(j.salary); });
      return v.length ? fmt(Math.round(v.reduce(function (a, b) { return a + b; }, 0) / v.length)) : "—";
    }
    el("s-sa").textContent = avgOf("SA");
    el("s-eg").textContent = avgOf("EG");
  }
  document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll("#country-chips .chip").forEach(function (c) {
      c.addEventListener("click", function () {
        country = c.dataset.country || "";
        document.querySelectorAll("#country-chips .chip").forEach(function (x) { x.classList.toggle("on", x === c); });
        build();
      });
    });
    fetch("../jobs.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) { return r.json(); })
      .then(function (d) { jobs = d.jobs || []; build(); })
      .catch(function () { el("tables").innerHTML = '<p class="empty">تعذّر تحميل البيانات.</p>'; });
  });
})();
