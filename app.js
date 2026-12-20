(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const DEFAULTS = { initial: 25000, contribution: 1200, rate: 8.5, years: 20, compFreq: 12, monthly: true, stepUp: false, inflation: false, currency: 'EUR' };
  const INFLATION = 0.025;
  // true = il faut être connecté pour utiliser le calculateur ; false = usage libre, compte facultatif
  const REQUIRE_LOGIN = true;
  const STEP_UP = 0.03;

  /* ---------- Devises ---------- */
  const CUR = {
    EUR: { locale: 'fr-FR', sym: '€', code: 'EUR' },
    USD: { locale: 'en-US', sym: '$', code: 'USD' },
    XOF: { locale: 'fr-FR', sym: 'FCFA', code: 'XOF' },
  };
  let currency = 'EUR';
  let isMonthly = true;

  function money(v) {
    return new Intl.NumberFormat(CUR[currency].locale, { style: 'currency', currency, maximumFractionDigits: 0 }).format(Math.round(v));
  }
  function short(v) {
    const n = (x, d) => x.toLocaleString(CUR[currency].locale, { minimumFractionDigits: d, maximumFractionDigits: d });
    const s = CUR[currency].sym;
    if (v >= 1e6) return `${n(v / 1e6, 2)} M${s}`;
    if (v >= 1e3) return `${n(v / 1e3, 1)} k${s}`;
    return `${n(Math.round(v), 0)} ${s}`;
  }
  const pct = (x, d = 1) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }) + ' %';

  /* ---------- Calcul ---------- */
  function simulate(p) {
    let nominal = p.rate / 100;
    // inflation : taux réel = (1+r)/(1+i) - 1
    if (p.inflation) nominal = (1 + nominal) / (1 + INFLATION) - 1;
    const monthlyRate = Math.pow(1 + nominal / p.compFreq, p.compFreq / 12) - 1;
    let deposit = p.monthly ? p.contribution : p.contribution / 12;
    let balance = p.initial;
    let invested = p.initial;
    const history = [{ year: 0, balance, invested }];
    for (let y = 1; y <= p.years; y++) {
      if (p.stepUp && y > 1) deposit *= 1 + STEP_UP;
      for (let m = 0; m < 12; m++) {
        balance += deposit;
        invested += deposit;
        balance *= 1 + monthlyRate;
      }
      history.push({ year: y, balance, invested });
    }
    return history;
  }

  /* ---------- Lecture / écriture des champs ---------- */
  function getParams() {
    const num = (id, d) => {
      const v = parseFloat(String($(id).value).replace(',', '.'));
      return Number.isFinite(v) ? v : d;
    };
    return {
      initial: Math.max(0, num('initial-capital', 0)),
      contribution: Math.max(0, num('recurring-contribution', 0)),
      rate: Math.min(100, Math.max(0, num('interest-rate', 0))),
      years: Math.min(60, Math.max(1, Math.round(num('years-slider', 1)))),
      compFreq: parseInt($('compound-frequency').value, 10) || 12,
      monthly: isMonthly,
      stepUp: $('step-up-toggle').checked,
      inflation: $('inflation-toggle').checked,
      currency,
    };
  }

  const CHIP_ON = 'year-chip px-2.5 py-1 rounded-lg bg-surface-container-high ring-1 ring-primary/40 font-label-sm text-label-sm text-primary font-semibold transition-all';
  const CHIP_OFF = 'year-chip px-2.5 py-1 rounded-lg bg-surface-container font-label-sm text-label-sm text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high transition-all';
  const SC_ON = 'scenario-btn group active-scenario flex items-center gap-space-xs px-space-sm py-1.5 rounded-xl bg-surface-container-high text-primary ring-1 ring-primary/30 transition-all shadow-sm font-semibold';
  const SC_OFF = 'scenario-btn group flex items-center gap-space-xs px-space-sm py-1.5 rounded-xl bg-surface-container-low hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-all';
  const SEG_ON = 'px-2 py-0.5 rounded-md font-label-sm text-label-sm bg-surface-container text-primary font-medium shadow-sm transition-all';
  const SEG_OFF = 'px-2 py-0.5 rounded-md font-label-sm text-label-sm text-on-surface-variant hover:text-on-surface transition-all';

  function setParams(p) {
    p = { ...DEFAULTS, ...p };
    $('initial-capital').value = $('initial-slider').value = p.initial;
    $('recurring-contribution').value = $('recurring-slider').value = p.contribution;
    $('interest-rate').value = $('rate-slider').value = p.rate;
    $('years-slider').value = p.years;
    $('compound-frequency').value = String(p.compFreq);
    $('step-up-toggle').checked = p.stepUp;
    $('inflation-toggle').checked = p.inflation;
    setFrequency(p.monthly, false);
    setCurrency(p.currency, false);
    calculate();
  }

  function setFrequency(monthly, recalc = true) {
    isMonthly = monthly;
    $('freq-monthly').className = monthly ? SEG_ON : SEG_OFF;
    $('freq-annually').className = monthly ? SEG_OFF : SEG_ON;
    $('contrib-period-label').textContent = monthly ? '/ MOIS' : '/ AN';
    updateLabels();
    if (recalc) calculate();
  }

  function setCurrency(c, recalc = true) {
    currency = CUR[c] ? c : 'EUR';
    $('currency-select').value = currency;
    document.querySelectorAll('.cur-sym').forEach((e) => (e.textContent = CUR[currency].sym));
    document.querySelectorAll('.cur-code').forEach((e) => (e.textContent = currency));
    updateLabels();
    if (recalc) calculate();
  }

  function updateLabels() {
    const f = (v) => new Intl.NumberFormat(CUR[currency].locale, { style: 'currency', currency, maximumFractionDigits: 0 }).format(v);
    $('lbl-init-min').textContent = f(1000);
    $('lbl-init-max').textContent = f(250000);
    $('lbl-rec-min').textContent = f(0);
    $('lbl-rec-max').textContent = f(10000) + (isMonthly ? ' / mois' : ' / an');
  }

  /* ---------- Affichage ---------- */
  function calculate() {
    const p = getParams();
    const hist = simulate(p);
    const last = hist[hist.length - 1];
    const final = last.balance, invested = last.invested;
    const interest = Math.max(0, final - invested);
    const gain = invested > 0 ? (interest / invested) * 100 : 0;
    const investedRatio = final > 0 ? (invested / final) * 100 : 100;
    const interestRatio = 100 - investedRatio;

    $('kpi-final-amount').textContent = money(final);
    $('kpi-total-invested').textContent = money(invested);
    $('kpi-total-interest').textContent = money(interest);
    $('gain-badge').innerHTML = `<span class="material-symbols-outlined text-[14px]">trending_up</span>+${pct(gain)}`;
    $('kpi-invested-breakdown').textContent = `${short(p.initial)} initial + ${short(invested - p.initial)} versés`;
    $('kpi-ratio-invested').textContent = `${pct(investedRatio)} du total`;
    $('kpi-ratio-interest').textContent = `${pct(interestRatio)} d’intérêts`;
    $('bar-invested').style.width = `${Math.min(100, Math.max(3, investedRatio))}%`;
    $('bar-interest').style.width = `${Math.min(100, Math.max(3, interestRatio))}%`;

    $('tooltip-title').textContent = `Année ${p.years}`;
    $('tooltip-balance').textContent = money(final);
    $('tooltip-principal').textContent = short(invested);
    $('tooltip-gain').textContent = short(interest);

    $('chart-title').textContent = `Évolution du capital (${p.years} ${p.years > 1 ? 'ans' : 'an'})`;
    $('years-counter-label').textContent = `${p.years} ${p.years > 1 ? 'ans' : 'an'}`;
    document.querySelectorAll('.year-chip').forEach((b) => (b.className = Number(b.dataset.years) === p.years ? CHIP_ON : CHIP_OFF));
    document.querySelectorAll('.scenario-btn').forEach((b) => (b.className = Math.abs(Number(b.dataset.rate) - p.rate) < 1e-9 ? SC_ON : SC_OFF));

    const qs = [1, 2, 3, 4].map((i) => Math.min(p.years, Math.max(1, Math.round((p.years * i) / 4))));
    $('tick-0').textContent = 'Année 0';
    qs.forEach((q, i) => {
      $('tick-' + (i + 1)).textContent = `Année ${q}`;
      $('ms-label-' + (i + 1)).textContent = `Année ${q}`;
      const pt = hist[q];
      $('ms-val-' + (i + 1)).textContent = money(pt.balance);
      $('ms-pct-' + (i + 1)).textContent = `+${pct(pt.invested > 0 ? ((pt.balance - pt.invested) / pt.invested) * 100 : 0, 0)} d’intérêts`;
    });

    // Cartes d'analyse
    const yearlyDeposit = (p.monthly ? p.contribution * 12 : p.contribution);
    let crossYear = null;
    for (let y = 1; y < hist.length; y++) {
      const yearInterest = hist[y].balance - hist[y - 1].balance - (hist[y].invested - hist[y - 1].invested);
      if (yearInterest > hist[y].invested - hist[y - 1].invested) { crossYear = y; break; }
    }
    $('insight-1').textContent = yearlyDeposit <= 0
      ? 'Sans versements réguliers, tout ton rendement provient des intérêts composés sur ton capital de départ.'
      : crossYear
        ? `À partir de l’année ${crossYear}, les intérêts gagnés chaque année dépassent ce que tu verses (${money(yearlyDeposit)}/an) : ton capital travaille plus que toi.`
        : `Sur cet horizon, les intérêts annuels n’atteignent pas encore le montant que tu verses (${money(yearlyDeposit)}/an). Allonge la durée pour voir le point de bascule.`;
    $('insight-2').textContent = invested > 0
      ? `Pour chaque 1 ${CUR[currency].sym} versé, les intérêts composés génèrent ${(interest / invested).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${CUR[currency].sym} de gains supplémentaires.`
      : 'Ajoute un capital pour voir l’effet des intérêts composés.';
    if (p.inflation) $('kpi-final-amount').title = 'Montant exprimé en pouvoir d’achat d’aujourd’hui';

    drawChart(hist, qs, final);
  }

  function drawChart(hist, qs, maxVal) {
    const padX = 40, bottom = 260, top = 30, effW = 600 - padX - 30, effH = bottom - top;
    const scale = Math.max(maxVal * 1.05, 1000);
    const n = hist.length - 1 || 1;
    const X = (i) => padX + (i / n) * effW;
    const Y = (v) => bottom - (v / scale) * effH;
    const line = (key) => hist.map((pt, i) => `${i ? 'L' : 'M'} ${X(i).toFixed(1)} ${Y(pt[key]).toFixed(1)}`).join(' ');
    const area = (key) => `${line(key)} L ${X(n).toFixed(1)} ${bottom} L ${padX} ${bottom} Z`;
    $('svg-total-line').setAttribute('d', line('balance'));
    $('svg-total-area').setAttribute('d', area('balance'));
    $('svg-principal-line').setAttribute('d', line('invested'));
    $('svg-principal-area').setAttribute('d', area('invested'));
    const pts = [0, ...qs];
    $('svg-dots').innerHTML = pts
      .map((q, k) => {
        const last = k === pts.length - 1;
        return `<circle cx="${X(q).toFixed(1)}" cy="${Y(hist[q].balance).toFixed(1)}" r="${last ? 6 : 4.5}" fill="${last ? '#4edea3' : '#0b1326'}" stroke="${last ? '#fff' : '#4edea3'}" stroke-width="2"/>`;
      })
      .join('');
  }

  /* ---------- Contrôles ---------- */
  function bindPair(inputId, sliderId) {
    $(inputId).addEventListener('input', () => { $(sliderId).value = $(inputId).value; calculate(); });
    $(sliderId).addEventListener('input', () => { $(inputId).value = $(sliderId).value; calculate(); });
  }
  bindPair('initial-capital', 'initial-slider');
  bindPair('recurring-contribution', 'recurring-slider');
  bindPair('interest-rate', 'rate-slider');
  $('years-slider').addEventListener('input', calculate);
  document.querySelectorAll('.year-chip').forEach((b) => b.addEventListener('click', () => { $('years-slider').value = b.dataset.years; calculate(); }));
  document.querySelectorAll('.scenario-btn').forEach((b) => b.addEventListener('click', () => { $('interest-rate').value = $('rate-slider').value = b.dataset.rate; calculate(); }));
  const stepRate = (d) => { const v = Math.min(25, Math.max(0.5, (parseFloat($('interest-rate').value) || 0) + d)); $('interest-rate').value = $('rate-slider').value = +v.toFixed(2); calculate(); };
  $('rate-up').addEventListener('click', () => stepRate(0.25));
  $('rate-down').addEventListener('click', () => stepRate(-0.25));
  $('freq-monthly').addEventListener('click', () => setFrequency(true));
  $('freq-annually').addEventListener('click', () => setFrequency(false));
  ['compound-frequency', 'step-up-toggle', 'inflation-toggle'].forEach((id) => $(id).addEventListener('change', calculate));
  $('calculate-btn').addEventListener('click', calculate);
  $('currency-select').addEventListener('change', (e) => setCurrency(e.target.value));
  $('reset-params').addEventListener('click', () => setParams(DEFAULTS));

  $('copy-summary').addEventListener('click', () => {
    const p = getParams();
    const text = `Aura Invest : ${money(p.initial)} + ${money(p.contribution)}${p.monthly ? '/mois' : '/an'} à ${p.rate} % pendant ${p.years} ans → ${$('kpi-final-amount').textContent}`;
    navigator.clipboard?.writeText(text);
    toast('Résumé copié');
  });

  $('btn-export-csv').addEventListener('click', () => {
    const p = getParams();
    const rows = ['Année;Capital versé;Solde;Intérêts'];
    simulate(p).forEach((h) => rows.push([h.year, Math.round(h.invested), Math.round(h.balance), Math.round(h.balance - h.invested)].join(';')));
    const blob = new Blob(['\ufeff' + rows.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `projection_${p.years}_ans.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  /* ---------- API ---------- */
  async function api(method, url, body) {
    const res = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'Erreur réseau'), { status: res.status });
    return data;
  }

  let toastTimer;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 2500);
  }

  /* ---------- Compte utilisateur ---------- */
  let user = null;
  let authMode = 'login';
  let afterAuth = null;

  function renderAuthArea() {
    const box = $('auth-area');
    if (!user) {
      box.innerHTML = `<button id="btn-login" type="button" class="flex items-center gap-space-xs px-space-md py-space-xs bg-primary-container hover:bg-primary text-on-primary-container rounded-xl font-label-md text-label-md font-bold transition-colors"><span class="material-symbols-outlined text-[18px]">person</span><span>Connexion</span></button>`;
      $('btn-login').onclick = () => openAuth('login');
      return;
    }
    const initial = user.name.trim().charAt(0).toUpperCase();
    box.innerHTML = `<button id="btn-user" type="button" class="w-9 h-9 rounded-full bg-primary text-on-primary font-bold flex items-center justify-center" aria-label="Mon compte">${initial}</button>
      <div id="user-menu" class="hidden absolute right-0 mt-2 w-60 bg-surface-container-high rounded-xl shadow-2xl p-space-sm z-50">
        <div class="px-space-sm py-space-xs"><div class="font-label-lg text-label-lg text-on-surface truncate"></div><div class="font-label-sm text-label-sm text-outline truncate"></div></div>
        <button id="btn-my" type="button" class="w-full text-left flex items-center gap-space-xs px-space-sm py-2 rounded-lg hover:bg-surface-container-highest font-label-md text-label-md text-on-surface"><span class="material-symbols-outlined text-[18px]">folder_open</span>Mes simulations</button>
        <button id="btn-logout" type="button" class="w-full text-left flex items-center gap-space-xs px-space-sm py-2 rounded-lg hover:bg-surface-container-highest font-label-md text-label-md text-on-surface"><span class="material-symbols-outlined text-[18px]">logout</span>Se déconnecter</button>
      </div>`;
    const [n, e] = box.querySelectorAll('#user-menu > div > div');
    n.textContent = user.name; e.textContent = user.email;
    $('btn-user').onclick = (ev) => { ev.stopPropagation(); $('user-menu').classList.toggle('hidden'); };
    $('btn-my').onclick = openDrawer;
    $('btn-logout').onclick = async () => { await api('POST', 'api/index.php/auth/logout'); user = null; renderAuthArea(); closeDrawer(); enforceLogin(); toast('Déconnecté'); };
  }
  function enforceLogin() {
    if (REQUIRE_LOGIN && !user) openAuth('login', 'Connecte-toi ou crée un compte pour utiliser le calculateur.');
  }
  document.addEventListener('click', () => $('user-menu')?.classList.add('hidden'));

  function openAuth(mode, message) {
    setAuthMode(mode);
    $('auth-error').classList.add('hidden');
    if (message) $('auth-sub').textContent = message;
    $('auth-close').classList.toggle('hidden', REQUIRE_LOGIN && !user);
    $('auth-modal').classList.remove('hidden');
    setTimeout(() => (mode === 'register' ? $('auth-name') : $('auth-email')).focus(), 30);
  }
  function closeAuth() { if (REQUIRE_LOGIN && !user) return; $('auth-modal').classList.add('hidden'); afterAuth = null; }

  function setAuthMode(mode) {
    authMode = mode;
    const reg = mode === 'register';
    $('auth-title').textContent = reg ? 'Créer un compte' : 'Connexion';
    $('auth-sub').textContent = reg ? 'Gratuit, pour sauvegarder et retrouver tes simulations.' : 'Retrouve tes simulations sur tous tes appareils.';
    $('auth-submit').textContent = reg ? 'Créer mon compte' : 'Se connecter';
    $('field-name').classList.toggle('hidden', !reg);
    $('field-name').classList.toggle('flex', reg);
    $('pwd-hint').classList.toggle('hidden', !reg);
    $('auth-password').autocomplete = reg ? 'new-password' : 'current-password';
    $('tab-login').className = 'px-4 py-1 rounded-md font-label-md text-label-md ' + (reg ? 'text-on-surface-variant' : 'bg-surface-container text-primary font-medium');
    $('tab-register').className = 'px-4 py-1 rounded-md font-label-md text-label-md ' + (reg ? 'bg-surface-container text-primary font-medium' : 'text-on-surface-variant');
  }
  $('tab-login').onclick = () => setAuthMode('login');
  $('tab-register').onclick = () => setAuthMode('register');
  $('auth-close').onclick = closeAuth;
  $('auth-modal').addEventListener('mousedown', (e) => { if (e.target === $('auth-modal')) closeAuth(); });

  $('auth-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('auth-error');
    err.classList.add('hidden');
    const body = { email: $('auth-email').value, password: $('auth-password').value };
    if (authMode === 'register') body.name = $('auth-name').value;
    $('auth-submit').disabled = true;
    try {
      const data = await api('POST', 'api/index.php/auth/' + authMode, body);
      user = data.user;
      $('auth-password').value = '';
      renderAuthArea();
      const cb = afterAuth;
      $('auth-modal').classList.add('hidden');
      afterAuth = null;
      toast(`Bienvenue ${user.name} !`);
      if (cb) cb();
    } catch (ex) {
      err.textContent = ex.message;
      err.classList.remove('hidden');
    } finally {
      $('auth-submit').disabled = false;
    }
  });

  /* ---------- Sauvegarde ---------- */
  function openSave() {
    if (!user) { afterAuth = openSave; openAuth('login', 'Connecte-toi (ou crée un compte) pour sauvegarder cette simulation.'); return; }
    $('save-error').classList.add('hidden');
    $('save-name').value = '';
    $('save-modal').classList.remove('hidden');
    $('save-name').focus();
  }
  $('btn-save').onclick = openSave;
  $('save-cancel').onclick = () => $('save-modal').classList.add('hidden');
  $('save-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('POST', 'api/index.php/scenarios', { name: $('save-name').value, params: getParams() });
      $('save-modal').classList.add('hidden');
      toast('Simulation sauvegardée ✓');
    } catch (ex) {
      $('save-error').textContent = ex.message;
      $('save-error').classList.remove('hidden');
    }
  });

  /* ---------- Mes simulations ---------- */
  async function openDrawer() {
    $('drawer').classList.remove('hidden');
    const list = $('drawer-list');
    list.textContent = 'Chargement…';
    try {
      const { scenarios } = await api('GET', 'api/index.php/scenarios');
      list.textContent = '';
      if (!scenarios.length) {
        list.innerHTML = '<p class="font-body-sm text-body-sm text-on-surface-variant">Aucune simulation pour le moment. Règle tes paramètres puis clique sur « Sauvegarder ».</p>';
        return;
      }
      scenarios.forEach((s) => list.appendChild(scenarioCard(s)));
    } catch (ex) {
      list.textContent = ex.message;
    }
  }
  function scenarioCard(s) {
    const p = s.params;
    const final = simulate(p).pop().balance;
    const fmt = (v) => new Intl.NumberFormat(CUR[p.currency].locale, { style: 'currency', currency: p.currency, maximumFractionDigits: 0 }).format(Math.round(v));
    const el = document.createElement('div');
    el.className = 'bg-surface-container rounded-xl p-space-md flex flex-col gap-space-xs';
    el.innerHTML = `<div class="flex items-start justify-between gap-2"><div class="font-label-lg text-label-lg text-on-surface"></div>
      <button type="button" data-del class="text-outline hover:text-error p-1" aria-label="Supprimer"><span class="material-symbols-outlined text-[18px]">delete</span></button></div>
      <div class="font-label-sm text-label-sm text-on-surface-variant"></div>
      <div class="flex items-center justify-between"><span class="font-numeric-ticker-md text-numeric-ticker-md text-primary"></span>
      <button type="button" data-load class="px-3 py-1.5 rounded-lg bg-primary-container text-on-primary-container font-label-md text-label-md font-bold">Charger</button></div>`;
    el.querySelector('.text-on-surface').textContent = s.name;
    el.querySelector('.text-on-surface-variant').textContent = `${fmt(p.initial)} + ${fmt(p.contribution)}${p.monthly ? '/mois' : '/an'} · ${p.rate} % · ${p.years} ans`;
    el.querySelector('.text-primary').textContent = fmt(final);
    el.querySelector('[data-load]').onclick = () => { setParams(p); closeDrawer(); toast(`« ${s.name} » chargée`); };
    el.querySelector('[data-del]').onclick = async () => {
      if (!confirm(`Supprimer « ${s.name} » ?`)) return;
      try { await api('DELETE', 'api/index.php/scenarios/' + s.id); el.remove(); toast('Supprimée'); } catch (ex) { toast(ex.message); }
    };
    return el;
  }
  function closeDrawer() { $('drawer').classList.add('hidden'); }
  $('drawer-close').onclick = closeDrawer;
  $('drawer-bg').onclick = closeDrawer;
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeAuth(); closeDrawer(); $('save-modal').classList.add('hidden'); }
  });

  /* ---------- Démarrage ---------- */
  setParams(DEFAULTS);
  renderAuthArea();
  api('GET', 'api/index.php/auth/me').then((d) => { user = d.user; renderAuthArea(); enforceLogin(); }).catch(() => enforceLogin());
})();
