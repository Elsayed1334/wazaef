/* منصة مهنة — MIHNA platform
   Firebase (rafiq-fa6cd) — auth: email/password + guest (anonymous) — Firestore: mihna_jobs, mihna_profiles, mihna_reports */
(function () {
  'use strict';

  var FBCFG = {
    apiKey: "AIzaSyByR4fNP88k2DqjfdDXGoMyJzgtJY6tqXI",
    authDomain: "mihna-c3124.firebaseapp.com",
    projectId: "mihna-c3124",
    storageBucket: "mihna-c3124.firebasestorage.app",
    messagingSenderId: "748376068671",
    appId: "1:748376068671:web:86f8ba0835c5d4cecdde8a"
  };

  var db = null, auth = null, ready = false, fbBroken = false;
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
    var d = new Date(ts), now = Date.now(), diff = now - ts;
    if (diff < 36e5) return 'قبل ' + Math.max(1, Math.round(diff / 6e4)) + ' دقيقة';
    if (diff < 864e5) return 'قبل ' + Math.round(diff / 36e5) + ' ساعة';
    if (diff < 2 * 864e5) return 'امبارح';
    if (diff < 7 * 864e5) return 'قبل ' + Math.round(diff / 864e5) + ' أيام';
    try { return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return d.toISOString().slice(0, 10); }
  }
  function isEmail(s) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s); }
  function isUrl(s) { return /^https?:\/\/\S+$/i.test(s); }
  function linkFor(v) {
    v = String(v || '').trim();
    if (isUrl(v)) return { href: v, text: v };
    if (isEmail(v)) return { href: 'mailto:' + v, text: v };
    var digits = v.replace(/[^\d+]/g, '');
    if (digits.length >= 8) return { href: 'https://wa.me/' + digits.replace(/^\+/, ''), text: v };
    return null;
  }

  /* ---------- firebase ---------- */
  function initFB() {
    if (ready) return true;
    if (typeof firebase === 'undefined') { fbBroken = true; return false; }
    try {
      firebase.initializeApp(FBCFG);
      auth = firebase.auth();
      db = firebase.firestore();
      try { db.enablePersistence({ synchronizeTabs: true }).catch(function () {}); } catch (e) {}
      ready = true;
      return true;
    } catch (e) { fbBroken = true; return false; }
  }

  function authUI() {
    var u = state.user, btn = el('authBtn'), out = el('outBtn'), who = el('who');
    if (u) {
      state.guest = !!u.isAnonymous;
      btn.hidden = true;
      out.hidden = false;
      who.hidden = false;
      who.innerHTML = state.guest ? 'داخل كـ<b>ضيف</b>' : 'حسابك: <b>' + esc(u.email || '') + '</b>';
      el('profileState').textContent = state.guest ? 'ضيف — الملف محفوظ على الجهاز ده. اعمل حساب إيميل عشان يفضل معاك.' : 'حساب: ' + (u.email || '');
    } else {
      state.guest = false;
      btn.hidden = false; out.hidden = true; who.hidden = true; who.textContent = '';
      btn.textContent = 'دخول بالإيميل';
    }
  }

  function onAuthChange(user) {
    state.user = user || null;
    authUI();
    if (user) {
      loadMyProfile();
      render();
    } else {
      state.myProfile = null;
      fillProfileForm(null);
      render();
    }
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
  function authError(e) {
    var c = (e && (e.code || '')) || '';
    var map = {
      'auth/invalid-email': 'البريد مش صح.',
      'auth/user-not-found': 'مفيش حساب بالبريد ده — اعمل حساب جديد.',
      'auth/wrong-password': 'كلمة السر غلط.',
      'auth/invalid-credential': 'البريد أو كلمة السر غلط.',
      'auth/invalid-login-credentials': 'البريد أو كلمة السر غلط.',
      'auth/email-already-in-use': 'البريد ده عنده حساب بالفعل — اعمل دخول.',
      'auth/weak-password': 'كلمة السر ضعيفة — ٦ حروف على الأقل.',
      'auth/too-many-requests': 'محاولات كتير — استنى شوية وجرّب تاني.',
      'auth/network-request-failed': 'الشبكة وقعت — جرّب تاني.',
      'auth/operation-not-allowed': 'الدخول بالإيميل مش مفعّل دلوقتي.'
    };
    return map[c] || 'حصلت مشكلة — جرّب تاني.';
  }
  function doAuth() {
    if (!initFB()) { showMsg('authMsg', 'التسجيل مش شغال دلوقتي — جرّب تاني بعد شوية.'); return; }
    var email = (el('authEmail').value || '').trim().toLowerCase();
    var pass = el('authPass').value || '';
    if (!isEmail(email)) { showMsg('authMsg', 'اكتب بريد إلكتروني صحيح.'); return; }
    if (pass.length < 6) { showMsg('authMsg', 'كلمة السر ٦ حروف على الأقل.'); return; }
    el('authGo').disabled = true;
    var p = state.authMode === 'up'
      ? (state.user && state.user.isAnonymous
          ? state.user.linkWithCredential(firebase.auth.EmailAuthProvider.credential(email, pass))
          : auth.createUserWithEmailAndPassword(email, pass))
      : auth.signInWithEmailAndPassword(email, pass);
    p.then(function () {
      el('authGo').disabled = false;
      el('authModal').hidden = true;
      el('authPass').value = '';
      showMsg('authMsg', '');
      toast('تم ✓');
      afterAuth();
    }).catch(function (e) {
      el('authGo').disabled = false;
      showMsg('authMsg', authError(e));
    });
  }
  function doGuest() {
    if (!initFB()) { showMsg('authMsg', 'التسجيل مش شغال دلوقتي — جرّب تاني بعد شوية.'); return; }
    if (state.user) { el('authModal').hidden = true; afterAuth(); return; }
    auth.signInAnonymously().then(function () {
      el('authModal').hidden = true;
      toast('دخلت كضيف — تقدر تنشر وتعمل ملف على طول');
      afterAuth();
    }).catch(function () { showMsg('authMsg', 'مش قادرين نبدأ جلسة ضيف دلوقتي — جرّب تاني.'); });
  }
  function afterAuth() {
    var a = state.pendingAction; state.pendingAction = null;
    if (a === 'post') { switchTab('post'); }
    else if (a === 'profile') { switchTab('profile'); }
  }

  /* ---------- jobs ---------- */
  function loadJobs() {
    if (!initFB()) { renderJobs(); return; }
    el('jobsList').innerHTML = '<div class="skel"></div><div class="skel"></div>';
    db.collection('mihna_jobs').orderBy('ts', 'desc').limit(state.jobLimit).get().then(function (snap) {
      state.jobs = [];
      snap.forEach(function (d) {
        var j = d.data() || {}; j.id = d.id;
        if ((j.reports || 0) >= 3) return;      // auto-hide after 3 reports
        if (j.status === 'hidden') return;
        state.jobs.push(j);
      });
      renderJobs(); stats();
    }).catch(function (e) {
      console.warn('mihna jobs', e);
      el('jobsList').innerHTML = '<div class="empty"><b>المنصة لسه بتجهّز</b>مش قادرين نقرا الوظائف دلوقتي. جرّب تحديث الصفحة بعد دقيقة.</div>';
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
    var mine = state.user && j.ownerUid === state.user.uid;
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
    if (!initFB()) return showMsg('postMsg', 'النشر مش شغال دلوقتي — جرّب تاني.');

    var btn = el('postGo'); btn.disabled = true; btn.textContent = 'بنشر…';
    var start = state.user ? Promise.resolve() : auth.signInAnonymously();
    start.then(function () {
      var uid = auth.currentUser.uid;
      var isGuest = !!auth.currentUser.isAnonymous;
      return db.collection('mihna_jobs').add({
        title: v.title, company: v.company, city: v.city, country: v.country,
        type: v.type, level: v.level, salary: v.salary, contact: v.contact, desc: v.desc,
        ownerUid: uid, guest: isGuest, reports: 0, status: 'open', ts: Date.now()
      });
    }).then(function () {
      btn.disabled = false; btn.textContent = 'انشر الوظيفة';
      el('postForm').reset();
      showMsg('postMsg', 'اتنشرت ✓ الوظيفة ظاهرة لكل الزوار دلوقتي.', true);
      toast('الوظيفة اتنشرت');
      loadJobs();
      switchTab('jobs');
    }).catch(function (err) {
      console.warn('post', err);
      btn.disabled = false; btn.textContent = 'انشر الوظيفة';
      showMsg('postMsg', 'النشر ماقدروش يكمّل — جرّب تاني بعد شوية.');
    });
  }

  /* ---------- profile ---------- */
  function loadMyProfile() {
    if (!state.user || !initFB()) return;
    db.collection('mihna_profiles').doc(state.user.uid).get().then(function (d) {
      state.myProfile = d.exists ? d.data() : null;
      fillProfileForm(state.myProfile);
      el('profileShare').hidden = !state.myProfile;
      el('profileState').textContent = state.myProfile
        ? 'آخر تحديث: ' + fmtWhen(state.myProfile.ts)
        : 'مفيش ملف محفوظ لسه.';
    }).catch(function (e) { console.warn('profile', e); });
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
    el('pCv').value = p.cv || '';
    el('pCerts').value = p.certs || '';
    el('pAbout').value = p.about || '';
    el('pVisible').checked = p.visible !== false;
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
    if (!initFB()) return showMsg('profileMsg', 'الحفظ مش شغال دلوقتي — جرّب تاني.');

    var btn = el('profileGo'); btn.disabled = true; btn.textContent = 'بنحفظ…';
    var start = state.user ? Promise.resolve() : auth.signInAnonymously();
    start.then(function () {
      var u = auth.currentUser;
      v.ownerUid = u.uid;
      v.guest = !!u.isAnonymous;
      v.ts = Date.now();
      v.email = v.email || (u.email || '');
      return db.collection('mihna_profiles').doc(u.uid).set(v, { merge: true });
    }).then(function () {
      btn.disabled = false; btn.textContent = 'احفظ ملفي';
      state.myProfile = v;
      el('profileShare').hidden = false;
      el('profileState').textContent = 'اتحفظ ✓ — آخر تحديث: ' + fmtWhen(v.ts);
      showMsg('profileMsg', v.visible ? 'الملف اتحفظ وظاهر للشركات ✓' : 'الملف اتحفظ (مخفي عن الشركات) ✓', true);
      toast('ملفك اتحفظ');
      loadProfiles();
    }).catch(function (err) {
      console.warn('profile save', err);
      btn.disabled = false; btn.textContent = 'احفظ ملفي';
      showMsg('profileMsg', 'الحفظ ماقدروش يكمّل — جرّب تاني بعد شوية.');
    });
  }

  /* ---------- talent ---------- */
  function loadProfiles() {
    if (!initFB()) return;
    db.collection('mihna_profiles').where('visible', '==', true).limit(200).get().then(function (snap) {
      state.profiles = [];
      snap.forEach(function (d) { var p = d.data() || {}; p.uid = d.id; state.profiles.push(p); });
      state.profiles.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
      renderTalent(); stats();
    }).catch(function (e) { console.warn('profiles', e); renderTalent(); });
  }
  function profileMatches(p) {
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
      var c = linkFor(p.phone), m = p.email && isEmail(p.email) ? { href: 'mailto:' + p.email, text: p.email } : null;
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
        + '<div class="contact">'
        +   (c ? '<a href="' + esc(c.href) + '" target="_blank" rel="noopener">' + esc(c.text) + '</a>' : '')
        +   (m ? '<a href="' + esc(m.href) + '">' + esc(m.text) + '</a>' : '')
        +   (p.cv ? '<a href="' + esc(p.cv) + '" target="_blank" rel="noopener">السيرة الذاتية (PDF)</a>' : '')
        + '</div>'
        + '</article>';
    }).join('');
    fillCitySelect('pfCity', state.profiles.map(function (p) { return p.city; }), state.pCity);
  }

  function profileModal(uid) {
    var p = state.profiles.filter(function (x) { return x.uid === uid; })[0];
    if (!p) { toast('الملف مش متاح'); return; }
    var c = linkFor(p.phone), m = p.email && isEmail(p.email) ? { href: 'mailto:' + p.email, text: p.email } : null;
    el('viewTitle').textContent = p.name || 'ملف مهني';
    el('viewBody').innerHTML = '<div class="pcard" style="border:0;padding:0">'
      + '<p class="phead">' + esc(p.headline || '') + '</p>'
      + '<div class="badges" style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">'
      + '<span class="badge city">' + esc(p.city || '') + '</span>'
      + '<span class="badge">' + esc(p.years) + ' سنة خبرة</span>'
      + (p.certs ? '<span class="badge">' + esc(p.certs) + '</span>' : '') + '</div>'
      + (p.qual ? '<div class="meta">' + esc(p.qual) + '</div>' : '')
      + (p.about ? '<p class="sum" style="margin-top:8px">' + esc(p.about) + '</p>' : '')
      + '<div class="contact">'
      + (c ? '<a href="' + esc(c.href) + '" target="_blank" rel="noopener">' + esc(c.text) + '</a>' : '')
      + (m ? '<a href="' + esc(m.href) + '">' + esc(m.text) + '</a>' : '')
      + (p.cv ? '<a href="' + esc(p.cv) + '" target="_blank" rel="noopener">السيرة الذاتية</a>' : '')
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

  function render() { renderJobs(); renderTalent(); }

  /* ---------- events ---------- */
  function bind() {
    document.querySelectorAll('.tab').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.dataset.tab); });
    });
    el('authBtn').addEventListener('click', function () { openAuth('in'); });
    el('outBtn').addEventListener('click', function () {
      if (!initFB()) return;
      auth.signOut().then(function () { toast('خرجت'); });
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
        if (!initFB()) return;
        var start = state.user ? Promise.resolve() : auth.signInAnonymously();
        start.then(function () {
          return db.collection('mihna_reports').add({ jobId: j.id, uid: auth.currentUser.uid, ts: Date.now() });
        }).then(function () {
          return db.collection('mihna_jobs').doc(j.id).update({ reports: firebase.firestore.FieldValue.increment(1) });
        }).then(function () {
          localStorage.setItem(key, '1');
          toast('شكرًا — البلاغ وصل، والوظيفة بتتشال لو تكرر');
        }).catch(function (err) { console.warn('report', err); toast('البلاغ ماقدروش يتبعت — جرّب تاني'); });
      } else if (t.dataset.del) {
        if (!confirm('تحذف الوظيفة دي؟')) return;
        db.collection('mihna_jobs').doc(j.id).delete().then(function () {
          toast('اتحذفت'); loadJobs();
        }).catch(function () { toast('الحذف ماقدروش يكمّل'); });
      }
    });

    el('talentList').addEventListener('click', function (e) {
      var a = e.target.closest('a'); if (a) return;
      var card = e.target.closest('.pcard'); if (!card) return;
    });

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
    if (!initFB()) {
      el('jobsList').innerHTML = '<div class="empty" style="grid-column:1/-1"><b>مش قادرين نحمّل المنصة</b>الشبكة أو السكربتات مش متاحة دلوقتي — جرّب تحديث الصفحة.</div>';
      return;
    }
    auth.onAuthStateChanged(onAuthChange);
    loadJobs();
    loadProfiles();

    var hash = (location.hash || '').replace('#', '');
    if (['jobs', 'post', 'profile', 'talent'].indexOf(hash) !== -1) switchTab(hash);

    var params = new URLSearchParams(location.search);
    if (params.get('j')) {
      var want = params.get('j');
      var iv = setInterval(function () {
        var j = state.jobs.filter(function (x) { return x.id === want; })[0];
        if (j) { clearInterval(iv); el('q').value = ''; switchTab('jobs'); toast(j.title || ''); }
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
