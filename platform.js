/* منصة مهنة — MIHNA platform
   Backend: Google Apps Script web app + Google Sheet (jobs / profiles / reports).
   Auth: local email account or guest, stored on the device. No Firebase, no API keys. */
(function () {
  'use strict';

  var API = "https://script.google.com/macros/s/AKfycbwn-pSA3IeXylZBVZe63B7vrXQPiQb5qdpgblsUga8aJQz2DmowYNLIdebE7oV-IJKPdA/exec";
  var ready = true, fbBroken = false;
  var state = {
    user: null, guest: false,
    jobs: [], profiles: [], myProfile: null,
    jobLimit: 40, tab: 'jobs',
    q: '', city: '', type: '', level: '', sort: 'new',
    pq: '', pCity: '', pYears: '',
    authMode: 'in', pendingAction: null
  };

  /* ---------- tiny helpers ---------- */
  function el(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim(); }
  function toast(msg) {
    var t = el('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('on'); }, 3200);
  }
  function showMsg(id, text, ok) {
    var m = el(id); if (!m) return;
    m.textContent = text;
    m.className = 'msg ' + (ok ? 'ok' : 'err');
  }
  function hideMsg(id) { var m = el(id); if (m) m.className = 'msg'; }
  function fmtWhen(ts) {
    if (!ts) return '';
    var d = new Date(Number(ts)), diff = Date.now() - Number(ts);
    if (diff < 36e5) return 'قبل ' + Math.max(1, Math.round(diff / 6e4)) + ' دقيقة';
    if (diff < 864e5) return 'قبل ' + Math.round(diff / 36e5) + ' ساعة';
    if (diff < 2 * 864e5) return 'امبارح';
    if (diff < 7 * 864e5) return 'قبل ' + Math.round(diff / 864e5) + ' أيام';
    try { return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return d.toISOString().slice(0, 10); }
  }
  function isEmail(s) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s); }
  function isUrl(s) { return /^https?:\/\/\S+$/i.test(s); }
  var CV_MIME = {
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  };
  function cvMime(f) {
    var n = String((f && f.name) || '').toLowerCase();
    if (/\.pdf$/.test(n)) return CV_MIME.pdf;
    if (/\.docx$/.test(n)) return CV_MIME.docx;
    if (/\.doc$/.test(n)) return CV_MIME.doc;
    return '';
  }
  function fileToBase64(file) {
    return new Promise(function (res, rej) {
      var fr = new FileReader();
      fr.onload = function () { res(String(fr.result).split(',')[1] || ''); };
      fr.onerror = rej;
      fr.readAsDataURL(file);
    });
  }
  function downloadCv(uid) {
    toast('بنحمّل السيرة…');
    fetch(API + '?action=cv&id=' + encodeURIComponent(uid) + '&t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok || !d.data) throw new Error('cv');
        var bin = atob(d.data), arr = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        var blob = new Blob([arr], { type: d.mime || 'application/octet-stream' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url; a.download = d.name || 'cv';
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 4000);
      })
      .catch(function () { toast('السيرة ماقدرناش نجيبها — جرّب تاني'); });
  }
  function linkFor(v) {
    v = String(v || '').trim();
    if (isUrl(v)) return { href: v, text: v };
    if (isEmail(v)) return { href: 'mailto:' + v, text: v };
    var digits = v.replace(/[^\d+]/g, '');
    if (digits.length >= 8) return { href: 'https://wa.me/' + digits.replace(/^\+/, ''), text: v };
    return null;
  }

  /* ---------- local accounts (email + guest) ---------- */
  function lsGet(k, d) { try { return JSON.parse(localStorage.getItem(k) || 'null') || d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function hash(s) {
    var h = 5381; s = String(s);
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return 'h' + Math.abs(h).toString(36);
  }
  function accounts() { return lsGet('mihna.accounts.v1', {}); }
  function rndHex(bytes) {
    var a = new Uint8Array(bytes);
    (window.crypto || window.msCrypto).getRandomValues(a);
    var out = '';
    for (var i = 0; i < a.length; i++) out += ('0' + a[i].toString(16)).slice(-2);
    return out;
  }
  function deviceId() {
    var d = lsGet('mihna.device.v1', null);
    if (!d) { d = rndHex(16); lsSet('mihna.device.v1', d); }
    return d;
  }
  function tokens() { return lsGet('mihna.tokens.v1', { jobs: {}, profiles: {} }); }
  function saveTokens(t) { lsSet('mihna.tokens.v1', t); }
  function tokenFor(kind, key) {
    var t = tokens();
    var bucket = t[kind] || {};
    if (!bucket[key]) { bucket[key] = rndHex(32); t[kind] = bucket; saveTokens(t); }
    return bucket[key];
  }
  function setSession(u) { state.user = u || null; lsSet('mihna.session.v1', state.user); authUI(); }
  function uidFor(u) {
    if (!u) return '';
    if (u.guest && u.uid) return u.uid;
    return 'u:' + deviceId();
  }

  function authUI() {
    var u = state.user, btn = el('authBtn'), out = el('outBtn'), who = el('who');
    if (u) {
      state.guest = !!u.guest;
      btn.hidden = true; out.hidden = false; who.hidden = false;
      who.innerHTML = u.guest ? 'داخل كـ<b>ضيف</b>' : 'حسابك: <b>' + esc(u.email || '') + '</b>';
      el('profileState').textContent = u.guest ? 'ضيف — الملف مربوط بالجهاز ده. اعمل حساب إيميل عشان يفضل معاك.' : 'حساب: ' + (u.email || '');
    } else {
      state.guest = false;
      btn.hidden = false; out.hidden = true; who.hidden = true; who.textContent = '';
      btn.textContent = 'دخول بالإيميل';
    }
  }
  function restoreSession() {
    var u = lsGet('mihna.session.v1', null);
    state.user = u || null;
    authUI();
    if (u) loadMyProfile();
  }

  /* ---------- api ---------- */
  function apiGet() {
    return fetch(API + '?t=' + Date.now(), { method: 'GET', cache: 'no-store' })
      .then(function (r) { return r.json(); });
  }
  function apiPost(payload) {
    return fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow'
    }).then(function (r) { return r.json(); });
  }

  /* ---------- auth actions ---------- */
  function openAuth(mode) {
    state.authMode = mode || 'in';
    el('authModal').hidden = false;
    setAuthMode(state.authMode);
    hideMsg('authMsg');
    setTimeout(function () { try { el('authEmail').focus(); } catch (e) {} }, 60);
  }
  function setAuthMode(m) {
    state.authMode = m;
    el('tabIn').className = 'btn sm ' + (m === 'in' ? 'gold' : 'ghost');
    el('tabUp').className = 'btn sm ' + (m === 'up' ? 'gold' : 'ghost');
    el('authTitle').textContent = m === 'up' ? 'حساب جديد بالإيميل' : 'دخول بالإيميل';
    el('authGo').textContent = m === 'up' ? 'أنشئ الحساب' : 'دخول';
    el('authPass').autocomplete = m === 'up' ? 'new-password' : 'current-password';
  }
  function doAuth() {
    var email = (el('authEmail').value || '').trim().toLowerCase();
    var pass = el('authPass').value || '';
    if (!isEmail(email)) { showMsg('authMsg', 'اكتب بريد إلكتروني صحيح.'); return; }
    if (pass.length < 6) { showMsg('authMsg', 'كلمة السر ٦ حروف على الأقل.'); return; }
    var acc = accounts();
    if (state.authMode === 'up') {
      if (acc[email]) { showMsg('authMsg', 'البريد ده عنده حساب بالفعل — اعمل دخول.'); return; }
      acc[email] = { hash: hash(pass), ts: Date.now() };
      lsSet('mihna.accounts.v1', acc);
      setSession({ email: email });
      el('authModal').hidden = true; el('authPass').value = '';
      toast('اتعمل الحساب ✓');
      afterAuth();
    } else {
      if (!acc[email]) { showMsg('authMsg', 'مفيش حساب بالبريد ده على الجهاز — اعمل حساب جديد.'); return; }
      if (acc[email].hash !== hash(pass)) { showMsg('authMsg', 'كلمة السر غلط.'); return; }
      setSession({ email: email });
      el('authModal').hidden = true; el('authPass').value = '';
      toast('دخلت ✓');
      afterAuth();
    }
  }
  function doGuest() {
    if (state.user) { el('authModal').hidden = true; afterAuth(); return; }
    var u = { guest: true, uid: 'g:' + Math.random().toString(36).slice(2, 10) };
    setSession(u);
    el('authModal').hidden = true;
    toast('دخلت كضيف — تقدر تنشر وتعمل ملف على طول');
    afterAuth();
  }
  function afterAuth() {
    var a = state.pendingAction; state.pendingAction = null;
    loadMyProfile();
    if (a === 'post') switchTab('post');
    else if (a === 'profile') switchTab('profile');
  }

  /* ---------- jobs ---------- */
  function loadJobs() {
    el('jobsList').innerHTML = '<div class="skel"></div><div class="skel"></div>';
    apiGet().then(function (d) {
      if (!d || !d.ok) throw new Error('api');
      state.jobs = (d.jobs || []).filter(function (j) { return (j.reports || 0) < 3; });
      renderJobs(); stats();
    }).catch(function () {
      el('jobsList').innerHTML = '<div class="empty" style="grid-column:1/-1"><b>مش قادرين نحمّل الوظائف دلوقتي</b>جرّب تحديث الصفحة بعد دقيقة.</div>';
      el('jobsCount').textContent = '';
    });
  }

  function jobMatches(j) {
    if (state.city && norm(j.city) !== norm(state.city)) return false;
    if (state.type && j.type !== state.type) return false;
    if (state.level && j.level !== state.level) return false;
    if (state.q) {
      var hay = norm([j.title, j.company, j.city, j.country, j.desc, j.salary, j.level, j.type].join(' '));
      var parts = norm(state.q).split(' ').filter(Boolean);
      for (var i = 0; i < parts.length; i++) if (hay.indexOf(parts[i]) === -1) return false;
    }
    return true;
  }

  function renderJobs() {
    var list = el('jobsList');
    if (!state.jobs.length && !fbBroken) { /* still may be loading */ }
    var jobs = state.jobs.filter(jobMatches);
    jobs.sort(function (a, b) { return state.sort === 'old' ? (a.ts || 0) - (b.ts || 0) : (b.ts || 0) - (a.ts || 0); });

    el('jobsCount').innerHTML = jobs.length
      ? '<b>' + jobs.length + '</b> وظيفة' + (state.q || state.city || state.type || state.level ? ' مطابقة للفلتر' : ' منشورة')
      : '';

    if (!jobs.length) {
      list.innerHTML = '<div class="empty" style="grid-column:1/-1"><b>مفيش وظائف مطابقة</b>جرّب تشيل فلتر أو تدوّر بكلمة أوسع — أو <a href="#" id="goPost">انشر وظيفة</a> إنت.</div>';
      var gp = el('goPost'); if (gp) gp.onclick = function (e) { e.preventDefault(); switchTab('post'); };
    } else {
      list.innerHTML = jobs.map(jobCard).join('');
    }
    el('jobsMore').hidden = state.jobs.length < state.jobLimit;
    fillCitySelect('fCity', state.jobs.map(function (j) { return j.city; }), state.city);
  }

  function jobCard(j) {
    var tk = tokens().jobs || {};
    var mine = !!(tk[j.id] && state.user && j.ownerUid === uidFor(state.user));
    var c = linkFor(j.contact);
    var badges = '<span class="badge city">' + esc(j.city || '') + (j.country ? ' · ' + esc(j.country) : '') + '</span>'
      + (j.type ? '<span class="badge type">' + esc(j.type) + '</span>' : '')
      + (j.level ? '<span class="badge">' + esc(j.level) + '</span>' : '')
      + (mine ? '<span class="badge mine">وظيفتك</span>' : '')
      + (j.guest ? '<span class="badge guest">من زائر</span>' : '');
    var desc = String(j.desc || '');
    if (desc.length > 300) desc = desc.slice(0, 300) + '…';
    return '<article class="card">'
      + '<div class="badges">' + badges + '</div>'
      + '<h3>' + esc(j.title || 'وظيفة') + '</h3>'
      + '<div class="meta"><b>' + esc(j.company || '') + '</b>' + (j.salary ? '<span>· ' + esc(j.salary) + '</span>' : '') + '</div>'
      + (desc ? '<p class="sum">' + esc(desc) + '</p>' : '')
      + '<div class="card-foot">'
      +   '<span class="when">' + esc(fmtWhen(j.ts)) + '</span>'
      +   '<div class="acts">'
      +     (c ? '<a class="go" href="' + esc(c.href) + '" target="_blank" rel="noopener">قدّم / تواصل</a>' : '')
      +     '<button class="btn-mini" data-share="' + esc(j.id) + '" type="button">واتساب</button>'
      +     '<button class="btn-mini" data-copy="' + esc(j.id) + '" type="button">لينك</button>'
      +     '<button class="btn-mini" data-report="' + esc(j.id) + '" type="button">بلّغ</button>'
      +     (mine ? '<button class="btn-mini danger" data-del="' + esc(j.id) + '" type="button">حذف</button>' : '')
      +   '</div>'
      + '</div></article>';
  }

  function jobShareText(j) {
    return (j.title || 'وظيفة') + ' — ' + (j.company || '') + ' (' + (j.city || '') + ')\n' + location.origin + location.pathname + '?j=' + j.id;
  }

  /* ---------- posting ---------- */
  function doPost(e) {
    e.preventDefault();
    hideMsg('postMsg');
    var v = {
      title: (el('jTitle').value || '').trim(),
      company: (el('jCompany').value || '').trim(),
      city: (el('jCity').value || '').trim(),
      country: el('jCountry').value,
      type: el('jType').value,
      level: el('jLevel').value,
      salary: (el('jSalary').value || '').trim(),
      contact: (el('jContact').value || '').trim(),
      desc: (el('jDesc').value || '').trim()
    };
    if (v.title.length < 3) return showMsg('postMsg', 'اكتب المسمى الوظيفي.');
    if (v.company.length < 2) return showMsg('postMsg', 'اكتب اسم الشركة أو جهة العمل.');
    if (v.city.length < 2) return showMsg('postMsg', 'اكتب المدينة.');
    if (!v.contact) return showMsg('postMsg', 'اكتب إيميل أو لينك تقديم عشان الناس تتواصل.');
    if (v.desc.length < 20) return showMsg('postMsg', 'اكتب تفاصيل الوظيفة (٢٠ حرف على الأقل).');
    if (!state.user) {
      state.pendingAction = 'post'; openAuth('in'); return;
    }
    var btn = el('postGo'); btn.disabled = true; btn.textContent = 'بنشر…';
    var u = state.user;
    var myToken = rndHex(32);
    apiPost({ action: 'postJob', job: {
      title: v.title, company: v.company, city: v.city, country: v.country,
      type: v.type, level: v.level, salary: v.salary, contact: v.contact, desc: v.desc,
      ownerUid: uidFor(u), guest: !!u.guest, token: myToken
    } }).then(function (r) {
      btn.disabled = false; btn.textContent = 'انشر الوظيفة';
      if (!r || !r.ok) throw new Error((r && r.error) || 'api');
      var t = tokens(); t.jobs = t.jobs || {}; t.jobs[r.id] = myToken; saveTokens(t);
      el('postForm').reset();
      showMsg('postMsg', 'اتنشرت ✓ الوظيفة ظاهرة لكل الزوار دلوقتي.', true);
      toast('الوظيفة اتنشرت');
      loadJobs();
      switchTab('jobs');
    }).catch(function (e) {
      btn.disabled = false; btn.textContent = 'انشر الوظيفة';
      var code = e && e.message;
      if (code === 'token') { showMsg('postMsg', 'مش قادرين نولّد مفتاح آمن للنشر — جرّب من متصفح تاني.'); return; }
      showMsg('postMsg', code === 'rate' ? 'نشرت كتير في وقت قصير — استنى شوية.'
        : code === 'dupe' ? 'الوظيفة دي منشورة بالفعل بنفس النص — متكررهاش.'
        : 'النشر ماقدروش يكمّل — جرّب تاني بعد شوية.');
    });
  }

  /* ---------- profile ---------- */
  function loadMyProfile() {
    if (!state.user) return;
    var me = uidFor(state.user);
    apiGet().then(function (d) {
      var list = (d && d.profiles) || [], mine = null;
      for (var i = 0; i < list.length; i++) if (String(list[i].uid) === me) { mine = list[i]; break; }
      state.myProfile = mine;
      if (mine) fillProfileForm(mine);   // don't wipe what the visitor already typed
      el('profileShare').hidden = !mine;
      el('profileDelete').hidden = !mine;
      el('profileState').textContent = mine ? 'آخر تحديث: ' + fmtWhen(mine.ts) : 'مفيش ملف محفوظ لسه.';
    }).catch(function () {});
  }

  function fillProfileForm(p) {
    p = p || {};
    el('pName').value = p.name || '';
    el('pHead').value = p.headline || '';
    el('pYears').value = (p.years === 0 || p.years) ? p.years : '';
    el('pQual').value = p.qual || '';
    el('pCity').value = p.city || '';
    if (p.country) el('pCountry').value = p.country;
    el('pPhone').value = p.phone || '';
    el('pEmail').value = p.email || (state.user && !state.user.isAnonymous ? state.user.email : '') || '';
    var savedCv = String(p.cv || '');
    el('pCv').value = savedCv.indexOf('file:') === 0 ? '' : savedCv;
    if (el('pCvFile')) el('pCvFile').value = '';
    if (el('pCvState')) el('pCvState').textContent = savedCv.indexOf('file:') === 0 ? 'السيرة مرفوعة ✓ — ارفع ملف جديد لو عايز تغيّرها' : '';
    el('pCerts').value = p.certs || '';
    el('pAbout').value = p.about || '';
    el('pVisible').checked = p.visible === true;
    el('pShowPhone').checked = p.showPhone === true;
    el('pShowEmail').checked = p.showEmail === true;
    el('pShowCv').checked = p.showCv === true;
    updatePrivacyLine();
  }
  function doProfile(e) {
    e.preventDefault();
    hideMsg('profileMsg');
    var v = {
      name: (el('pName').value || '').trim(),
      headline: (el('pHead').value || '').trim(),
      years: parseInt(el('pYears').value, 10),
      qual: (el('pQual').value || '').trim(),
      city: (el('pCity').value || '').trim(),
      country: el('pCountry').value,
      phone: (el('pPhone').value || '').trim(),
      email: (el('pEmail').value || '').trim(),
      cv: (el('pCv').value || '').trim(),
      certs: (el('pCerts').value || '').trim(),
      about: (el('pAbout').value || '').trim(),
      visible: !!el('pVisible').checked
    };
    if (v.name.length < 3) return showMsg('profileMsg', 'اكتب اسمك.');
    if (v.headline.length < 3) return showMsg('profileMsg', 'اكتب تخصصك أو المسمى اللي بتدوّر عليه.');
    if (isNaN(v.years) || v.years < 0 || v.years > 50) return showMsg('profileMsg', 'اكتب سنوات الخبرة (رقم من ٠ لـ ٥٠).');
    if (v.city.length < 2) return showMsg('profileMsg', 'اكتب المدينة.');
    if (v.phone.replace(/\D/g, '').length < 8) return showMsg('profileMsg', 'اكتب رقم جوال صح.');
    if (v.email && !isEmail(v.email)) return showMsg('profileMsg', 'الإيميل مش صح.');
    if (v.cv && !isUrl(v.cv)) return showMsg('profileMsg', 'لينك السيرة لازم يبدأ بـ http أو https.');
    v.showPhone = !!el('pShowPhone').checked;
    v.showEmail = !!el('pShowEmail').checked;
    v.showCv = !!el('pShowCv').checked;
    if (!state.user) { state.pendingAction = 'profile'; openAuth('in'); return; }
    var btn = el('profileGo'); btn.disabled = true; btn.textContent = 'بنحفظ…';
    v.uid = uidFor(state.user);
    v.guest = !!state.user.guest;
    v.token = tokenFor('profiles', v.uid);
    var picked = el('pCvFile') && el('pCvFile').files && el('pCvFile').files[0];
    var saveProfile = function () { return apiPost({ action: 'saveProfile', profile: v }); };
    var prep = saveProfile();
    if (picked) {
      prep = prep.then(function (r0) {
        if (!r0 || !r0.ok) throw new Error((r0 && r0.message) || 'upload');
        return r0;
      });
      var mime = cvMime(picked);
      if (!mime) { btn.disabled = false; btn.textContent = 'احفظ ملفي'; return showMsg('profileMsg', 'الملف لازم يكون PDF أو Word.'); }
      if (picked.size > 2 * 1024 * 1024) { btn.disabled = false; btn.textContent = 'احفظ ملفي'; return showMsg('profileMsg', 'حجم الملف أكبر من ٢ ميجا — اضغطه أو ارفع نسخة أصغر.'); }
      btn.textContent = 'بنرفع السيرة…';
      prep = prep.then(function () { return fileToBase64(picked); }).then(function (b64) {
        return apiPost({ action: 'uploadCv', uid: v.uid, token: v.token, name: picked.name, mime: mime, data: b64 });
      }).then(function (up) {
        if (!up || !up.ok) throw new Error((up && up.message) || 'upload');
        v.cv = 'file:' + up.fileId;
        v.cvName = picked.name;
      });
    }
    prep.then(function () { return picked ? saveProfile() : null; }).then(function (r) {
      if (picked) r = { ok: true };
      btn.disabled = false; btn.textContent = 'احفظ ملفي';
      if (!r || !r.ok) throw new Error((r && r.error) || 'api');
      state.myProfile = v;
      el('profileShare').hidden = false;
      el('profileDelete').hidden = false;
      el('profileState').textContent = 'اتحفظ ✓ — آخر تحديث: ' + fmtWhen(Date.now());
      showMsg('profileMsg', v.visible ? 'الملف اتحفظ وظاهر للشركات ✓' : 'الملف اتحفظ (مخفي عن الشركات) ✓', true);
      toast('ملفك اتحفظ');
      loadProfiles();
    }).catch(function (err) {
      btn.disabled = false; btn.textContent = 'احفظ ملفي';
      var m = err && err.message && err.message !== 'upload' && err.message !== 'Error' ? err.message : 'الحفظ ماقدروش يكمّل — جرّب تاني بعد شوية.';
      showMsg('profileMsg', m);
    });
  }

  /* ---------- talent ---------- */
  function loadProfiles() {
    apiGet().then(function (d) {
      state.profiles = ((d && d.profiles) || []).filter(function (p) { return p.visible !== false; });
      state.profiles.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
      renderTalent(); stats();
    }).catch(function () { renderTalent(); });
  }

  function profileMatches(p) {
    if (state.pCountry && norm(p.country) !== norm(state.pCountry)) return false;
    if (state.pCity && norm(p.city) !== norm(state.pCity)) return false;
    if (state.pYears) {
      var r = state.pYears.split('-'), y = +p.years || 0;
      if (y < +r[0] || y > +r[1]) return false;
    }
    if (state.pq) {
      var hay = norm([p.name, p.headline, p.qual, p.city, p.certs, p.about].join(' '));
      var parts = norm(state.pq).split(' ').filter(Boolean);
      for (var i = 0; i < parts.length; i++) if (hay.indexOf(parts[i]) === -1) return false;
    }
    return true;
  }
  function renderTalent() {
    var list = el('talentList');
    var ps = state.profiles.filter(profileMatches);
    el('talentCount').innerHTML = ps.length ? '<b>' + ps.length + '</b> ملف متاح' : '';
    if (!ps.length) {
      list.innerHTML = '<div class="empty" style="grid-column:1/-1"><b>مفيش ملفات مطابقة</b>جرّب تشيل الفلتر، أو <a href="#" id="goProf">اعمل ملفك</a> إنت.</div>';
      var gp = el('goProf'); if (gp) gp.onclick = function (e) { e.preventDefault(); switchTab('profile'); };
      return;
    }
    list.innerHTML = ps.map(function (p) {
      return '<article class="pcard">'
        + '<p class="pname">' + esc(p.name || '') + '</p>'
        + '<p class="phead">' + esc(p.headline || '') + '</p>'
        + '<div class="badges">'
        +   '<span class="badge city">' + esc(p.city || '') + (p.country ? ' · ' + esc(p.country) : '') + '</span>'
        +   '<span class="badge">' + (p.years === 0 ? 'خبرة أقل من سنة' : esc(p.years) + ' سنة خبرة') + '</span>'
        +   (p.certs ? '<span class="badge">' + esc(p.certs) + '</span>' : '')
        + '</div>'
        + (p.qual ? '<div class="meta">' + esc(p.qual) + '</div>' : '')
        + (p.about ? '<p class="sum">' + esc(String(p.about).slice(0, 220)) + '</p>' : '')
        + '<div class="contact-reveal">'
        +   (p.phoneMasked ? '<span class="masked" dir="ltr">' + esc(p.phoneMasked) + '</span>' : '')
        +   '<button class="btn-mini" data-contact="' + esc(p.uid) + '" type="button">تواصل</button>'
        +   '<button class="btn-mini danger" data-preport="' + esc(p.uid) + '" type="button">بلّغ</button>'
        + '</div>'
        + '<div class="contact" id="ct-' + esc(p.uid) + '"></div>'
        + '</article>';
    }).join('');
    fillCitySelect('pfCity', state.profiles.map(function (p) { return p.city; }), state.pCity);
    var pc = el('pfCountry');
    if (pc && !pc.dataset.done) {
      var cs = {};
      state.profiles.forEach(function (p) { if (p.country) cs[p.country] = 1; });
      Object.keys(cs).sort().forEach(function (c) { var o = document.createElement('option'); o.value = c; o.textContent = c; pc.appendChild(o); });
      pc.dataset.done = '1';
      pc.addEventListener('change', function () { state.pCountry = pc.value; renderTalent(); });
    }
  }

  function profileModal(uid) {
    var p = state.profiles.filter(function (x) { return x.uid === uid; })[0];
    if (!p) { toast('الملف مش متاح'); return; }
    el('viewTitle').textContent = p.name || 'ملف مهني';
    el('viewBody').innerHTML = '<div class="pcard" style="border:0;padding:0">'
      + '<p class="phead">' + esc(p.headline || '') + '</p>'
      + '<div class="badges" style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">'
      + '<span class="badge city">' + esc(p.city || '') + '</span>'
      + '<span class="badge">' + esc(p.years) + ' سنة خبرة</span>'
      + (p.certs ? '<span class="badge">' + esc(p.certs) + '</span>' : '') + '</div>'
      + (p.qual ? '<div class="meta">' + esc(p.qual) + '</div>' : '')
      + (p.about ? '<p class="sum" style="margin-top:8px">' + esc(p.about) + '</p>' : '')
      + '<div class="contact-reveal">'
      + (p.phoneMasked ? '<span class="masked" dir="ltr">' + esc(p.phoneMasked) + '</span>' : '')
      + '<button class="btn-mini" data-contact="' + esc(p.uid) + '" type="button">تواصل</button>'
      + '</div>'
      + '<div class="contact" id="ct-' + esc(p.uid) + '"></div>'
      + '</div></div>';
    el('viewModal').hidden = false;
  }

  /* ---------- misc ui ---------- */
  function fillCitySelect(id, cities, current) {
    var sel = el(id); if (!sel) return;
    var seen = {}, out = ['<option value="">كل المدن</option>'];
    cities.forEach(function (c) {
      c = String(c || '').trim(); if (!c) return;
      var k = norm(c); if (seen[k]) return; seen[k] = 1;
      out.push('<option value="' + esc(c) + '">' + esc(c) + '</option>');
    });
    sel.innerHTML = out.join('');
    sel.value = current || '';
  }
  function stats() {
    el('stJobs').textContent = state.jobs.length || 0;
    el('stTalent').textContent = state.profiles.length || 0;
    var cities = {};
    state.jobs.forEach(function (j) { if (j.city) cities[norm(j.city)] = 1; });
    el('stCities').textContent = Object.keys(cities).length || 0;
    var day = Date.now() - 864e5;
    el('stToday').textContent = state.jobs.filter(function (j) { return (j.ts || 0) > day; }).length || 0;
  }
  function switchTab(tab) {
    state.tab = tab;
    ['jobs', 'post', 'profile', 'talent'].forEach(function (t) {
      var b = el('tab-' + t), p = el('panel-' + t);
      if (b) { b.classList.toggle('on', t === tab); b.setAttribute('aria-selected', t === tab ? 'true' : 'false'); }
      if (p) p.hidden = t !== tab;
    });
    if (tab === 'talent' && !state.profiles.length) loadProfiles();
    if (tab === 'profile' && state.user && !state.myProfile) loadMyProfile();
    try { history.replaceState(null, '', location.pathname + (tab === 'jobs' ? '' : '#' + tab)); } catch (e) {}
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updatePrivacyLine() {
    var show = ['الاسم، التخصص، سنوات الخبرة، المؤهل، المدينة، الشهادات، والنبذة'];
    var hide = [];
    if (el('pShowPhone').checked) show.push('رقم الجوال (لمن يطلب التواصل)'); else hide.push('رقم الجوال');
    if (el('pShowEmail').checked) show.push('الإيميل (لمن يطلب التواصل)'); else hide.push('الإيميل');
    if (el('pShowCv').checked) show.push('لينك السيرة (لمن يطلب التواصل)'); else hide.push('لينك السيرة');
    if (el('privacyShow')) el('privacyShow').textContent = show.join(' · ') + '.';
    if (el('privacyHide')) el('privacyHide').textContent = hide.length ? (hide.join(' · ') + ' — مش بيظهروا في الصفحة ولا في البيانات العامة.') : 'مفيش حقل مخفي — كل بياناتك هتظهر لمن يطلب التواصل.';
  }

  function revealContact(uid, boxId) {
    var box = el(boxId);
    if (!box) return;
    box.textContent = 'بنحمّل…';
    apiPost({ action: 'contact', uid: uid }).then(function (r) {
      if (!r || !r.ok) { box.textContent = 'صاحب الملف قافل التواصل المباشر.'; return; }
      var out = [];
      if (r.phone) out.push('<a href="https://wa.me/' + esc(String(r.phone).replace(/[^\d]/g, '')) + '" target="_blank" rel="noopener">' + esc(r.phone) + '</a>');
      if (r.email) out.push('<a href="mailto:' + esc(r.email) + '">' + esc(r.email) + '</a>');
      if (r.cv) {
        if (String(r.cv).indexOf('file:') === 0) out.push('<a href="#" data-cvdl="' + esc(uid) + '">السيرة الذاتية (تحميل)</a>');
        else out.push('<a href="' + esc(r.cv) + '" target="_blank" rel="noopener">السيرة الذاتية</a>');
      }
      box.innerHTML = out.length ? out.join(' · ') : 'صاحب الملف قافل التواصل المباشر — تقدر تبلغ عن الملف أو تدوّر على حد تاني.';
    }).catch(function () { box.textContent = 'مش قادرين نجيب بيانات التواصل دلوقتي.'; });
  }

  function reportProfile(uid) {
    if (!confirm('تبلّغ إن الملف ده مش حقيقي أو مخالف؟')) return;
    apiPost({ action: 'report', kind: 'profile', targetId: uid, uid: uidFor(state.user), reason: 'بلاغ من المنصة' }).then(function (r) {
      if (!r || !r.ok) throw new Error('api');
      toast('شكرًا — البلاغ وصل، والملف بيتخفي لو تكرر');
      loadProfiles();
    }).catch(function () { toast('البلاغ ماقدروش يتبعت — جرّب تاني'); });
  }

  function arm(el2, label) {
    if (el2.dataset.armed === '1') return true;
    el2.dataset.armed = '1';
    var was = el2.textContent;
    el2.textContent = label;
    setTimeout(function () {
      if (el2.dataset.armed === '1') { el2.dataset.armed = '0'; el2.textContent = was; }
    }, 5000);
    return false;
  }

  function deleteMyProfile() {
    if (!state.user) return;
    if (!arm(el('profileDelete'), 'متأكد؟ امسح')) return;
    apiPost({ action: 'deleteProfile', uid: uidFor(state.user), token: tokenFor('profiles', uidFor(state.user)) }).then(function (r) {
      if (!r || !r.ok) throw new Error('api');
      state.myProfile = null;
      fillProfileForm(null);
      el('profileShare').hidden = true;
      el('profileDelete').hidden = true;
      el('profileState').textContent = 'مفيش ملف محفوظ لسه.';
      toast('ملفك اتمسح');
      loadProfiles();
    }).catch(function () { toast('الحذف ماقدروش يكمّل'); });
  }

  function render() { renderJobs(); renderTalent(); }

  /* ---------- events ---------- */
  function bind() {
    document.querySelectorAll('.tab').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.dataset.tab); });
    });
    el('authBtn').addEventListener('click', function () { openAuth('in'); });
    el('outBtn').addEventListener('click', function () {
      setSession(null);
      state.myProfile = null;
      fillProfileForm(null);
      el('profileShare').hidden = true;
      el('profileState').textContent = 'مفيش ملف محفوظ لسه.';
      toast('خرجت');
    });
    el('authClose').addEventListener('click', function () { el('authModal').hidden = true; });
    el('authModal').addEventListener('click', function (e) { if (e.target === this) this.hidden = true; });
    el('tabIn').addEventListener('click', function () { setAuthMode('in'); });
    el('tabUp').addEventListener('click', function () { setAuthMode('up'); });
    el('authGo').addEventListener('click', doAuth);
    el('guestGo').addEventListener('click', doGuest);
    el('authPass').addEventListener('keydown', function (e) { if (e.key === 'Enter') doAuth(); });

    el('postForm').addEventListener('submit', doPost);
    el('profileForm').addEventListener('submit', doProfile);

    el('q').addEventListener('input', function () { state.q = this.value; renderJobs(); });
    el('fCity').addEventListener('change', function () { state.city = this.value; renderJobs(); });
    el('fType').addEventListener('change', function () { state.type = this.value; renderJobs(); });
    el('fLevel').addEventListener('change', function () { state.level = this.value; renderJobs(); });
    el('fSort').addEventListener('change', function () { state.sort = this.value; renderJobs(); });
    el('qGo').addEventListener('click', function () { state.q = el('q').value; renderJobs(); });
    el('loadMore').addEventListener('click', function () { state.jobLimit += 40; loadJobs(); });

    el('pq').addEventListener('input', function () { state.pq = this.value; renderTalent(); });
    el('pfCity').addEventListener('change', function () { state.pCity = this.value; renderTalent(); });
    el('pfYears').addEventListener('change', function () { state.pYears = this.value; renderTalent(); });

    el('jobsList').addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t) return;
      var jid = t.dataset.share || t.dataset.copy || t.dataset.report || t.dataset.del;
      if (!jid) return;
      var j = state.jobs.filter(function (x) { return x.id === jid; })[0];
      if (!j) return;
      if (t.dataset.share) {
        window.open('https://wa.me/?text=' + encodeURIComponent(jobShareText(j)), '_blank', 'noopener');
      } else if (t.dataset.copy) {
        var u = location.origin + location.pathname + '?j=' + j.id;
        if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { toast('اللينك اتنسخ'); });
        else window.prompt('انسخ اللينك:', u);
      } else if (t.dataset.report) {
        var key = 'mihna.reported.' + j.id;
        if (localStorage.getItem(key)) { toast('إنت بلّغت عن الوظيفة دي قبل كده'); return; }
        if (!confirm('تبلّغ إن الوظيفة دي مش حقيقية أو مخالفة؟')) return;
        apiPost({ action: 'report', kind: 'job', targetId: j.id, uid: uidFor(state.user), reason: 'بلاغ من المنصة' }).then(function (r) {
          if (!r || !r.ok) throw new Error('api');
          localStorage.setItem(key, '1');
          toast('شكرًا — البلاغ وصل، والوظيفة بتتشال لو تكرر');
        }).catch(function () { toast('البلاغ ماقدروش يتبعت — جرّب تاني'); });
      } else if (t.dataset.del) {
        if (!arm(t, 'متأكد؟ امسح')) return;
        apiPost({ action: 'hideJob', id: j.id, token: tokenFor('jobs', j.id) }).then(function (r) {
          if (!r || !r.ok) throw new Error('api');
          toast('اتحذفت'); loadJobs();
        }).catch(function () { toast('الحذف ماقدروش يكمّل'); });
      }
    });

    el('talentList').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.contact) { revealContact(b.dataset.contact, 'ct-' + b.dataset.contact); return; }
      if (b.dataset.preport) { reportProfile(b.dataset.preport); return; }
    });

    ['pShowPhone', 'pShowEmail', 'pShowCv'].forEach(function (id) {
      var n = el(id); if (n) n.addEventListener('change', updatePrivacyLine);
    });
    el('profileDelete').addEventListener('click', deleteMyProfile);
    el('profileShare').addEventListener('click', function () {
      if (!state.user) return;
      var u = location.origin + location.pathname + '?p=' + state.user.uid;
      if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { toast('لينك ملفك اتنسخ'); });
      else window.prompt('انسخ لينك ملفك:', u);
    });
    el('viewClose').addEventListener('click', function () { el('viewModal').hidden = true; });
    el('viewModal').addEventListener('click', function (e) { if (e.target === this) this.hidden = true; });
  }

  /* ---------- boot ---------- */
  function boot() {
    bind();
    restoreSession();
    loadJobs();
    loadProfiles();

    var hash = (location.hash || '').replace('#', '');
    if (['jobs', 'post', 'profile', 'talent'].indexOf(hash) !== -1) switchTab(hash);

    var params = new URLSearchParams(location.search);
    if (params.get('j')) {
      var want = params.get('j');
      var iv = setInterval(function () {
        var j = state.jobs.filter(function (x) { return x.id === want; })[0];
        if (j) { clearInterval(iv); switchTab('jobs'); toast(j.title || ''); }
      }, 500);
      setTimeout(function () { clearInterval(iv); }, 8000);
    }
    if (params.get('p')) {
      var pu = params.get('p');
      var iv2 = setInterval(function () {
        if (state.profiles.length) { clearInterval(iv2); profileModal(pu); }
      }, 500);
      setTimeout(function () { clearInterval(iv2); }, 8000);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
