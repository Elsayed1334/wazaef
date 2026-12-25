/* وظائف محاسبين — منطق الصفحة: فلترة، مطابقة السيرة، سجل التقديمات، خطاب التقديم */
(function () {
  "use strict";
  var LANG = window.WAZAEF_LANG === "en" ? "en" : "ar";
  var DATA_URL = window.WAZAEF_DATA || "jobs.json";
  var T = LANG === "en" ? {
    applied: "Applied", match: "Match", missing: "missing", noCv: "Add your CV to see matches",
    statuses: ["Applied", "Called", "Interview", "Rejected"], remove: "Remove", empty: "No applications yet — tap “Applied” on a job.",
    newJobs: "new jobs", updated: "Updated", copy: "Copy", copied: "Copied", dl: "Download", letterFor: "Cover letter for",
    cvSaved: "CV saved on this device", cvCleared: "CV removed", cvShort: "That text looks too short to analyse.",
    cvErr: "Could not read that file. Try DOCX/TXT or paste the text.", results: "jobs", of: "of",
    letterHi: "Dear Hiring Manager,", letterBody: "I am writing to apply for the {title} position at {company} in {city}. I have {years} years of accounting experience: daily entries, bank reconciliations, monthly closing, financial statements, payroll and receivables/payables, and I work with {tools}. I would welcome the chance to discuss how I can support your team.",
    letterEnd: "Kind regards,", noName: "[Your name]"
  } : {
    applied: "قدمت", match: "تطابق", missing: "ناقص عندك", noCv: "ارفع سيرتك عشان نشوف نسبة التطابق",
    statuses: ["قدمت", "اتصلوا", "مقابلة", "مرفوض"], remove: "شيل", empty: "لسه مسجلتش أي تقديم. دوس «قدمت» على أي وظيفة.",
    newJobs: "وظيفة جديدة", updated: "آخر تحديث", copy: "نسخ", copied: "اتنسخ", dl: "تنزيل", letterFor: "خطاب تقديم لـ",
    cvSaved: "السيرة اتحفظت على جهازك", cvCleared: "السيرة اتشالت", cvShort: "النص قصير جدًا للتحليل.",
    cvErr: "مش قادرين نقرا الملف ده. جرّب DOCX أو TXT أو الصق النص.", results: "وظيفة", of: "من",
    letterHi: "السلام عليكم ورحمة الله،", letterBody: "أتقدم لكم لوظيفة {title} في {company} — {city}. عندي خبرة {years} سنوات في المحاسبة: القيود والتسويات البنكية والإقفالات الشهرية والقوائم المالية والرواتب والذمم المدينة والدائنة، وأشتغل على {tools}. يسعدني أن أناقش معكم كيف أقدر أساعد فريقكم.",
    letterEnd: "وتفضلوا بقبول فائق الاحترام،", noName: "[اسمك]"
  };

  var CITY_EN = { "الرياض": "Riyadh", "جدة": "Jeddah", "مكة": "Makkah", "المدينة المنورة": "Madinah", "الدمام": "Dammam", "الخبر": "Khobar", "الشرقية": "Eastern Province", "القصيم": "Qassim", "حائل": "Hail", "أبها": "Abha", "القاهرة": "Cairo", "الجيزة": "Giza", "الإسكندرية": "Alexandria", "الغربية": "Gharbia", "القليوبية": "Qalyubia", "دمياط": "Damietta", "البحيرة": "Beheira", "المنوفية": "Monufia", "أسيوط": "Asyut", "سوهاج": "Sohag", "بورسعيد": "Port Said", "السويس": "Suez", "الإسماعيلية": "Ismailia", "الفيوم": "Fayoum", "بني سويف": "Beni Suef", "المنيا": "Minya", "قنا": "Qena", "الأقصر": "Luxor", "أسوان": "Aswan", "كفر الشيخ": "Kafr El Sheikh", "الشرقيه": "Sharqia" };

  var SKILLS = [
    ["excel", ["excel", "اكسل", "إكسل"]], ["quickbooks", ["quickbooks"]], ["sap", ["sap"]], ["odoo", ["odoo"]],
    ["erp", ["erp"]], ["ifrs", ["ifrs", "المعايير الدولية"]], ["zakat", ["zakat", "زكاة", "الزكوي", "الزكوية"]],
    ["vat", ["vat", "القيمة المضافة"]], ["tax", ["ضريبة", "ضرائب", "الضريبية", "tax"]],
    ["reconciliation", ["تسويات", "تسوية", "reconciliation"]], ["financial statements", ["القوائم المالية", "قوائم مالية", "financial statements"]],
    ["closing", ["الإقفالات", "الاقفالات", "إقفال", "الاقفال", "closing"]], ["payable", ["الدائنة", "الموردين", "payable"]],
    ["receivable", ["المدينة", "العملاء", "receivable"]], ["payroll", ["الرواتب", "payroll"]],
    ["cost accounting", ["محاسبة التكاليف", "cost accounting"]], ["audit", ["مراجعة", "تدقيق", "audit"]],
    ["inventory", ["المخزون", "المخازن", "inventory"]], ["fixed assets", ["الأصول الثابتة", "fixed assets"]],
    ["cash flow", ["التدفقات النقدية", "cash flow"]], ["budget", ["الموازنات", "الموازنة", "budget"]],
    ["oracle", ["oracle"]], ["power bi", ["power bi"]], ["qoyod", ["قيود", "qoyod"]], ["icdl", ["icdl"]],
    ["gaap", ["gaap"]], ["pos", ["نقاط البيع", "pos"]], ["e-archiving", ["الأرشفة الإلكترونية", "الارشفة الالكترونية", "archiving"]],
    ["data analysis", ["تحليل البيانات", "data analysis"]], ["cash management", ["إدارة النقدية", "النقدية", "cash management"]],
    ["tax returns", ["الإقرارات الضريبية", "الاقرارات الضريبية", "الاقرارات", "tax returns"]], ["balance sheet", ["الميزانية العمومية", "balance sheet"]], ["socpa", ["socpa", "الهيئة السعودية للمراجعين", "acca", "cma"]],
    ["english", ["الإنجليزية", "الانجليزية", "الانليزية", "english"]]
  ];

  var STOP = ("في من على عن الى إلى مع هذا هذه ذلك التي الذي اللي هو هي هم كل بعض او أو ثم قد كان كانت يكون تكون ليس غير بين عند حتى بعد قبل حول ضد نحو دون سوف لم لن ما لا ان أن إن أي كما لكن به له لها بهم علي عليه عليها هناك هنا نحن انا أنا انت أنت عمل وظيفة وظائف شركة مطلوب دوام كامل وقت الخ the and for with from that this are was were will would can could should have has had not but you your our their his her its about into over under more most other such than then them they we us it of to in on at by as or an is be been being").split(/\s+/);

  var SKILL_INDEX = {};
  SKILLS.forEach(function (s) { s[1].forEach(function (v) { SKILL_INDEX[norm(v)] = s[0]; }); });

  var state = { jobs: [], generated: null, q: "", country: "", city: "", level: "", type: "", sort: "new", minMatch: 0, cv: null, apps: {}, saved: {}, user: null, alert: null };
  var el = function (id) { return document.getElementById(id); };

  function norm(s) {
    return (s || "").toString().replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .toLowerCase().replace(/[^\w\u0600-\u06FF]+/g, " ").replace(/\s+/g, " ").trim();
  }
  function tokens(s) {
    var seen = {}, out = [];
    norm(s).split(" ").forEach(function (t) {
      if (t.length > 2 && STOP.indexOf(t) === -1 && !seen[t]) { seen[t] = 1; out.push(t); }
    });
    return out;
  }
  function skillsIn(text) {
    var n = " " + norm(text) + " ", out = {};
    Object.keys(SKILL_INDEX).forEach(function (k) { if (n.indexOf(k) !== -1) out[SKILL_INDEX[k]] = 1; });
    return Object.keys(out);
  }
  function esc(s) {
    return (s == null ? "" : String(s)).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function safeUrl(u) { return typeof u === "string" && /^https:\/\//i.test(u) ? u : ""; }

  /* ---------- account + storage (device-local, ready for cloud sync) ---------- */
  function acctKey(k) { return "wazaef.v2." + (state.user ? state.user.email.toLowerCase() : "guest") + "." + k; }
  function b64(buf) { var b = new Uint8Array(buf), o = ""; for (var i = 0; i < b.length; i++) o += String.fromCharCode(b[i]); return btoa(o); }
  function hashPass(pass, salt) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveBits"])
      .then(function (key) { return crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode(salt), iterations: 100000, hash: "SHA-256" }, key, 256); })
      .then(b64);
  }
  function migrateGuest(email) {
    var pre = "wazaef.v2." + email.toLowerCase() + ".";
    var gcv = lsGet("wazaef.v2.guest.cv", null), gapps = lsGet("wazaef.v2.guest.apps", {}), gsav = lsGet("wazaef.v2.guest.saved", {});
    if (gcv && !lsGet(pre + "cv", null)) lsSet(pre + "cv", gcv);
    if (gapps && Object.keys(gapps).length && !Object.keys(lsGet(pre + "apps", {})).length) lsSet(pre + "apps", gapps);
    if (gsav && Object.keys(gsav).length && !Object.keys(lsGet(pre + "saved", {})).length) lsSet(pre + "saved", gsav);
  }
  function accounts() { return lsGet("wazaef.accounts.v1", {}); }
  function setAccounts(a) { lsSet("wazaef.accounts.v1", a); }
  function currentAccount() { return lsGet("wazaef.session.v1", null); }
  function authMsg(t, ok) { var m = el("auth-msg"); if (!m) return; m.textContent = t; m.style.color = ok ? "#1f7a4d" : "#a33"; }
  function applyUser(user) {
    state.user = user || null;
    lsSet("wazaef.session.v1", state.user);
    loadCv(); loadApps(); loadSaved(); loadAlert();
    cvStatus(); render(); renderTracker(); renderSaved(); authUI();
  }
  function authUI() {
    var b = el("auth-btn");
    if (b) b.textContent = state.user ? state.user.email.split("@")[0] : (LANG === "en" ? "Sign in with email" : "دخول بالإيميل");
    var out = el("auth-out"); if (out) out.hidden = !state.user;
    var title = el("auth-title"); if (title) title.textContent = state.user ? (LANG === "en" ? "Your account" : "حسابك") : (LANG === "en" ? "Sign in with email" : "دخول بالإيميل");
  }

  /* ---------- storage (everything stays in this browser) ---------- */
  function lsGet(k, d) { try { return JSON.parse(localStorage.getItem(k) || "null") || d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function loadCv() { state.cv = lsGet(acctKey("cv"), lsGet("wazaef.cv.v1", null)); }
  function saveCv(text, name) {
    var t = (text || "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
    if (t.length < 60) return false;
    state.cv = { text: t, name: name || "", ts: Date.now(), tokens: tokens(t), skills: skillsIn(t) };
    lsSet(acctKey("cv"), state.cv);
    return true;
  }
  function clearCv() { state.cv = null; try { localStorage.removeItem(acctKey("cv")); localStorage.removeItem("wazaef.cv.v1"); } catch (e) {} }
  function loadApps() { state.apps = lsGet(acctKey("apps"), lsGet("wazaef.apps.v1", {})); }
  function saveApps() { lsSet(acctKey("apps"), state.apps); }
  function loadSaved() { state.saved = lsGet(acctKey("saved"), {}); }
  function saveSaved() { lsSet(acctKey("saved"), state.saved); }

  /* ---------- matching ---------- */
  function jobText(j) { return [j.title, j.title_en, j.summary, j.type, j.level, j.city, j.country_ar, j.company, j.experience_raw].join(" "); }
  function scoreJob(j) {
    if (!state.cv) return null;
    var cvSet = {}, cvSkills = state.cv.skills || [];
    (state.cv.tokens || []).forEach(function (t) { cvSet[t] = 1; });
    var jt = tokens(jobText(j)), jSkills = skillsIn(jobText(j));
    var hit = 0;
    jt.forEach(function (t) { if (cvSet[t]) hit++; });
    var tokenScore = jt.length ? hit / Math.min(jt.length, 30) : 0;
    var skillHit = 0;
    jSkills.forEach(function (sk) { if (cvSkills.indexOf(sk) !== -1) skillHit++; });
    var skillScore = jSkills.length ? skillHit / jSkills.length : 0;
    var tt = tokens((j.title || "") + " " + (j.title_en || "")), th = 0;
    tt.forEach(function (t) { if (cvSet[t]) th++; });
    var titleScore = tt.length ? th / tt.length : 0;
    var titlePart = 0.55 * titleScore + 0.45 * Math.min(1, tokenScore * 1.4);
    var base = jSkills.length
      ? Math.max(0.62 * skillScore + 0.23 * titleScore + 0.15 * Math.min(1, tokenScore * 1.4), titlePart * 0.85)
      : titlePart;
    if (/محاسب|accountant/i.test(j.title || "") && (cvSet["محاسب"] || cvSet["accountant"])) base = Math.max(base, 0.45);
    var bonus = Math.min(6, skillHit) * 0.02;
    var score = Math.round(100 * (base + bonus));
    var missing = jSkills.filter(function (sk) { return cvSkills.indexOf(sk) === -1; }).slice(0, 3);
    return { score: Math.max(10, Math.min(97, score)), missing: missing };
  }

  /* ---------- reading the CV file, in the browser ---------- */
  function pdfText(buf) {
    return new Promise(function (resolve, reject) {
      if (window.pdfjsLib) return resolve(window.pdfjsLib);
      var s = document.createElement("script");
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      s.onload = function () {
        try { window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js"; } catch (e) {}
        resolve(window.pdfjsLib);
      };
      s.onerror = reject;
      document.head.appendChild(s);
    }).then(function (lib) { return lib.getDocument({ data: buf }).promise; })
      .then(function (doc) {
        var out = [], chain = Promise.resolve();
        for (var i = 1; i <= doc.numPages; i++) {
          (function (n) {
            chain = chain.then(function () { return doc.getPage(n).then(function (p) { return p.getTextContent(); }) })
              .then(function (tc) { out.push(tc.items.map(function (it) { return it.str; }).join(" ")); });
          })(i);
        }
        return chain.then(function () { return out.join("\n"); });
      });
  }
  function docxText(buf) {
    var dv = new DataView(buf), u8 = new Uint8Array(buf), eocd = -1;
    for (var i = u8.length - 22; i >= 0 && i > u8.length - 66000; i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) return Promise.reject(new Error("zip"));
    var count = dv.getUint16(eocd + 10, true), off = dv.getUint32(eocd + 16, true);
    for (var k = 0; k < count; k++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      var method = dv.getUint16(off + 10, true), csize = dv.getUint32(off + 20, true);
      var nl = dv.getUint16(off + 28, true), xl = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true);
      var lho = dv.getUint32(off + 42, true);
      var name = new TextDecoder().decode(u8.subarray(off + 46, off + 46 + nl));
      if (name === "word/document.xml") {
        var lnl = dv.getUint16(lho + 26, true), lxl = dv.getUint16(lho + 28, true);
        var start = lho + 30 + lnl + lxl, data = u8.subarray(start, start + csize);
        var decode = function (bytes) {
          return new TextDecoder().decode(bytes).replace(/<\/w:p>/g, "\n").replace(/<w:tab\/>/g, " ")
            .replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
        };
        if (method === 0) return Promise.resolve(decode(data));
        if (typeof DecompressionStream === "undefined") return Promise.reject(new Error("no inflate"));
        var stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        return new Response(stream).arrayBuffer().then(function (ab) { return decode(new Uint8Array(ab)); });
      }
      off += 46 + nl + xl + cl;
    }
    return Promise.reject(new Error("no document.xml"));
  }
  function readFile(file) {
    var n = file.name || "";
    if (/\.pdf$/i.test(n)) return file.arrayBuffer().then(pdfText);
    if (/\.docx$/i.test(n)) return file.arrayBuffer().then(docxText);
    return file.text();
  }

  /* ---------- filters + rendering ---------- */
  function passes(j) {
    if (state.country && j.country !== state.country) return false;
    if (state.city && j.city !== state.city) return false;
    if (state.level && j.level !== state.level) return false;
    if (state.type && j.type !== state.type) return false;
    if (state.q) {
      var hay = norm([j.title, j.title_en, j.company, j.city, j.country_ar, j.type, j.level, j.summary].join(" "));
      var w = norm(state.q).split(" ").filter(Boolean);
      for (var i = 0; i < w.length; i++) if (hay.indexOf(w[i]) === -1) return false;
    }
    if (state.minMatch && state.cv) { var s = scoreJob(j); if (!s || s.score < state.minMatch) return false; }
    return true;
  }
  function fillSelect(sel, values) {
    var cur = sel.value, head = sel.options[0] ? sel.options[0].outerHTML : "";
    sel.innerHTML = head;
    values.forEach(function (v) { var o = document.createElement("option"); o.value = v; o.textContent = v; sel.appendChild(o); });
    sel.value = values.indexOf(cur) !== -1 ? cur : "";
  }
  function refreshSelects() {
    var scope = state.jobs.filter(function (j) { return !state.country || j.country === state.country; });
    var cities = {}, types = {};
    scope.forEach(function (j) { if (j.city) cities[j.city] = (cities[j.city] || 0) + 1; if (j.type) types[j.type] = 1; });
    fillSelect(el("city"), Object.keys(cities).sort(function (a, b) { return cities[b] - cities[a]; }));
    fillSelect(el("type"), Object.keys(types).sort());
  }
  function cityName(j) { return LANG === "en" ? (CITY_EN[j.city] || j.city || "") : (j.city || j.country_ar); }
  var COUNTRY_ORDER = ["SA", "AE", "KW", "QA", "BH", "OM", "EG", "JO", "PS", "LB", "SY", "IQ", "YE", "SD", "LY", "TN", "DZ", "MA", "MR"];
  var COUNTRY_EN = { SA: "Saudi Arabia", AE: "UAE", KW: "Kuwait", QA: "Qatar", BH: "Bahrain", OM: "Oman", EG: "Egypt", JO: "Jordan", PS: "Palestine", LB: "Lebanon", SY: "Syria", IQ: "Iraq", YE: "Yemen", SD: "Sudan", LY: "Libya", TN: "Tunisia", DZ: "Algeria", MA: "Morocco", MR: "Mauritania" };
  var COUNTRY_AR = { SA: "السعودية", AE: "الإمارات", KW: "الكويت", QA: "قطر", BH: "البحرين", OM: "عُمان", EG: "مصر", JO: "الأردن", PS: "فلسطين", LB: "لبنان", SY: "سوريا", IQ: "العراق", YE: "اليمن", SD: "السودان", LY: "ليبيا", TN: "تونس", DZ: "الجزائر", MA: "المغرب", MR: "موريتانيا" };
  function countryLabel(code) { return LANG === "en" ? (COUNTRY_EN[code] || code) : (COUNTRY_AR[code] || code); }
  function countryName(j) { return countryLabel(j.country) || j.country_ar || ""; }
  function renderCountryChips() {
    var box = document.querySelector("#country-chips");
    if (!box) return;
    var counts = {};
    state.jobs.forEach(function (j) { if (j.country) counts[j.country] = (counts[j.country] || 0) + 1; });
    var order = COUNTRY_ORDER.filter(function (c) { return counts[c]; });
    Object.keys(counts).forEach(function (c) { if (order.indexOf(c) < 0) order.push(c); });
    var html = '<button class="chip' + (state.country ? "" : " on") + '" data-country="" type="button">' + (LANG === "en" ? "All" : "الكل") + " (" + state.jobs.length + ")</button>";
    html += order.map(function (c) {
      return '<button class="chip' + (state.country === c ? " on" : "") + '" data-country="' + c + '" type="button">' + countryLabel(c) + " (" + counts[c] + ")</button>";
    }).join("");
    box.innerHTML = html;
    box.querySelectorAll(".chip").forEach(function (chip) {
      chip.addEventListener("click", function () {
        state.country = chip.dataset.country || "";
        state.city = ""; refreshSelects(); render();
      });
    });
  }
  function levelName(l) { return LANG === "en" ? ({ "مبتدئ": "Entry", "متوسط": "Mid", "خبير": "Senior" }[l] || l) : l; }
  function typeName(t) { return LANG === "en" ? ({ "دوام كامل": "Full-time", "دوام جزئي": "Part-time", "متدرب": "Internship", "عن بعد": "Remote" }[t] || t) : t; }
  function daysAgo(ds) {
    var d = new Date(ds + "T00:00:00");
    if (isNaN(d)) return 999;
    var t = new Date(); t.setHours(0, 0, 0, 0);
    return Math.round((t - d) / 86400000);
  }
  function whenLabel(ds) {
    var days = daysAgo(ds);
    if (LANG === "en") return days <= 0 ? "Posted today" : days === 1 ? "Posted yesterday" : days <= 10 ? "Posted " + days + " days ago" : "Posted " + ds;
    return days <= 0 ? "نُشرت اليوم" : days === 1 ? "نُشرت أمس" : days === 2 ? "نُشرت قبل يومين" : days <= 10 ? "نُشرت قبل " + days + " أيام" : "نُشرت " + ds;
  }
  function card(j) {
    var url = safeUrl(j.url);
    var title = (LANG === "en" && j.title_en) ? j.title_en : j.title;
    var s = scoreJob(j);
    var app = state.apps[j.id];
    var p = [];
    p.push('<article class="job" data-id="' + esc(j.id) + '">');
    p.push('<div class="job-top"><span class="badge">' + esc(j.source || "") + '</span><span class="badge lvl">' + esc(levelName(j.level)) + "</span>");
    if (daysAgo(j.date) <= 2) p.push('<span class="badge new">' + (LANG === "en" ? "New" : "جديد") + "</span>");
    if (s) p.push('<span class="badge match' + (s.score >= 60 ? " hi" : "") + '">' + T.match + " " + s.score + "%</span>");
    if (app) p.push('<span class="badge done">' + esc(T.statuses[app.status]) + "</span>");
    p.push("</div>");
    p.push("<h3>" + (url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener nofollow">' + esc(title) + "</a>" : esc(title)) + "</h3>");
    p.push('<div class="meta"><b>' + esc(j.company) + "</b><span>·</span><span>" + esc(cityName(j)) + ", " + esc(countryName(j)) + "</span></div>");
    if (j.summary) p.push('<p class="sum">' + esc(j.summary) + "</p>");
    if (s && s.missing.length) p.push('<p class="miss">' + T.missing + ": " + esc(s.missing.join(" · ")) + "</p>");
    p.push('<div class="job-foot"><span class="when">' + esc(whenLabel(j.date)) + (j.type ? " · " + esc(typeName(j.type)) : "") + "</span>");
    p.push('<span class="acts">');
    p.push('<button class="btn-mini applied' + (app ? " on" : "") + '" data-act="apply" data-id="' + esc(j.id) + '">' + T.applied + "</button>");
    p.push('<button class="btn-mini' + (state.saved[j.id] ? " on" : "") + '" data-act="save" data-id="' + esc(j.id) + '" title="' + (LANG === "en" ? "Save job" : "حفظ الوظيفة") + '">' + (state.saved[j.id] ? "★" : "☆") + "</button>");
    p.push('<button class="btn-mini" data-act="letter" data-id="' + esc(j.id) + '">' + (LANG === "en" ? "Letter" : "خطاب") + "</button>");
    p.push('<button class="btn-mini" data-act="analyze" data-id="' + esc(j.id) + '">' + (LANG === "en" ? "Gap" : "تحليل") + "</button>");
    if (url) p.push('<a class="go" href="' + esc(url) + '" target="_blank" rel="noopener nofollow">' + (LANG === "en" ? "Details ↗" : "التفاصيل والتقديم ↗") + "</a>");
    p.push("</span></div></article>");
    return p.join("");
  }
  function render() {
    var list = state.jobs.filter(passes);
    list.sort(function (a, b) {
      if (state.minMatch && state.cv) { var x = scoreJob(a).score, y = scoreJob(b).score; if (x !== y) return y - x; }
      return state.sort === "old" ? (a.date < b.date ? -1 : a.date > b.date ? 1 : 0) : (a.date > b.date ? -1 : a.date < b.date ? 1 : 0);
    });
    el("jobs").innerHTML = list.map(card).join("");
    el("empty").hidden = list.length !== 0;
    el("result-count").textContent = list.length + " " + T.results + (list.length !== state.jobs.length ? " " + T.of + " " + state.jobs.length : "");
    var chips = [];
    if (state.country) chips.push(countryLabel(state.country));
    if (state.city) chips.push(state.city);
    if (state.level) chips.push(levelName(state.level));
    if (state.type) chips.push(typeName(state.type));
    if (state.minMatch) chips.push(T.match + " ≥ " + state.minMatch + "%");
    if (state.q) chips.push("«" + state.q + "»");
    el("active-filters").textContent = chips.length ? (LANG === "en" ? "Filter: " : "فلتر: ") + chips.join(" · ") : "";
    renderCountryChips();
    syncUrl();
  }
  function syncUrl() {
    var p = new URLSearchParams();
    ["q", "country", "city", "level", "type", "sort", "minMatch"].forEach(function (k) {
      if (state[k] && !(k === "sort" && state[k] === "new")) p.set(k, state[k]);
    });
    var qs = p.toString();
    history.replaceState(null, "", qs ? "?" + qs : location.pathname);
  }

  /* ---------- applications tracker ---------- */
  function renderTracker() {
    var ids = Object.keys(state.apps);
    var counts = [0, 0, 0, 0];
    ids.forEach(function (id) { var a = state.apps[id]; if (a && counts[a.status] != null) counts[a.status]++; });
    el("trk-count").textContent = ids.length;
    for (var i = 0; i < 4; i++) { var c = el("trk-c" + i); if (c) c.textContent = counts[i]; }
    var box = el("trk-list");
    if (!ids.length) { box.innerHTML = '<p class="muted">' + T.empty + "</p>"; return; }
    var byId = {};
    state.jobs.forEach(function (j) { byId[j.id] = j; });
    ids.sort(function (a, b) { return (state.apps[b].ts || 0) - (state.apps[a].ts || 0); });
    box.innerHTML = ids.map(function (id) {
      var j = byId[id] || { title: "#" + id, company: "", url: "" }, a = state.apps[id];
      var opts = T.statuses.map(function (s, i) { return '<option value="' + i + '"' + (i === a.status ? " selected" : "") + ">" + s + "</option>"; }).join("");
      var d = new Date(a.ts || Date.now());
      return '<div class="trk-row"><div class="trk-main"><b>' + esc((LANG === "en" && j.title_en) ? j.title_en : j.title) + "</b><span>" + esc(j.company || "") + " · " + d.toLocaleDateString(LANG === "en" ? "en-GB" : "ar-EG") + "</span></div>" +
        '<select data-act="status" data-id="' + esc(id) + '">' + opts + "</select>" +
        '<button class="btn-mini" data-act="unapply" data-id="' + esc(id) + '">' + T.remove + "</button>" +
        (safeUrl(j.url) ? '<a class="btn-mini" href="' + esc(j.url) + '" target="_blank" rel="noopener nofollow">↗</a>' : "") + "</div>";
    }).join("");
  }

  function renderSaved() {
    var ids = Object.keys(state.saved || {});
    var c = el("sav-count"); if (c) c.textContent = ids.length;
    var box = el("sav-list"); if (!box) return;
    if (!ids.length) { box.innerHTML = '<p class="muted">' + (LANG === "en" ? "No saved jobs yet — tap ☆ on any job." : "مفيش وظائف محفوظة. دوس ☆ على أي وظيفة.") + "</p>"; return; }
    var byId = {};
    state.jobs.forEach(function (j) { byId[j.id] = j; });
    box.innerHTML = ids.map(function (id) {
      var j = byId[id] || { title: "#" + id, company: "", url: "" };
      return '<div class="trk-row"><div class="trk-main"><b>' + esc((LANG === "en" && j.title_en) ? j.title_en : j.title) + "</b><span>" + esc(j.company || "") + " · " + esc(j.city || "") + "</span></div>" +
        '<button class="btn-mini" data-act="unsave" data-id="' + esc(id) + '">' + T.remove + "</button>" +
        (safeUrl(j.url) ? '<a class="btn-mini" href="' + esc(j.url) + '" target="_blank" rel="noopener nofollow">↗</a>' : "") + "</div>";
    }).join("");
  }

  /* ---------- CV gap analysis ---------- */
  function jobYears(j) {
    var t = ((j.experience_raw || "") + " " + (j.summary || "")).replace(/[\u200e\u200f]/g, "").replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
    var m = t.match(/(\d{1,2})\s*(?:-|–|إلى|to)\s*(\d{1,2})/);
    if (m) return { min: parseInt(m[1], 10), max: parseInt(m[2], 10) };
    var s1 = t.match(/(\d{1,2})\s*(?:\+|سنة|سنوات|years)/);
    if (s1) return { min: parseInt(s1[1], 10), max: parseInt(s1[1], 10) };
    if (/مبتدئ|junior|entry/i.test(t)) return { min: 0, max: 1 };
    if (/senior|خبير|أول|كبير/i.test(t)) return { min: 4, max: 7 };
    return null;
  }
  var CERT_WORDS = [["SOCPA", /socpa|الهيئة السعودية للمراجعين|المحاسبين القانونيين/i], ["CMA", /\bcma\b/i], ["ACCA", /\bacca\b/i], ["CPA", /\bcpa\b/i], ["IFRS", /\bifrs\b/i], ["DipIFR", /dipifr/i]];
  function analyzeJob(j) {
    var s = scoreJob(j) || { score: 0, missing: [] };
    var cvTokens = {}, cvSkills = (state.cv && state.cv.skills) || [];
    ((state.cv && state.cv.tokens) || []).forEach(function (t) { cvTokens[t] = 1; });
    var jobToks = tokens(jobText(j));
    var missingWords = [];
    jobToks.forEach(function (t) {
      if (!cvTokens[t] && t.length > 3 && missingWords.indexOf(t) === -1) missingWords.push(t);
    });
    var jt = (jobText(j) + " " + (j.title || "")).toLowerCase();
    var certs = [];
    CERT_WORDS.forEach(function (c) { if (c[1].test(jt) && !c[1].test((state.cv && state.cv.text) || "")) certs.push(c[0]); });
    var need = jobYears(j), have = cvYears();
    var expGap = null;
    if (need && have !== null) {
      if (have < need.min) expGap = { need: need, have: have, short: true };
      else expGap = { need: need, have: have, short: false };
    } else if (need) expGap = { need: need, have: null, short: false };
    return { score: s.score, skills: s.missing || [], words: missingWords.slice(0, 6), certs: certs, expGap: expGap };
  }
  function openAnalysis(id) {
    var j = state.jobs.filter(function (x) { return x.id === id; })[0];
    if (!j) return;
    var a = analyzeJob(j);
    el("an-title").textContent = (LANG === "en" ? "CV gap for: " : "تحليل سيرتك مقابل: ") + ((LANG === "en" && j.title_en) ? j.title_en : j.title);
    var rows = [];
    rows.push('<div class="an-row"><span>' + (LANG === "en" ? "Match" : "نسبة التطابق") + '</span><b>' + a.score + "%</b></div>");
    if (!state.cv) rows.push('<p class="muted">' + (LANG === "en" ? "Upload your CV first (in the CV panel) to get a real gap analysis." : "ارفع سيرتك الأول من خانة «سيرتك الذاتية» عشان التحليل يبقى دقيق.") + "</p>");
    if (a.skills.length) rows.push('<div class="an-row"><span>' + (LANG === "en" ? "Skills to add" : "مهارات ناقصة") + '</span><b>' + esc(a.skills.map(skillName).join(" · ")) + "</b></div>");
    if (a.certs.length) rows.push('<div class="an-row"><span>' + (LANG === "en" ? "Certifications asked for" : "شهادات مطلوبة") + '</span><b>' + esc(a.certs.join(" · ")) + "</b></div>");
    if (a.expGap && a.expGap.need) rows.push('<div class="an-row"><span>' + (LANG === "en" ? "Experience" : "الخبرة") + '</span><b>' + (a.expGap.have !== null ? a.expGap.have : "?") + " / " + a.expGap.need.min + (a.expGap.need.max !== a.expGap.need.min ? "–" + a.expGap.need.max : "+") + (LANG === "en" ? " years" : " سنة") + (a.expGap.short ? (LANG === "en" ? " (short)" : " (أقل من المطلوب)") : "") + "</b></div>");
    if (a.words.length) rows.push('<div class="an-row"><span>' + (LANG === "en" ? "Keywords missing from your CV" : "كلمات مفتاحية ناقصة في سيرتك") + '</span><b dir="rtl">' + esc(a.words.join(" · ")) + "</b></div>");
    rows.push('<p class="cv-hint">' + (LANG === "en" ? "Add what is true about you to your CV, then re-upload it — nothing is sent anywhere." : "ضيف في سيرتك اللي إنت فعلاً بتعرفه، وارفعها تاني — كل حاجة بتتحسب على جهازك.") + "</p>");
    el("an-body").innerHTML = rows.join("");
    el("analysis").hidden = false;
    document.body.classList.add("modal-open");
  }

  /* ---------- job alerts (saved criteria) ---------- */
  function loadAlert() { state.alert = lsGet(acctKey("alert"), null); }
  function saveAlert(a) { state.alert = a; lsSet(acctKey("alert"), a); renderAlert(); }
  function currentCriteria() {
    return { country: state.country, city: state.city, level: state.level, type: state.type, q: state.q };
  }
  function criteriaText(c) {
    var p = [];
    if (c.country) p.push(c.country === "SA" ? (LANG === "en" ? "Saudi Arabia" : "السعودية") : (LANG === "en" ? "Egypt" : "مصر"));
    if (c.city) p.push(c.city);
    if (c.level) p.push(levelName(c.level));
    if (c.type) p.push(typeName(c.type));
    if (c.q) p.push("«" + c.q + "»");
    return p.length ? p.join(" · ") : (LANG === "en" ? "every new job" : "أي وظيفة جديدة");
  }
  function matchesCriteria(j, c) {
    if (c.country && j.country !== c.country) return false;
    if (c.city && j.city !== c.city) return false;
    if (c.level && j.level !== c.level) return false;
    if (c.type && j.type !== c.type) return false;
    if (c.q) {
      var hay = norm([j.title, j.title_en, j.company, j.city, j.summary].join(" "));
      var w = norm(c.q).split(" ").filter(Boolean);
      for (var i = 0; i < w.length; i++) if (hay.indexOf(w[i]) === -1) return false;
    }
    return true;
  }
  function alertMatches() {
    if (!state.alert || !state.alert.on) return [];
    var seen = {};
    (state.alert.seen || []).forEach(function (id) { seen[id] = 1; });
    return state.jobs.filter(function (j) { return matchesCriteria(j, state.alert.criteria) && !seen[j.id]; });
  }
  function renderAlert() {
    var st = el("alert-status"), info = el("alert-info"), tg = el("alert-toggle");
    if (!st) return;
    if (!state.alert) {
      st.textContent = LANG === "en" ? "No alert saved" : "مفيش تنبيه محفوظ";
      st.className = "cv-status";
      info.textContent = "";
      if (tg) tg.textContent = LANG === "en" ? "Turn on" : "تشغيل";
      return;
    }
    var n = alertMatches().length;
    st.textContent = (state.alert.on ? (LANG === "en" ? "On · " : "شغّال · ") : (LANG === "en" ? "Off · " : "موقوف · ")) + criteriaText(state.alert.criteria);
    st.className = "cv-status" + (state.alert.on ? " ok" : "");
    info.textContent = n ? (LANG === "en" ? n + " new matching jobs since you saved this alert." : n + " وظيفة مطابقة جديدة من وقت ما حفظت التنبيه.")
                         : (LANG === "en" ? "No new matches yet — we check every 15 minutes while the page is open." : "مفيش جديد لحد الآن — بنفحص كل ١٥ دقيقة طول ما الصفحة مفتوحة.");
    if (tg) tg.textContent = state.alert.on ? (LANG === "en" ? "Turn off" : "إيقاف") : (LANG === "en" ? "Turn on" : "تشغيل");
  }
  function markAlertSeen() {
    if (!state.alert) return;
    var ids = {};
    (state.alert.seen || []).forEach(function (i) { ids[i] = 1; });
    state.jobs.forEach(function (j) { if (matchesCriteria(j, state.alert.criteria)) ids[j.id] = 1; });
    state.alert.seen = Object.keys(ids).slice(-400);
    lsSet(acctKey("alert"), state.alert);
  }

  /* ---------- cover letter ---------- */
  var TOOL_KEYS = ["excel", "quickbooks", "qoyod", "erp", "sap", "odoo", "oracle", "power bi", "icdl"];
  var SKILL_AR = { "excel": "Excel", "quickbooks": "QuickBooks", "qoyod": "قيود", "erp": "ERP", "sap": "SAP", "odoo": "Odoo", "oracle": "Oracle", "power bi": "Power BI", "icdl": "ICDL", "ifrs": "IFRS", "zakat": "الزكاة", "vat": "ضريبة القيمة المضافة", "tax": "الضرائب", "tax returns": "الإقرارات الضريبية", "reconciliation": "التسويات البنكية", "financial statements": "القوائم المالية", "closing": "الإقفالات الشهرية", "payable": "الذمم الدائنة", "receivable": "الذمم المدينة", "payroll": "الرواتب", "cost accounting": "محاسبة التكاليف", "audit": "المراجعة", "inventory": "المخزون", "fixed assets": "الأصول الثابتة", "cash flow": "التدفقات النقدية", "budget": "الموازنات", "socpa": "SOCPA", "gaap": "GAAP", "pos": "نقاط البيع", "e-archiving": "الأرشفة الإلكترونية", "data analysis": "تحليل البيانات", "cash management": "إدارة النقدية", "balance sheet": "الميزانية العمومية", "english": "الإنجليزية" };
  function skillName(k) { return LANG === "en" ? k : (SKILL_AR[k] || k); }
  function cvYears() {
    var t = ((state.cv && state.cv.text) || "").replace(/[\u200e\u200f\u202a-\u202e]/g, "").replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
    var m = t.match(/(\d{1,2})\s*(?:\+|سنة|سنوات|سنين|years|yrs)/i);
    if (m) { var n = parseInt(m[1], 10); if (n > 0 && n < 40) return n; }
    var m2 = t.match(/(?:أكثر من|اكثر من|خبرة|experience|over|more than)[^\d]{0,20}(\d{1,2})/i);
    if (m2) { var n2 = parseInt(m2[1], 10); if (n2 > 0 && n2 < 40) return n2; }
    if (/تسع|تسعة|nine/i.test(t)) return 9;
    if (/عشر|ten/i.test(t)) return 10;
    return null;
  }
  function buildLetter(j) {
    var name = "";
    if (state.cv && state.cv.text) {
      var first = state.cv.text.split("\n")[0].split(/[|,–-]/)[0].trim();
      if (first.length > 2 && first.length < 40 && /[A-Za-z\u0600-\u06FF]/.test(first)) name = first;
    }
    var cvSkills = (state.cv && state.cv.skills) || [];
    var tools = TOOL_KEYS.filter(function (k) { return cvSkills.indexOf(k) !== -1; })
      .map(function (k) { return { "qoyod": LANG === "en" ? "Qoyod" : "قيود", "quickbooks": "QuickBooks", "excel": "Excel", "erp": "ERP", "sap": "SAP", "odoo": "Odoo", "oracle": "Oracle", "power bi": "Power BI", "icdl": "ICDL" }[k]; })
      .slice(0, 4);
    var years = cvYears();
    var body = T.letterBody
      .replace("{title}", j.title)
      .replace("{company}", j.company)
      .replace("{city}", cityName(j) || countryName(j))
      .replace("{years}", years ? (LANG === "en" ? years : String(years).replace(/[0-9]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[+d]; })) : (LANG === "en" ? "several" : "أكثر من"))
      .replace("{tools}", tools.length ? tools.join(LANG === "en" ? ", " : " و") : (LANG === "en" ? "Excel and accounting systems" : "Excel والأنظمة المحاسبية"));
    if (!years) body = body.replace(LANG === "en" ? "I have several years of accounting experience:" : "عندي خبرة أكثر من سنوات في المحاسبة:", LANG === "en" ? "I have solid accounting experience:" : "عندي خبرة عملية في المحاسبة:");
    var extra = cvSkills.length ? (LANG === "en" ? "\n\nHighlights from my CV: " + cvSkills.slice(0, 5).map(skillName).join(", ") + "." : "\n\nأهم ما في سيرتي: " + cvSkills.slice(0, 5).map(skillName).join("، ") + ".") : "";
    return T.letterHi + "\n\n" + body + extra + "\n\n" + T.letterEnd + "\n" + (name || T.noName) + "\n" + (safeUrl(j.url) ? "\n" + j.url : "");
  }
  function openLetter(id) {
    var j = state.jobs.filter(function (x) { return x.id === id; })[0];
    if (!j) return;
    el("letter-title").textContent = T.letterFor + ": " + ((LANG === "en" && j.title_en) ? j.title_en : j.title);
    el("letter-text").value = buildLetter(j);
    el("letter").hidden = false;
    document.body.classList.add("modal-open");
  }
  function closeLetter() { el("letter").hidden = true; document.body.classList.remove("modal-open"); }

  /* ---------- CV panel ---------- */
  function cvStatus() {
    var s = el("cv-status");
    if (!state.cv) { s.textContent = ""; s.className = "cv-status"; return; }
    s.textContent = T.cvSaved + " · " + (state.cv.tokens || []).length + " " + (LANG === "en" ? "keywords" : "كلمة") + " · " + (state.cv.skills || []).length + " " + (LANG === "en" ? "skills" : "مهارة");
    s.className = "cv-status ok";
  }
  function handleCvFile(file) {
    if (!file) return;
    el("cv-status").textContent = "…";
    readFile(file).then(function (txt) {
      if (saveCv(txt, file.name)) { cvStatus(); render(); } else { el("cv-status").textContent = T.cvShort; }
    }).catch(function () { el("cv-status").textContent = T.cvErr; });
  }

  /* ---------- live refresh ---------- */
  var lastIds = {};
  function fetchJobs(first) {
    return fetch(DATA_URL + (DATA_URL.indexOf("?") === -1 ? "?" : "&") + "t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("jobs.json " + r.status); return r.json(); })
      .then(function (data) {
        var jobs = (data.jobs || []).filter(function (j) { return j && j.title && j.url; });
        var fresh = 0;
        jobs.forEach(function (j) { if (!lastIds[j.id]) fresh++; });
        var had = Object.keys(lastIds).length;
        jobs.forEach(function (j) { lastIds[j.id] = 1; });
        state.jobs = jobs;
        state.generated = data.generated_at || null;
        if (!first) refreshSelects();
        stats();
        render();
        renderTracker();
        if (!first && had && fresh) {
          el("newbar-text").textContent = (LANG === "en" ? fresh + " new jobs just arrived" : fresh + " وظيفة جديدة وصلت");
          el("newbar").classList.add("flash");
        }
        if (!first) {
          var hits = alertMatches();
          if (hits.length) {
            el("newbar-text").textContent = LANG === "en" ? hits.length + " new job(s) match your alert" : hits.length + " وظيفة جديدة مطابقة لتنبيهك";
            el("newbar").classList.add("flash");
            try {
              if (window.Notification && Notification.permission === "granted") {
                new Notification(LANG === "en" ? "MIHNA alert" : "تنبيه مهنة", { body: (LANG === "en" ? hits.length + " new matching jobs" : hits.length + " وظيفة مطابقة جديدة") + ": " + hits.slice(0, 2).map(function (j) { return j.title; }).join(" · ") });
              }
            } catch (e) {}
          }
          renderAlert();
        }
        return jobs;
      });
  }
  function stats() {
    var now = new Date(); now.setHours(0, 0, 0, 0);
    var sa = 0, eg = 0, fresh = 0;
    state.jobs.forEach(function (j) {
      if (j.country === "SA") sa++; else if (j.country === "EG") eg++;
      if (daysAgo(j.date) <= 3) fresh++;
    });
    el("stat-total").textContent = state.jobs.length;
    el("stat-sa").textContent = sa;
    el("stat-eg").textContent = eg;
    el("stat-new").textContent = fresh;
    var stamp = "";
    if (state.generated) {
      var d = new Date(state.generated);
      if (!isNaN(d)) {
        var hh = String(d.getHours()).padStart(2, "0"), mm = String(d.getMinutes()).padStart(2, "0");
        var day = d.toLocaleDateString(LANG === "en" ? "en-GB" : "ar-EG", { day: "numeric", month: "long" });
        stamp = T.updated + ": " + day + " — " + hh + ":" + mm;
      }
    }
    el("stamp").textContent = stamp || "";
    var n = fresh;
    el("newbar-text").textContent = (LANG === "en" ? n + " jobs added in the last 3 days" : n + " وظيفة اتضافت آخر ٣ أيام");
  }

  /* ---------- boot ---------- */
  function bind() {
    el("q").addEventListener("input", function (e) { state.q = e.target.value.trim(); render(); });
    el("btn-clear").addEventListener("click", function () {
      state.q = ""; state.city = ""; state.level = ""; state.type = ""; state.country = ""; state.minMatch = 0;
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
    ["city", "level", "type", "sort"].forEach(function (k) { el(k).addEventListener("change", function (e) { state[k] = e.target.value; render(); }); });
    el("cv-file").addEventListener("change", function (e) { handleCvFile(e.target.files && e.target.files[0]); });
    el("cv-save-text").addEventListener("click", function () {
      var t = el("cv-text").value;
      if (saveCv(t, "")) { cvStatus(); render(); el("cv-text").value = ""; } else { el("cv-status").textContent = T.cvShort; }
    });
    el("cv-clear").addEventListener("click", function () { clearCv(); cvStatus(); render(); el("cv-status").textContent = T.cvCleared; });
    el("cv-match").addEventListener("click", function () {
      if (!state.cv) { el("cv-status").textContent = T.noCv; return; }
      state.minMatch = state.minMatch ? 0 : 55;
      this.classList.toggle("on", !!state.minMatch);
      render();
    });
    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-act]");
      if (!b) return;
      var id = b.getAttribute("data-id"), act = b.getAttribute("data-act");
      if (act === "apply") {
        if (state.apps[id]) delete state.apps[id]; else state.apps[id] = { status: 0, ts: Date.now() };
        saveApps(); render(); renderTracker();
      } else if (act === "unapply") { delete state.apps[id]; saveApps(); render(); renderTracker(); }
      else if (act === "save") {
        if (state.saved[id]) delete state.saved[id]; else state.saved[id] = Date.now();
        saveSaved(); render(); renderSaved();
      } else if (act === "unsave") { delete state.saved[id]; saveSaved(); render(); renderSaved(); }
      else if (act === "status") { state.apps[id] = { status: parseInt(b.value, 10) || 0, ts: (state.apps[id] || {}).ts || Date.now() }; saveApps(); render(); renderTracker(); }
      else if (act === "letter") { openLetter(id); }
      else if (act === "analyze") { openAnalysis(id); }
    });
    document.addEventListener("change", function (e) {
      var b = e.target.closest('[data-act="status"]');
      if (!b) return;
      var id = b.getAttribute("data-id");
      state.apps[id] = { status: parseInt(b.value, 10) || 0, ts: (state.apps[id] || {}).ts || Date.now() };
      saveApps(); render(); renderTracker();
    });
    el("letter-close").addEventListener("click", closeLetter);
    if (el("an-close")) {
      el("an-close").addEventListener("click", function () { el("analysis").hidden = true; document.body.classList.remove("modal-open"); });
      el("analysis").addEventListener("click", function (e) { if (e.target === this) { this.hidden = true; document.body.classList.remove("modal-open"); } });
    }
    el("letter-copy").addEventListener("click", function () {
      var t = el("letter-text");
      t.select(); try { document.execCommand("copy"); } catch (e) {}
      if (navigator.clipboard) navigator.clipboard.writeText(t.value).catch(function () {});
      this.textContent = T.copied; var self = this; setTimeout(function () { self.textContent = T.copy; }, 1500);
    });
    el("letter-dl").addEventListener("click", function () {
      var blob = new Blob([el("letter-text").value], { type: "text/plain;charset=utf-8" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "cover-letter.txt";
      document.body.appendChild(a); a.click(); a.remove();
    });
    el("letter").addEventListener("click", function (e) { if (e.target === this) closeLetter(); });

    /* alerts */
    if (el("alert-save")) {
      el("alert-save").addEventListener("click", function () {
        var c = currentCriteria();
        saveAlert({ criteria: c, on: true, seen: state.jobs.filter(function (j) { return matchesCriteria(j, c); }).map(function (j) { return j.id; }).slice(-400), ts: Date.now() });
        try { if (window.Notification && Notification.permission === "default") Notification.requestPermission(); } catch (e) {}
        el("alert-info").textContent = LANG === "en" ? "Alert saved. You will see matching jobs here as they arrive." : "التنبيه اتحفظ. أي وظيفة مطابقة جديدة هتظهرلك هنا أول ما تنزل.";
      });
      el("alert-toggle").addEventListener("click", function () {
        if (!state.alert) { el("alert-info").textContent = LANG === "en" ? "Save a filter as an alert first." : "احفظ فلتر كتنبيه الأول."; return; }
        state.alert.on = !state.alert.on; lsSet(acctKey("alert"), state.alert); renderAlert();
      });
      el("alert-clear").addEventListener("click", function () { state.alert = null; try { localStorage.removeItem(acctKey("alert")); } catch (e) {} renderAlert(); });
    }

    /* account */
    var mode = "in";
    el("auth-btn").addEventListener("click", function () { el("auth").hidden = false; document.body.classList.add("modal-open"); authUI(); });
    el("auth-close").addEventListener("click", function () { el("auth").hidden = true; document.body.classList.remove("modal-open"); });
    el("auth").addEventListener("click", function (e) { if (e.target === this) { this.hidden = true; document.body.classList.remove("modal-open"); } });
    el("tab-in").addEventListener("click", function () { mode = "in"; el("tab-in").classList.add("on"); el("tab-up").classList.remove("on"); el("auth-go").textContent = LANG === "en" ? "Sign in" : "دخول"; });
    el("tab-up").addEventListener("click", function () { mode = "up"; el("tab-up").classList.add("on"); el("tab-in").classList.remove("on"); el("auth-go").textContent = LANG === "en" ? "Create account" : "إنشاء حساب"; });
    el("auth-go").addEventListener("click", function () {
      var email = (el("auth-email").value || "").trim().toLowerCase(), pass = el("auth-pass").value || "";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { authMsg(LANG === "en" ? "Enter a valid email." : "اكتب بريد إلكتروني صحيح."); return; }
      if (pass.length < 6) { authMsg(LANG === "en" ? "Password needs 6+ characters." : "كلمة السر ٦ حروف على الأقل."); return; }
      var a = accounts(), salt = a[email] ? a[email].salt : b64(crypto.getRandomValues(new Uint8Array(12)));
      hashPass(pass, salt).then(function (h) {
        if (mode === "up") {
          if (a[email]) { authMsg(LANG === "en" ? "This email already has an account — sign in instead." : "البريد ده عنده حساب بالفعل — اعمل دخول."); return; }
          a[email] = { salt: salt, hash: h, ts: Date.now() }; setAccounts(a);
          migrateGuest(email);
          applyUser({ email: email }); authMsg(LANG === "en" ? "Account created on this device." : "اتعمل الحساب على الجهاز ده.", true);
          el("auth").hidden = true; document.body.classList.remove("modal-open");
        } else {
          if (!a[email]) { authMsg(LANG === "en" ? "No account with this email on this device." : "مفيش حساب بالبريد ده على الجهاز."); return; }
          if (a[email].hash !== h) { authMsg(LANG === "en" ? "Wrong password." : "كلمة السر غلط."); return; }
          migrateGuest(email);
          applyUser({ email: email }); authMsg(LANG === "en" ? "Signed in." : "دخلت.", true);
          el("auth").hidden = true; document.body.classList.remove("modal-open");
        }
      });
    });
    el("auth-forgot").addEventListener("click", function () {
      var email = (el("auth-email").value || "").trim().toLowerCase();
      var a = accounts();
      if (email && a[email]) {
        delete a[email]; setAccounts(a);
        authMsg(LANG === "en" ? "Local account removed — create it again with a new password. Email reset arrives with cloud sync." : "الحساب المحلي اتمسح — اعمل حساب جديد بكلمة سر جديدة. استعادة كلمة السر بالإيميل هتشتغل مع نسخة السحابة.", true);
      } else {
        authMsg(LANG === "en" ? "Email reset needs the cloud version (Firebase). For now, create the account again." : "استعادة كلمة السر بالإيميل محتاجة نسخة السحابة (Firebase). دلوقتي تقدر تعمل الحساب من جديد.");
      }
    });
    el("auth-out").addEventListener("click", function () { applyUser(null); authMsg(LANG === "en" ? "Signed out." : "خرجت.", true); });
  }
  function readUrl() {
    var p = new URLSearchParams(location.search);
    ["q", "country", "city", "level", "type", "sort"].forEach(function (k) { if (p.get(k)) state[k] = p.get(k); });
    if (p.get("minMatch")) state.minMatch = parseInt(p.get("minMatch"), 10) || 0;
  }
  function boot() {
    readUrl(); state.user = currentAccount(); loadCv(); loadApps(); loadSaved(); loadAlert(); bind(); cvStatus(); renderTracker(); renderSaved(); renderAlert(); authUI();
    if (state.q) el("q").value = state.q;
    if (state.level) el("level").value = state.level;
    if (state.country) document.querySelectorAll("#country-chips .chip").forEach(function (x) { x.classList.toggle("on", x.dataset.country === state.country); });
    if (state.minMatch) el("cv-match").classList.add("on");
    fetchJobs(true).then(function () {
      refreshSelects();
      if (state.city) el("city").value = state.city;
      if (state.type) el("type").value = state.type;
      el("sort").value = state.sort;
      render(); renderTracker();
    }).catch(function (err) {
      el("stamp").textContent = LANG === "en" ? "Could not load the list" : "تعذّر تحميل القايمة";
      el("empty").hidden = false;
      el("empty").textContent = LANG === "en" ? "We could not load the job list right now. Please refresh in a moment." : "مش قادرين نحمّل قايمة الوظائف دلوقتي. جرّب تحديث الصفحة بعد شوية.";
      console.error(err);
    });
    setInterval(function () { fetchJobs(false).catch(function () {}); }, 15 * 60 * 1000);
  }
  document.addEventListener("DOMContentLoaded", boot);
})();
