/* ============================================================
   GlicDiário - app.js
   100% local (localStorage), offline, tema claro/escuro,
   gerador de PDF visual com gráfico e compartilhamento WhatsApp.
   ============================================================ */
(function () {
  'use strict';

  // ---------- Constantes ----------
  var LS_PREFIX = 'glicdiario.';
  var KEYS = {
    glucose: LS_PREFIX + 'glucose',
    meds: LS_PREFIX + 'meds',
    doses: LS_PREFIX + 'doses',
    meals: LS_PREFIX + 'meals',
    settings: LS_PREFIX + 'settings',
    theme: LS_PREFIX + 'theme'
  };
  var DEFAULT_SETTINGS = { targetLow: 70, targetHigh: 140, hypo: 70, hyper: 180, notificationsEnabled: false };

  var TAG_LABELS = {
    jejum: 'Jejum', pre: 'Pré-refeição', pos: 'Pós-refeição',
    dormir: 'Antes de dormir', noturna: 'Noturna', atividade: 'Atividade física'
  };
  var MEAL_LABELS = {
    cafe: 'Café da manhã', lanche_manha: 'Lanche da manhã', almoco: 'Almoço',
    lanche_tarde: 'Lanche da tarde', jantar: 'Jantar', ceia: 'Ceia'
  };
  var MED_TYPE_LABELS = { oral: 'Oral', insulina: 'Insulina' };
  var DOSE_STATUS_LABELS = { taken: 'Tomada', skipped: 'Ignorada', pending: 'Pendente' };

  // ---------- Estado ----------
  var state = {
    glucose: [], meds: [], doses: [], meals: [], settings: Object.assign({}, DEFAULT_SETTINGS),
    medFormTimes: [],
    activeReminder: null,
    snoozedUntil: {},
    glucoseListLimit: 30,
    menuWeek: null
  };

  var reportState = { mode: 'days', days: 30, from: '', to: '' };

  // ---------- Utilitários ----------
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function uid() {
    return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function load(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function save(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { toast('Erro ao salvar no armazenamento local.'); }
  }

  function loadAll() {
    state.glucose = load(KEYS.glucose, []);
    state.meds = load(KEYS.meds, []);
    state.doses = load(KEYS.doses, []);
    state.meals = load(KEYS.meals, []);
    state.settings = Object.assign({}, DEFAULT_SETTINGS, load(KEYS.settings, {}));
  }
  function saveAll() {
    save(KEYS.glucose, state.glucose);
    save(KEYS.meds, state.meds);
    save(KEYS.doses, state.doses);
    save(KEYS.meals, state.meals);
    save(KEYS.settings, state.settings);
  }

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDateTime(iso) {
    var d = new Date(iso);
    return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function fmtDate(iso) {
    var d = new Date(iso);
    return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear();
  }
  function fmtTime(iso) {
    var d = new Date(iso);
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function toLocalInputValue(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function startOfDay(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function daysAgo(n) { var d = new Date(); d.setDate(d.getDate() - n); return startOfDay(d); }
  function isSameDay(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.add('hidden'); }, 3000);
  }

  function copyTextFallback(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        toast('Copiado para a área de transferência!');
      }).catch(function () {
        legacyCopy(text);
      });
    } else {
      legacyCopy(text);
    }
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      ta.remove();
      toast('Copiado para a área de transferência!');
    } catch (e) {
      toast('Selecione o texto e toque em Copiar.');
    }
  }

  // ---------- Tema Claro / Escuro ----------
  function applyTheme(theme) {
    var isDark = (theme === 'dark');
    document.body.classList.toggle('dark-mode', isDark);
    var moon = $('#icon-theme-moon');
    var sun = $('#icon-theme-sun');
    if (moon) moon.classList.toggle('hidden', isDark);
    if (sun) sun.classList.toggle('hidden', !isDark);
    var metaTheme = $('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isDark ? '#0f766e' : '#0d9488');
  }
  function initTheme() {
    var saved = 'light';
    try { saved = localStorage.getItem(KEYS.theme) || 'light'; } catch (e) {}
    applyTheme(saved);
  }
  $('#btn-theme').addEventListener('click', function () {
    var isDark = !document.body.classList.contains('dark-mode');
    var next = isDark ? 'dark' : 'light';
    try { localStorage.setItem(KEYS.theme, next); } catch (e) {}
    applyTheme(next);
    drawChart('dash-chart', 7);
    drawChart('glu-chart', parseInt($('#glu-chart-period').value, 10));
    toast(isDark ? 'Tema escuro ativado.' : 'Tema claro ativado.');
  });

  // ---------- Confirmação genérica ----------
  var confirmCallback = null;
  function askConfirm(text, onYes) {
    $('#confirm-text').textContent = text;
    confirmCallback = onYes;
    $('#confirm-modal').classList.remove('hidden');
  }
  $('#confirm-yes').addEventListener('click', function () {
    $('#confirm-modal').classList.add('hidden');
    var cb = confirmCallback; confirmCallback = null;
    if (cb) cb();
  });
  $('#confirm-no').addEventListener('click', function () {
    $('#confirm-modal').classList.add('hidden');
    confirmCallback = null;
  });

  // ---------- Navegação por abas ----------
  function switchTab(name) {
    $all('.tab-panel').forEach(function (p) { p.classList.toggle('active', p.dataset.tab === name); });
    $all('.tab-btn').forEach(function (b) {
      var on = b.dataset.tab === name;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    window.scrollTo(0, 0);
    renderAll();
  }
  $all('.tab-btn').forEach(function (b) {
    b.addEventListener('click', function () { switchTab(b.dataset.tab); });
  });
  $all('[data-goto]').forEach(function (b) {
    b.addEventListener('click', function () { switchTab(b.dataset.goto); });
  });

  // ---------- Validação ----------
  function setError(inputId, msg) {
    var el = $('[data-error-for="' + inputId + '"]');
    if (el) el.textContent = msg || '';
  }
  function clearErrors(form) {
    $all('.field-error', form).forEach(function (e) { e.textContent = ''; });
  }

  // ============================================================
  //  GLICOSE
  // ============================================================
  function addGlucose(e) {
    e.preventDefault();
    var form = e.target;
    clearErrors(form);
    var val = parseFloat($('#glu-value').value);
    var dtStr = $('#glu-datetime').value;
    var tag = $('#glu-tag').value;
    var note = $('#glu-note').value.trim();
    var ok = true;
    if (!val || isNaN(val) || val < 20 || val > 800) {
      setError('glu-value', 'Informe um valor entre 20 e 800 mg/dL.');
      ok = false;
    }
    if (!dtStr) {
      setError('glu-datetime', 'Informe a data e hora.');
      ok = false;
    }
    if (!ok) return;
    state.glucose.push({ id: uid(), ts: new Date(dtStr).toISOString(), value: Math.round(val), tag: tag, note: note });
    save(KEYS.glucose, state.glucose);
    form.reset();
    setDefaultDateTime();
    toast('Registro de glicose salvo.');
    renderAll();
  }

  function deleteGlucose(id) {
    askConfirm('Excluir este registro de glicose?', function () {
      state.glucose = state.glucose.filter(function (g) { return g.id !== id; });
      save(KEYS.glucose, state.glucose);
      toast('Registro excluído.');
      renderAll();
    });
  }

  function glucoseStats(records) {
    if (!records.length) return null;
    var s = state.settings;
    var sum = 0, min = Infinity, max = -Infinity, inTarget = 0, hypo = 0, hyper = 0;
    records.forEach(function (r) {
      sum += r.value;
      if (r.value < min) min = r.value;
      if (r.value > max) max = r.value;
      if (r.value >= s.targetLow && r.value <= s.targetHigh) inTarget++;
      if (r.value < s.hypo) hypo++;
      if (r.value > s.hyper) hyper++;
    });
    return {
      count: records.length,
      avg: Math.round(sum / records.length),
      min: min, max: max,
      inTargetPct: Math.round((inTarget / records.length) * 100),
      hypo: hypo, hyper: hyper
    };
  }

  function renderGlucoseStats() {
    var days = parseInt($('#glu-period').value, 10);
    var from = daysAgo(days).getTime();
    var recs = state.glucose.filter(function (g) { return new Date(g.ts).getTime() >= from; });
    var box = $('#glu-stats');
    var st = glucoseStats(recs);
    if (!st) {
      box.innerHTML = '<p class="empty-msg">Sem registros no período.</p>';
      return;
    }
    box.innerHTML =
      statBox('Média', st.avg, 'mg/dL') +
      statBox('No alvo', st.inTargetPct + '%', st.count + ' registros', 'in-target') +
      statBox('Mínimo', st.min, 'mg/dL', 'hypo') +
      statBox('Máximo', st.max, 'mg/dL', 'hyper') +
      statBox('Hipo', st.hypo, 'ocorrências', 'hypo') +
      statBox('Hiper', st.hyper, 'ocorrências', 'hyper');
  }

  function statBox(label, value, sub, cls) {
    if (cls === 'in-target') {
      var pct = parseInt(String(value).replace(/[^\d]/g, ''), 10) || 0;
      pct = Math.max(0, Math.min(100, pct));
      var r = 24;
      var c = 2 * Math.PI * r;
      var offset = c - (pct / 100) * c;
      return '<div class="stat-box stat-box-3d in-target">' +
        '<div class="stat-label">' + label + '</div>' +
        '<div class="gauge-3d-wrap">' +
          '<svg class="gauge-3d-svg" viewBox="0 0 64 64">' +
            '<defs>' +
              '<linearGradient id="glicRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">' +
                '<stop offset="0%" stop-color="#34d399"/>' +
                '<stop offset="100%" stop-color="#059669"/>' +
              '</linearGradient>' +
            '</defs>' +
            '<circle class="gauge-track" cx="32" cy="32" r="' + r + '"/>' +
            '<circle class="gauge-fill" cx="32" cy="32" r="' + r + '" stroke="url(#glicRingGrad)" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + offset.toFixed(1) + '"/>' +
          '</svg>' +
          '<div class="gauge-3d-val">' + pct + '%</div>' +
        '</div>' +
        '<div class="stat-sub">' + (sub || '') + '</div></div>';
    }
    return '<div class="stat-box stat-box-3d ' + (cls || '') + '">' +
      '<div class="stat-label">' + label + '</div>' +
      '<div class="stat-value">' + value + '</div>' +
      '<div class="stat-sub">' + (sub || '') + '</div></div>';
  }

  function renderGlucoseList() {
    var ul = $('#glu-list');
    var sorted = state.glucose.slice().sort(function (a, b) { return new Date(b.ts) - new Date(a.ts); });
    $('#glu-count').textContent = sorted.length + ' registro(s)';
    $('#glu-empty').classList.toggle('hidden', sorted.length > 0);
    ul.innerHTML = '';
    var s = state.settings;
    var limit = state.glucoseListLimit || 30;
    var shown = sorted.slice(0, limit);
    shown.forEach(function (g) {
      var cls = g.value < s.hypo ? 'low' : (g.value > s.hyper ? 'high' : 'ok');
      var li = document.createElement('li');
      li.className = 'record-item';
      var tagHtml = g.tag ? '<span class="tag-pill">' + TAG_LABELS[g.tag] + '</span>' : '';
      var noteHtml = g.note ? '<div class="rec-sub">' + escapeHtml(g.note) + '</div>' : '';
      li.innerHTML =
        '<div class="rec-main">' +
          '<div class="rec-title">' + fmtDateTime(g.ts) + tagHtml + '</div>' +
          noteHtml +
        '</div>' +
        '<div class="rec-value ' + cls + '">' + g.value + ' <span style="font-size:0.75rem;font-weight:400">mg/dL</span></div>' +
        '<button class="del-btn" data-del-glu="' + g.id + '" aria-label="Excluir registro" title="Excluir">' + trashIcon() + '</button>';
      ul.appendChild(li);
    });
    $all('[data-del-glu]', ul).forEach(function (b) {
      b.addEventListener('click', function () { deleteGlucose(b.dataset.delGlu); });
    });
    var btnMore = $('#glu-load-more');
    var progress = $('#glu-list-progress');
    var hasMore = sorted.length > limit;
    btnMore.classList.toggle('hidden', !hasMore);
    btnMore.textContent = 'Carregar mais (+30)';
    progress.textContent = hasMore
      ? 'Mostrando ' + shown.length + ' de ' + sorted.length + ' registro(s)'
      : (sorted.length ? 'Todos os ' + sorted.length + ' registro(s) mostrados' : '');
  }

  $('#glu-load-more').addEventListener('click', function () {
    state.glucoseListLimit = (state.glucoseListLimit || 30) + 30;
    renderGlucoseList();
  });

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function trashIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';
  }

  // ============================================================
  //  GRÁFICO CANVAS 2D COM RELEVO 3D
  // ============================================================
  function renderChartOnCanvas(canvas, recs, days, isDark, forPdf) {
    var ctx = canvas.getContext('2d');
    var dpr = forPdf ? 1 : (window.devicePixelRatio || 1);
    var cssW = forPdf ? canvas.width : (canvas.clientWidth || 600);
    var cssH = forPdf ? canvas.height : (canvas.clientHeight || parseInt(canvas.getAttribute('height'), 10) || 240);
    if (cssW < 50) return;
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    if (forPdf) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cssW, cssH);
    }

    var s = state.settings;
    var padL = 44, padR = 16, padT = 18, padB = 28;
    var w = cssW - padL - padR, h = cssH - padT - padB;

    var yMax = 200;
    recs.forEach(function (r) { if (r.value > yMax) yMax = r.value; });
    yMax = Math.ceil((yMax + 20) / 50) * 50;
    var yMin = 0;

    function yPos(v) { return padT + h - ((v - yMin) / (yMax - yMin)) * h; }
    function xPos(ts) {
      if (recs.length <= 1) return padL + w / 2;
      var t0 = new Date(recs[0].ts).getTime();
      var t1 = new Date(recs[recs.length - 1].ts).getTime();
      var span = Math.max(t1 - t0, 1);
      return padL + ((ts - t0) / span) * w;
    }

    var yLow = yPos(s.targetHigh), yHigh = yPos(s.targetLow);
    var bandGrad = ctx.createLinearGradient(0, yHigh, 0, yLow);
    if (isDark) {
      bandGrad.addColorStop(0, 'rgba(20, 184, 166, 0.22)');
      bandGrad.addColorStop(1, 'rgba(20, 184, 166, 0.06)');
    } else {
      bandGrad.addColorStop(0, 'rgba(16, 185, 129, 0.22)');
      bandGrad.addColorStop(1, 'rgba(187, 247, 208, 0.45)');
    }
    ctx.fillStyle = bandGrad;
    ctx.fillRect(padL, yHigh, w, Math.max(0, yLow - yHigh));

    ctx.strokeStyle = isDark ? '#334155' : '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.fillStyle = isDark ? '#94a3b8' : '#64748b';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    var step = yMax <= 200 ? 50 : 100;
    for (var v = 0; v <= yMax; v += step) {
      var y = yPos(v);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + w, y); ctx.stroke();
      ctx.fillText(String(v), padL - 6, y);
    }

    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#dc2626';
    ctx.beginPath(); ctx.moveTo(padL, yPos(s.hypo)); ctx.lineTo(padL + w, yPos(s.hypo)); ctx.stroke();
    ctx.strokeStyle = '#ea580c';
    ctx.beginPath(); ctx.moveTo(padL, yPos(s.hyper)); ctx.lineTo(padL + w, yPos(s.hyper)); ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = isDark ? '#94a3b8' : '#64748b';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    if (recs.length) {
      var t0 = new Date(recs[0].ts).getTime();
      var t1 = new Date(recs[recs.length - 1].ts).getTime();
      var ticks = Math.min(5, Math.max(1, days));
      for (var i = 0; i <= ticks; i++) {
        var tt = t0 + ((t1 - t0) * i / Math.max(ticks, 1));
        var dd = new Date(tt);
        ctx.fillText(pad2(dd.getDate()) + '/' + pad2(dd.getMonth() + 1), xPos(tt), padT + h + 6);
      }
    }

    if (!recs.length) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Sem registros no período', padL + w / 2, padT + h / 2);
      return;
    }

    if (recs.length > 1) {
      var areaGrad = ctx.createLinearGradient(0, padT, 0, padT + h);
      areaGrad.addColorStop(0, isDark ? 'rgba(45, 212, 191, 0.35)' : 'rgba(13, 148, 136, 0.30)');
      areaGrad.addColorStop(1, 'rgba(13, 148, 136, 0.0)');
      ctx.beginPath();
      recs.forEach(function (r, idx) {
        var x = xPos(new Date(r.ts).getTime()), y = yPos(r.value);
        if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.lineTo(xPos(new Date(recs[recs.length - 1].ts).getTime()), padT + h);
      ctx.lineTo(xPos(new Date(recs[0].ts).getTime()), padT + h);
      ctx.closePath();
      ctx.fillStyle = areaGrad;
      ctx.fill();
    }

    ctx.save();
    ctx.shadowColor = isDark ? 'rgba(45, 212, 191, 0.5)' : 'rgba(13, 148, 136, 0.38)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 4;
    ctx.strokeStyle = isDark ? '#2dd4bf' : '#0d9488';
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    recs.forEach(function (r, idx) {
      var x = xPos(new Date(r.ts).getTime()), y = yPos(r.value);
      if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.restore();

    recs.forEach(function (r) {
      var x = xPos(new Date(r.ts).getTime()), y = yPos(r.value);
      var baseColor = isDark ? '#14b8a6' : '#0d9488';
      var lightColor = isDark ? '#99f6e4' : '#5eead4';
      if (r.value < s.hypo) { baseColor = '#dc2626'; lightColor = '#fca5a5'; }
      else if (r.value > s.hyper) { baseColor = '#ea580c'; lightColor = '#fdba74'; }

      var radius = recs.length > 60 ? 3.2 : 4.5;
      var sphereGrad = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.35, 0.5, x, y, radius);
      sphereGrad.addColorStop(0, lightColor);
      sphereGrad.addColorStop(0.55, baseColor);
      sphereGrad.addColorStop(1, baseColor);

      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.25)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 2;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = sphereGrad;
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? '#0f172a' : '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });
  }

  function drawChart(canvasId, days) {
    var canvas = document.getElementById(canvasId);
    if (!canvas) return;
    var isDark = document.body.classList.contains('dark-mode');
    var from = daysAgo(days).getTime();
    var recs = state.glucose.filter(function (g) { return new Date(g.ts).getTime() >= from; })
      .sort(function (a, b) { return new Date(a.ts) - new Date(b.ts); });
    renderChartOnCanvas(canvas, recs, days, isDark, false);
  }

  // ============================================================
  //  MEDICAÇÕES / DOSES / LEMBRETES
  // ============================================================
  function renderMedTimesChips() {
    var box = $('#med-times-list');
    box.innerHTML = '';
    state.medFormTimes.forEach(function (t, i) {
      var chip = document.createElement('span');
      chip.className = 'time-chip';
      chip.innerHTML = t + ' <button type="button" data-time-idx="' + i + '" aria-label="Remover horário">×</button>';
      box.appendChild(chip);
    });
    $all('[data-time-idx]', box).forEach(function (b) {
      b.addEventListener('click', function () {
        state.medFormTimes.splice(parseInt(b.dataset.timeIdx, 10), 1);
        renderMedTimesChips();
      });
    });
  }
  $('#btn-add-time').addEventListener('click', function () {
    var v = $('#med-time-input').value;
    if (!v) { toast('Selecione um horário.'); return; }
    if (state.medFormTimes.indexOf(v) === -1) {
      state.medFormTimes.push(v);
      state.medFormTimes.sort();
    }
    $('#med-time-input').value = '';
    renderMedTimesChips();
  });

  function addMed(e) {
    e.preventDefault();
    var form = e.target;
    clearErrors(form);
    var name = $('#med-name').value.trim();
    if (!name) { setError('med-name', 'Informe o nome da medicação.'); return; }
    var type = $('#med-type').value;
    var dose = parseFloat($('#med-dose').value) || 0;
    var unit = $('#med-unit').value.trim() || (type === 'insulina' ? 'UI' : 'mg');
    var active = $('#med-active').checked;
    state.meds.push({ id: uid(), name: name, type: type, dose: dose, unit: unit, times: state.medFormTimes.slice(), active: active });
    save(KEYS.meds, state.meds);
    form.reset();
    $('#med-active').checked = true;
    state.medFormTimes = [];
    renderMedTimesChips();
    toast('Medicação salva.');
    renderAll();
  }

  function toggleMedActive(id) {
    state.meds.forEach(function (m) { if (m.id === id) m.active = !m.active; });
    save(KEYS.meds, state.meds);
    renderAll();
  }
  function deleteMed(id) {
    askConfirm('Excluir esta medicação e seu histórico de doses?', function () {
      state.meds = state.meds.filter(function (m) { return m.id !== id; });
      state.doses = state.doses.filter(function (d) { return d.medId !== id; });
      save(KEYS.meds, state.meds); save(KEYS.doses, state.doses);
      toast('Medicação excluída.');
      renderAll();
    });
  }

  function upcomingDoses() {
    var now = new Date();
    var today = startOfDay(now);
    var tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
    var result = [];
    var activeMeds = state.meds.filter(function (m) { return m.active && m.times && m.times.length; });
    [today, tomorrow].forEach(function (day, dayIdx) {
      activeMeds.forEach(function (m) {
        m.times.forEach(function (t) {
          var parts = t.split(':');
          var scheduled = new Date(day);
          scheduled.setHours(parseInt(parts[0], 10), parseInt(parts[1], 10), 0, 0);
          if (dayIdx === 0 && scheduled.getTime() < now.getTime() - 2 * 3600 * 1000) return;
          var already = state.doses.some(function (d) {
            if (d.medId !== m.id) return false;
            var dd = new Date(d.ts);
            return isSameDay(dd, day) && d.scheduledTime === t;
          });
          result.push({
            med: m, scheduledTime: t, scheduled: scheduled,
            dayOffset: dayIdx, alreadyRegistered: already,
            key: m.id + '|' + fmtDate(scheduled.toISOString()) + '|' + t
          });
        });
      });
    });
    result.sort(function (a, b) { return a.scheduled - b.scheduled; });
    return result;
  }

  function findDoseRecord(medId, day, scheduledTime) {
    return state.doses.find(function (d) {
      if (d.medId !== medId || d.scheduledTime !== scheduledTime) return false;
      return isSameDay(new Date(d.ts), day);
    });
  }

  function markDose(medId, scheduledTime, scheduledDate, status) {
    var existing = findDoseRecord(medId, scheduledDate, scheduledTime);
    var med = state.meds.find(function (m) { return m.id === medId; });
    if (existing) {
      existing.status = status;
      existing.ts = new Date().toISOString();
    } else {
      state.doses.push({
        id: uid(), medId: medId, ts: new Date().toISOString(),
        scheduledTime: scheduledTime, status: status,
        dose: med ? med.dose : 0, unit: med ? med.unit : ''
      });
    }
    save(KEYS.doses, state.doses);
    toast(status === 'taken' ? 'Dose marcada como tomada.' : (status === 'skipped' ? 'Dose ignorada.' : 'Dose adiada.'));
    renderAll();
  }

  function renderUpcoming(containerId, limit) {
    var box = document.getElementById(containerId);
    if (!box) return;
    var list = upcomingDoses();
    if (limit) list = list.slice(0, limit);
    box.innerHTML = '';
    if (!list.length) {
      if (containerId === 'upcoming-doses') $('#upcoming-empty').classList.remove('hidden');
      else box.innerHTML = '<p class="empty-msg">Nenhuma dose prevista.</p>';
      return;
    }
    if (containerId === 'upcoming-doses') $('#upcoming-empty').classList.add('hidden');
    list.forEach(function (item) {
      var med = item.med;
      var rec = findDoseRecord(med.id, item.scheduled, item.scheduledTime);
      var status = rec ? rec.status : 'pending';
      var div = document.createElement('div');
      div.className = 'upcoming-item ' + status;
      var dayLabel = item.dayOffset === 1 ? ' (amanhã)' : '';
      var doseLabel = med.dose ? med.dose + ' ' + med.unit : '—';
      div.innerHTML =
        '<div class="upcoming-time">' + item.scheduledTime + '</div>' +
        '<div class="upcoming-info">' +
          '<div class="upcoming-name">' + escapeHtml(med.name) + dayLabel + '</div>' +
          '<div class="upcoming-dose">' + MED_TYPE_LABELS[med.type] + ' · dose: ' + doseLabel + '</div>' +
        '</div>' +
        '<div class="upcoming-actions">' +
          (rec ? '<span class="status-badge ' + status + '">' + DOSE_STATUS_LABELS[status] + '</span>' :
            '<button class="btn btn-small btn-primary" data-dose-taken="' + med.id + '" data-time="' + item.scheduledTime + '" data-date="' + item.scheduled.toISOString() + '">Tomar</button>' +
            '<button class="btn btn-small btn-ghost" data-dose-skip="' + med.id + '" data-time="' + item.scheduledTime + '" data-date="' + item.scheduled.toISOString() + '">Ignorar</button>') +
        '</div>';
      box.appendChild(div);
    });
    $all('[data-dose-taken]', box).forEach(function (b) {
      b.addEventListener('click', function () { markDose(b.dataset.doseTaken, b.dataset.time, new Date(b.dataset.date), 'taken'); });
    });
    $all('[data-dose-skip]', box).forEach(function (b) {
      b.addEventListener('click', function () { markDose(b.dataset.doseSkip, b.dataset.time, new Date(b.dataset.date), 'skipped'); });
    });
  }

  function renderMedList() {
    var ul = $('#med-list');
    $('#med-count').textContent = state.meds.length + ' cadastrada(s)';
    $('#med-empty').classList.toggle('hidden', state.meds.length > 0);
    ul.innerHTML = '';
    state.meds.forEach(function (m) {
      var li = document.createElement('li');
      li.className = 'record-item';
      var times = (m.times && m.times.length) ? m.times.join(', ') : 'sem horário';
      var doseLabel = m.dose ? m.dose + ' ' + m.unit : 'dose não definida';
      li.innerHTML =
        '<div class="rec-main">' +
          '<div class="rec-title">' + escapeHtml(m.name) +
            ' <span class="tag-pill">' + MED_TYPE_LABELS[m.type] + '</span>' +
            (m.active ? '' : ' <span class="tag-pill" style="opacity:0.6">Inativa</span>') +
          '</div>' +
          '<div class="rec-sub">' + doseLabel + ' · ' + times + '</div>' +
        '</div>' +
        '<button class="btn btn-small btn-secondary" data-toggle-med="' + m.id + '">' + (m.active ? 'Desativar' : 'Ativar') + '</button>' +
        '<button class="del-btn" data-del-med="' + m.id + '" aria-label="Excluir medicação" title="Excluir">' + trashIcon() + '</button>';
      ul.appendChild(li);
    });
    $all('[data-toggle-med]', ul).forEach(function (b) {
      b.addEventListener('click', function () { toggleMedActive(b.dataset.toggleMed); });
    });
    $all('[data-del-med]', ul).forEach(function (b) {
      b.addEventListener('click', function () { deleteMed(b.dataset.delMed); });
    });
  }

  function renderDoseHistory() {
    var ul = $('#dose-history');
    var sorted = state.doses.slice().sort(function (a, b) { return new Date(b.ts) - new Date(a.ts); });
    $('#dose-empty').classList.toggle('hidden', sorted.length > 0);
    ul.innerHTML = '';
    sorted.slice(0, 50).forEach(function (d) {
      var med = state.meds.find(function (m) { return m.id === d.medId; });
      var name = med ? med.name : '(medicação excluída)';
      var li = document.createElement('li');
      li.className = 'record-item';
      li.innerHTML =
        '<div class="rec-main">' +
          '<div class="rec-title">' + escapeHtml(name) + '</div>' +
          '<div class="rec-sub">Agendada: ' + d.scheduledTime + ' · registrada: ' + fmtDateTime(d.ts) +
          (d.dose ? ' · ' + d.dose + ' ' + (d.unit || '') : '') + '</div>' +
        '</div>' +
        '<span class="status-badge ' + d.status + '">' + DOSE_STATUS_LABELS[d.status] + '</span>';
      ul.appendChild(li);
    });
  }

  // ---------- Lembretes ----------
  var audioCtx = null;
  function beep() {
    try {
      if (!audioCtx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audioCtx = new AC();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var now = audioCtx.currentTime;
      [0, 0.25, 0.5].forEach(function (offset) {
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.25, now + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.18);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now + offset); osc.stop(now + offset + 0.2);
      });
    } catch (e) {}
  }

  function checkReminders() {
    if (state.activeReminder) return;
    var now = new Date();
    var hhmm = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
    var activeMeds = state.meds.filter(function (m) { return m.active && m.times && m.times.length; });
    var match = null;
    var candidates = [hhmm];
    var dPrev = new Date(now.getTime() - 60000);
    var dNext = new Date(now.getTime() + 60000);
    candidates.push(pad2(dPrev.getHours()) + ':' + pad2(dPrev.getMinutes()));
    candidates.push(pad2(dNext.getHours()) + ':' + pad2(dNext.getMinutes()));

    for (var i = 0; i < activeMeds.length && !match; i++) {
      var m = activeMeds[i];
      for (var j = 0; j < m.times.length && !match; j++) {
        var t = m.times[j];
        if (candidates.indexOf(t) === -1) continue;
        var rec = findDoseRecord(m.id, now, t);
        if (rec) continue;
        var snoozeKey = m.id + '|' + fmtDate(now.toISOString()) + '|' + t;
        if (state.snoozedUntil[snoozeKey] && Date.now() < state.snoozedUntil[snoozeKey]) continue;
        match = { med: m, scheduledTime: t };
      }
    }
    if (match) showReminder(match);
  }

  function showReminder(match) {
    state.activeReminder = match;
    var med = match.med;
    $('#reminder-title').textContent = 'Hora da dose: ' + med.name;
    var doseLabel = med.dose ? med.dose + ' ' + med.unit : 'dose padrão';
    $('#reminder-text').textContent = 'Horário: ' + match.scheduledTime + ' · ' + MED_TYPE_LABELS[med.type] + ' · ' + doseLabel;
    $('#reminder-banner').classList.remove('hidden');
    beep();
    if (state.settings.notificationsEnabled && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification('GlicDiário - Hora da dose', {
          body: med.name + ' às ' + match.scheduledTime + ' (' + doseLabel + ')',
          tag: 'glicdiario-dose'
        });
      } catch (e) {}
    }
  }
  function hideReminder() {
    state.activeReminder = null;
    $('#reminder-banner').classList.add('hidden');
  }
  $('#reminder-close').addEventListener('click', hideReminder);
  $('#reminder-taken').addEventListener('click', function () {
    var r = state.activeReminder;
    if (r) markDose(r.med.id, r.scheduledTime, new Date(), 'taken');
    hideReminder();
  });
  $('#reminder-skip').addEventListener('click', function () {
    var r = state.activeReminder;
    if (r) markDose(r.med.id, r.scheduledTime, new Date(), 'skipped');
    hideReminder();
  });
  $('#reminder-later').addEventListener('click', function () {
    var r = state.activeReminder;
    if (r) {
      var key = r.med.id + '|' + fmtDate(new Date().toISOString()) + '|' + r.scheduledTime;
      state.snoozedUntil[key] = Date.now() + 10 * 60 * 1000;
      toast('Lembrete adiado por 10 minutos.');
    }
    hideReminder();
  });

  // ---------- Notificações ----------
  function updateNotifyBtn() {
    var btn = $('#btn-notify');
    var on = state.settings.notificationsEnabled && 'Notification' in window && Notification.permission === 'granted';
    btn.classList.toggle('notif-on', on);
    btn.title = on ? 'Notificações ativadas' : 'Permitir notificações';
  }
  $('#btn-notify').addEventListener('click', function () {
    if (!('Notification' in window)) {
      toast('Este dispositivo usa alertas visuais e sonoros no app.');
      return;
    }
    if (Notification.permission === 'granted') {
      state.settings.notificationsEnabled = !state.settings.notificationsEnabled;
      save(KEYS.settings, state.settings);
      toast(state.settings.notificationsEnabled ? 'Notificações ativadas.' : 'Notificações desativadas.');
      updateNotifyBtn();
      return;
    }
    if (Notification.permission === 'denied') {
      toast('Notificações bloqueadas nas permissões do Android.');
      return;
    }
    Notification.requestPermission().then(function (p) {
      state.settings.notificationsEnabled = (p === 'granted');
      save(KEYS.settings, state.settings);
      toast(p === 'granted' ? 'Notificações ativadas.' : 'Permissão negada.');
      updateNotifyBtn();
    });
  });

  // ============================================================
  //  ALIMENTAÇÃO
  // ============================================================
  function addMeal(e) {
    e.preventDefault();
    var form = e.target;
    clearErrors(form);
    var type = $('#meal-type').value;
    var carbs = parseFloat($('#meal-carbs').value);
    var desc = $('#meal-desc').value.trim();
    var dtStr = $('#meal-datetime').value;
    var ok = true;
    if (!type) { setError('meal-type', 'Selecione o tipo de refeição.'); ok = false; }
    if (isNaN(carbs) || carbs < 0 || carbs > 500) { setError('meal-carbs', 'Informe carboidratos entre 0 e 500 g.'); ok = false; }
    if (!dtStr) { setError('meal-datetime', 'Informe a data e hora.'); ok = false; }
    if (!ok) return;
    state.meals.push({ id: uid(), ts: new Date(dtStr).toISOString(), type: type, carbs: carbs, desc: desc });
    save(KEYS.meals, state.meals);
    form.reset();
    setDefaultDateTime();
    toast('Refeição salva.');
    renderAll();
  }
  function deleteMeal(id) {
    askConfirm('Excluir esta refeição?', function () {
      state.meals = state.meals.filter(function (m) { return m.id !== id; });
      save(KEYS.meals, state.meals);
      toast('Refeição excluída.');
      renderAll();
    });
  }
  function carbsToday() {
    var today = new Date();
    return state.meals.filter(function (m) { return isSameDay(new Date(m.ts), today); })
      .reduce(function (acc, m) { return acc + (m.carbs || 0); }, 0);
  }
  function renderMeals() {
    var ul = $('#meal-list');
    var sorted = state.meals.slice().sort(function (a, b) { return new Date(b.ts) - new Date(a.ts); });
    $('#meal-count').textContent = sorted.length + ' refeição(ões)';
    $('#meal-empty').classList.toggle('hidden', sorted.length > 0);
    ul.innerHTML = '';
    sorted.slice(0, 100).forEach(function (m) {
      var li = document.createElement('li');
      li.className = 'record-item';
      var descHtml = m.desc ? '<div class="rec-sub">' + escapeHtml(m.desc) + '</div>' : '';
      li.innerHTML =
        '<div class="rec-main">' +
          '<div class="rec-title">' + MEAL_LABELS[m.type] + ' · ' + fmtDateTime(m.ts) + '</div>' +
          descHtml +
        '</div>' +
        '<div class="rec-value">' + m.carbs + ' <span style="font-size:0.75rem;font-weight:400">g</span></div>' +
        '<button class="del-btn" data-del-meal="' + m.id + '" aria-label="Excluir refeição" title="Excluir">' + trashIcon() + '</button>';
      ul.appendChild(li);
    });
    $all('[data-del-meal]', ul).forEach(function (b) {
      b.addEventListener('click', function () { deleteMeal(b.dataset.delMeal); });
    });
    var total = carbsToday();
    $('#meal-carbs-total').textContent = total.toFixed(total % 1 ? 1 : 0);
    $('#dash-carbs-total').textContent = total.toFixed(total % 1 ? 1 : 0);

    var mini = $('#dash-meals-today');
    var todayMeals = state.meals.filter(function (m) { return isSameDay(new Date(m.ts), new Date()); })
      .sort(function (a, b) { return new Date(a.ts) - new Date(b.ts); });
    mini.innerHTML = '';
    todayMeals.forEach(function (m) {
      var div = document.createElement('div');
      div.className = 'meal-mini-item';
      div.innerHTML = '<span>' + fmtTime(m.ts) + ' ' + MEAL_LABELS[m.type] + '</span><strong>' + m.carbs + ' g</strong>';
      mini.appendChild(div);
    });
    if (!todayMeals.length) mini.innerHTML = '<p class="empty-msg" style="padding:4px 0">Nenhuma refeição hoje.</p>';
  }

  // ============================================================
  //  DASHBOARD (Início)
  // ============================================================
  function renderDashboard() {
    var from = daysAgo(7).getTime();
    var recs = state.glucose.filter(function (g) { return new Date(g.ts).getTime() >= from; });
    var st = glucoseStats(recs);
    var box = $('#dash-stats');
    if (!st) {
      box.innerHTML = '<p class="empty-msg">Registre sua primeira glicose para ver estatísticas.</p>';
    } else {
      box.innerHTML =
        statBox('Média 7d', st.avg, 'mg/dL') +
        statBox('No alvo', st.inTargetPct + '%', st.count + ' medições', 'in-target') +
        statBox('Hipo 7d', st.hypo, 'vezes', 'hypo') +
        statBox('Hiper 7d', st.hyper, 'vezes', 'hyper');
    }
    drawChart('dash-chart', 7);
    renderUpcoming('dash-upcoming', 4);
  }

  // ============================================================
  //  RELATÓRIO & BOTÕES DE PERÍODO
  // ============================================================
  function updatePeriodButtons(activeId) {
    ['btn7d', 'btn15d', 'btn30d', 'btn90d', 'btnCustom'].forEach(function (id) {
      var btn = document.getElementById(id);
      if (!btn) return;
      var isActive = (id === activeId);
      btn.classList.toggle('btn-primary', isActive);
      btn.classList.toggle('btn-secondary', !isActive);
    });
  }

  function definirPeriodo(dias) {
    reportState.mode = 'days';
    reportState.days = dias;
    var customBox = $('#datasCustom');
    if (customBox) customBox.classList.add('hidden');
    var label = $('#periodoAtual');
    if (label) label.textContent = 'Período: últimos ' + dias + ' dias';
    updatePeriodButtons('btn' + dias + 'd');
    renderReport();
  }

  function mostrarDatasCustom() {
    var customBox = $('#datasCustom');
    if (customBox) customBox.classList.remove('hidden');
    updatePeriodButtons('btnCustom');
    var inpStart = $('#dataInicio');
    var inpEnd = $('#dataFim');
    if (inpStart && !inpStart.value) {
      var dFrom = daysAgo(reportState.days || 30);
      inpStart.value = dFrom.getFullYear() + '-' + pad2(dFrom.getMonth() + 1) + '-' + pad2(dFrom.getDate());
    }
    if (inpEnd && !inpEnd.value) {
      var dTo = new Date();
      inpEnd.value = dTo.getFullYear() + '-' + pad2(dTo.getMonth() + 1) + '-' + pad2(dTo.getDate());
    }
  }

  function aplicarPeriodo() {
    var inicio = $('#dataInicio') ? $('#dataInicio').value : '';
    var fim = $('#dataFim') ? $('#dataFim').value : '';
    if (!inicio || !fim) {
      toast('Selecione as datas inicial e final.');
      return;
    }
    if (inicio > fim) {
      toast('A data inicial deve ser anterior ou igual à final.');
      return;
    }
    reportState.mode = 'custom';
    reportState.from = inicio;
    reportState.to = fim;
    var pIni = inicio.split('-');
    var pFim = fim.split('-');
    var label = $('#periodoAtual');
    if (label) {
      label.textContent = 'Período: ' + pIni[2] + '/' + pIni[1] + '/' + pIni[0] +
        ' até ' + pFim[2] + '/' + pFim[1] + '/' + pFim[0];
    }
    updatePeriodButtons('btnCustom');
    renderReport();
  }

  window.definirPeriodo = definirPeriodo;
  window.mostrarDatasCustom = mostrarDatasCustom;
  window.aplicarPeriodo = aplicarPeriodo;

  $('#btn7d').addEventListener('click', function () { definirPeriodo(7); });
  $('#btn15d').addEventListener('click', function () { definirPeriodo(15); });
  $('#btn30d').addEventListener('click', function () { definirPeriodo(30); });
  $('#btn90d').addEventListener('click', function () { definirPeriodo(90); });
  $('#btnCustom').addEventListener('click', mostrarDatasCustom);
  $('#btnAplicarPeriodo').addEventListener('click', aplicarPeriodo);

  function parseLocalDateBound(ymd, endOfDay) {
    var p = String(ymd).split('-');
    var y = parseInt(p[0], 10), m = parseInt(p[1], 10) - 1, d = parseInt(p[2], 10);
    return endOfDay ? new Date(y, m, d, 23, 59, 59, 999) : new Date(y, m, d, 0, 0, 0, 0);
  }

  function reportRange() {
    var from, to = new Date();
    if (reportState.mode === 'custom' && reportState.from && reportState.to) {
      from = parseLocalDateBound(reportState.from, false);
      to = parseLocalDateBound(reportState.to, true);
    } else {
      from = daysAgo(reportState.days || 30);
    }
    return { from: from, to: to };
  }

  function getReportData() {
    var range = reportRange();
    var f = range.from.getTime(), t = range.to.getTime();
    var glucoses = state.glucose.filter(function (g) { var x = new Date(g.ts).getTime(); return x >= f && x <= t; })
      .sort(function (a, b) { return new Date(a.ts) - new Date(b.ts); });
    var meals = state.meals.filter(function (m) { var x = new Date(m.ts).getTime(); return x >= f && x <= t; });
    var st = glucoseStats(glucoses);

    var daysCount = Math.max(1, Math.round((t - f) / (24 * 3600 * 1000)));
    var activeMeds = state.meds.filter(function (m) { return m.times && m.times.length; });
    var planned = 0;
    activeMeds.forEach(function (m) { planned += m.times.length * daysCount; });
    var taken = state.doses.filter(function (d) {
      var x = new Date(d.ts).getTime(); return x >= f && x <= t && d.status === 'taken';
    }).length;
    var skipped = state.doses.filter(function (d) {
      var x = new Date(d.ts).getTime(); return x >= f && x <= t && d.status === 'skipped';
    }).length;
    var adherencePct = planned ? Math.round((taken / planned) * 100) : 0;

    var carbsByDay = {};
    meals.forEach(function (m) {
      var k = fmtDate(m.ts);
      carbsByDay[k] = (carbsByDay[k] || 0) + m.carbs;
    });
    var dayKeys = Object.keys(carbsByDay);
    var avgCarbs = dayKeys.length ? (dayKeys.reduce(function (a, k) { return a + carbsByDay[k]; }, 0) / daysCount) : 0;
    var totalCarbs = meals.reduce(function (a, m) { return a + m.carbs; }, 0);

    return {
      range: range,
      daysCount: daysCount,
      glucoses: glucoses,
      meals: meals,
      st: st,
      activeMeds: activeMeds,
      planned: planned,
      taken: taken,
      skipped: skipped,
      adherencePct: adherencePct,
      avgCarbs: avgCarbs,
      totalCarbs: totalCarbs
    };
  }

  function renderReport() {
    var r = getReportData();
    var st = r.st;
    var html = '';
    html += '<div class="report-section"><h3>Período</h3>';
    html += '<p>De ' + fmtDate(r.range.from.toISOString()) + ' até ' + fmtDate(r.range.to.toISOString()) +
      ' (' + r.daysCount + ' dia(s)). Gerado em ' + fmtDateTime(new Date().toISOString()) + '.</p></div>';

    html += '<div class="report-section"><h3>Resumo de glicose</h3>';
    if (!st) {
      html += '<p>Sem registros de glicose no período.</p>';
    } else {
      html += '<div class="report-summary-grid">' +
        rsItem('Média', st.avg + ' mg/dL') +
        rsItem('No alvo', st.inTargetPct + '% (' + st.count + ' medições)', st.inTargetPct) +
        rsItem('Mínimo', st.min + ' mg/dL') +
        rsItem('Máximo', st.max + ' mg/dL') +
        rsItem('Hipoglicemias', st.hypo + ' (<' + state.settings.hypo + ')') +
        rsItem('Hiperglicemias', st.hyper + ' (>' + state.settings.hyper + ')') +
        '</div>';
      html += '<p>Faixa-alvo considerada: ' + state.settings.targetLow + '–' + state.settings.targetHigh + ' mg/dL.</p>';
    }
    html += '</div>';

    html += '<div class="report-section"><h3>Aderência à medicação</h3>';
    html += '<div class="report-summary-grid">' +
      rsItem('Doses previstas', r.planned) +
      rsItem('Doses tomadas', r.taken) +
      rsItem('Doses ignoradas', r.skipped) +
      rsItem('Aderência', r.planned ? r.adherencePct + '%' : '—') +
      '</div>';
    if (!r.activeMeds.length) html += '<p>Nenhuma medicação com horário cadastrado.</p>';
    html += '</div>';

    html += '<div class="report-section"><h3>Carboidratos</h3>';
    html += '<div class="report-summary-grid">' +
      rsItem('Média diária', r.avgCarbs.toFixed(1) + ' g') +
      rsItem('Refeições registradas', r.meals.length) +
      rsItem('Total no período', r.totalCarbs.toFixed(1) + ' g') +
      '</div></div>';

    html += '<div class="report-section"><h3>Tabela de registros de glicose (' + r.glucoses.length + ')</h3>';
    if (!r.glucoses.length) {
      html += '<p>Sem registros.</p>';
    } else {
      html += '<table class="report-table"><thead><tr><th>Data/hora</th><th>Valor (mg/dL)</th><th>Momento</th><th>Nota</th><th>Classificação</th></tr></thead><tbody>';
      r.glucoses.forEach(function (g) {
        var cls = g.value < state.settings.hypo ? 'Hipo' : (g.value > state.settings.hyper ? 'Hiper' : 'No alvo');
        html += '<tr><td>' + fmtDateTime(g.ts) + '</td><td>' + g.value + '</td><td>' + (TAG_LABELS[g.tag] || '—') +
          '</td><td>' + escapeHtml(g.note || '') + '</td><td>' + cls + '</td></tr>';
      });
      html += '</tbody></table>';
    }
    html += '</div>';

    $('#report-content').innerHTML = html;
  }
  function rsItem(label, value, barPct) {
    var barHtml = (typeof barPct === 'number')
      ? '<div class="target-bar-3d"><div class="target-bar-3d-fill" style="width:' + Math.max(0, Math.min(100, barPct)) + '%"></div></div>'
      : '';
    return '<div class="report-summary-item"><div class="rs-label">' + label + '</div><div class="rs-value">' + value + '</div>' + barHtml + '</div>';
  }

  // ============================================================
  //  GERADOR DE PDF VISUAL (COM CARDS E GRÁFICO EMBUTIDO)
  // ============================================================
  function toWinAnsiByteStr(str) {
    var s = String(str || '').replace(/[–—]/g, '-').replace(/[•·]/g, '-');
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      if (code === 0x20AC) code = 0x80;
      else if (code > 255) code = 63;
      var ch = String.fromCharCode(code);
      if (ch === '\\' || ch === '(' || ch === ')') out += '\\' + ch;
      else if (code >= 32) out += ch;
    }
    return out;
  }

  function renderPdfChartDataUrl(glucoses, daysCount) {
    try {
      var off = document.createElement('canvas');
      off.width = 820;
      off.height = 240;
      renderChartOnCanvas(off, glucoses, daysCount, false, true);
      return off.toDataURL('image/jpeg', 0.88);
    } catch (e) {
      return '';
    }
  }

  function buildReportPdfBlob() {
    var r = getReportData();
    var st = r.st;
    var pages = [];
    var cur = [];
    var y = 795;

    function newPage() {
      if (cur.length) pages.push(cur);
      cur = [];
      y = 795;
    }
    function ensureSpace(need) {
      if (y - need < 50) newPage();
    }
    function addText(txt, x, size, bold, colorRgb) {
      var font = bold ? '/F2' : '/F1';
      var rgb = colorRgb || '0.06 0.09 0.16';
      cur.push('BT\n' + rgb + ' rg\n' + font + ' ' + size + ' Tf\n1 0 0 1 ' + x + ' ' + y + ' Tm\n(' + toWinAnsiByteStr(txt) + ') Tj\nET');
    }
    function addTextAt(txt, x, yPos, size, bold, colorRgb) {
      var font = bold ? '/F2' : '/F1';
      var rgb = colorRgb || '0.06 0.09 0.16';
      cur.push('BT\n' + rgb + ' rg\n' + font + ' ' + size + ' Tf\n1 0 0 1 ' + x + ' ' + yPos + ' Tm\n(' + toWinAnsiByteStr(txt) + ') Tj\nET');
    }
    function addBox(x, boxY, w, h, fillRgb, strokeRgb) {
      cur.push(fillRgb + ' rg\n' + strokeRgb + ' RG\n0.8 w\n' + x + ' ' + boxY + ' ' + w + ' ' + h + ' re\nB');
    }
    function addLine() {
      cur.push('0.80 0.85 0.88 RG\n0.6 w\n40 ' + y + ' m\n555 ' + y + ' l\nS');
    }

    addText('GlicDiário - Relatório de Acompanhamento', 40, 16, true, '0.05 0.58 0.53');
    y -= 17;
    addText('Período: ' + fmtDate(r.range.from.toISOString()) + ' até ' + fmtDate(r.range.to.toISOString()) +
      ' (' + r.daysCount + ' dias)  |  Gerado em: ' + fmtDateTime(new Date().toISOString()), 40, 9.5, false, '0.39 0.45 0.55');
    y -= 10;
    addLine();
    y -= 16;

    addText('1. Resumo de Glicose', 40, 12, true, '0.06 0.46 0.43');
    y -= 12;
    if (!st) {
      y -= 6;
      addText('Sem registros de glicose no período selecionado.', 40, 10, false);
      y -= 16;
    } else {
      var cardH = 48;
      var cardY = y - cardH;
      addBox(40, cardY, 122, cardH, '0.94 0.99 0.98', '0.80 0.92 0.90');
      addTextAt('MÉDIA', 50, cardY + 33, 8, true, '0.39 0.45 0.55');
      addTextAt(st.avg + ' mg/dL', 50, cardY + 13, 13, true, '0.05 0.58 0.53');

      addBox(171, cardY, 122, cardH, '0.94 0.99 0.96', '0.73 0.94 0.82');
      addTextAt('NO ALVO (' + st.count + ')', 181, cardY + 33, 8, true, '0.39 0.45 0.55');
      addTextAt(st.inTargetPct + '%', 181, cardY + 16, 13, true, '0.09 0.64 0.29');
      var fillW = Math.max(2, Math.round(102 * (st.inTargetPct / 100)));
      cur.push('0.85 0.92 0.88 rg\n181 ' + (cardY + 7) + ' 102 5 re\nf');
      cur.push('0.09 0.64 0.29 rg\n181 ' + (cardY + 7) + ' ' + fillW + ' 5 re\nf');

      addBox(302, cardY, 122, cardH, '0.97 0.98 0.99', '0.85 0.89 0.93');
      addTextAt('MÍN / MÁX', 312, cardY + 33, 8, true, '0.39 0.45 0.55');
      addTextAt(st.min + ' / ' + st.max, 312, cardY + 13, 13, true, '0.06 0.09 0.16');

      addBox(433, cardY, 122, cardH, '1.00 0.97 0.94', '0.98 0.85 0.75');
      addTextAt('HIPO / HIPER', 443, cardY + 33, 8, true, '0.39 0.45 0.55');
      addTextAt(st.hypo + '  /  ' + st.hyper, 443, cardY + 13, 13, true, '0.86 0.15 0.15');

      y = cardY - 12;
      addText('Faixa-alvo: ' + state.settings.targetLow + '-' + state.settings.targetHigh + ' mg/dL  |  Hipo: <' +
        state.settings.hypo + ' mg/dL  |  Hiper: >' + state.settings.hyper + ' mg/dL', 40, 8.5, false, '0.39 0.45 0.55');
      y -= 16;
    }

    var chartDataUrl = renderPdfChartDataUrl(r.glucoses, r.daysCount);
    var jpegBytes = '';
    if (chartDataUrl && chartDataUrl.indexOf('data:image/jpeg;base64,') === 0) {
      jpegBytes = atob(chartDataUrl.split(',')[1]);
    }
    if (jpegBytes.length > 0 && r.glucoses.length > 0) {
      addText('2. Gráfico de Tendência', 40, 12, true, '0.06 0.46 0.43');
      y -= 8;
      var imgH = 148;
      var imgY = y - imgH;
      addBox(40, imgY, 515, imgH, '1 1 1', '0.85 0.89 0.93');
      cur.push('q\n513 0 0 ' + (imgH - 2) + ' 41 ' + (imgY + 1) + ' cm\n/Im1 Do\nQ');
      y = imgY - 16;
    }

    addText('3. Medicação e Carboidratos', 40, 12, true, '0.06 0.46 0.43');
    y -= 15;
    addText('Doses previstas: ' + r.planned + '  |  Tomadas: ' + r.taken + '  |  Ignoradas: ' + r.skipped +
      '  |  Aderência: ' + (r.planned ? r.adherencePct + '%' : '-'), 40, 9.5, false);
    y -= 14;
    addText('Carboidratos - Média diária: ' + r.avgCarbs.toFixed(1) + ' g  |  Refeições: ' + r.meals.length +
      '  |  Total: ' + r.totalCarbs.toFixed(1) + ' g', 40, 9.5, false);
    y -= 18;

    addText('4. Tabela de Registros de Glicose (' + r.glucoses.length + ')', 40, 12, true, '0.06 0.46 0.43');
    y -= 15;
    if (!r.glucoses.length) {
      addText('Nenhum registro encontrado neste período.', 40, 10, false);
    } else {
      addText('Data / Hora', 40, 9.5, true);
      addText('Valor', 155, 9.5, true);
      addText('Momento', 235, 9.5, true);
      addText('Status', 340, 9.5, true);
      addText('Observação', 420, 9.5, true);
      y -= 6;
      addLine();
      y -= 13;

      r.glucoses.forEach(function (g) {
        ensureSpace(16);
        var cls = g.value < state.settings.hypo ? 'Hipo' : (g.value > state.settings.hyper ? 'Hiper' : 'No alvo');
        var valColor = g.value < state.settings.hypo ? '0.86 0.15 0.15' : (g.value > state.settings.hyper ? '0.92 0.35 0.05' : '0.09 0.64 0.29');
        var noteShort = (g.note || '-').slice(0, 26);

        addText(fmtDateTime(g.ts), 40, 9, false);
        addText(g.value + ' mg/dL', 155, 9, true, valColor);
        addText(TAG_LABELS[g.tag] || '-', 235, 9, false);
        addText(cls, 340, 9, true, valColor);
        addText(noteShort, 420, 9, false);
        y -= 14;
      });
    }

    if (cur.length) pages.push(cur);

    var objects = [];
    var pageCount = pages.length;
    var font1Id = 3 + pageCount * 2;
    var font2Id = font1Id + 1;
    var imgObjId = (jpegBytes.length > 0 && r.glucoses.length > 0) ? (font2Id + 1) : 0;

    objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    var kids = [];
    for (var p = 0; p < pageCount; p++) {
      var pageObjId = 3 + p * 2;
      var contentObjId = pageObjId + 1;
      kids.push(pageObjId + ' 0 R');
      var streamText = pages[p].join('\n');
      var xobjRes = (p === 0 && imgObjId) ? (' /XObject << /Im1 ' + imgObjId + ' 0 R >>') : '';
      objects[pageObjId] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ' +
        font1Id + ' 0 R /F2 ' + font2Id + ' 0 R >>' + xobjRes + ' >> /Contents ' + contentObjId + ' 0 R >>';
      objects[contentObjId] = '<< /Length ' + streamText.length + ' >>\nstream\n' + streamText + '\nendstream';
    }
    objects[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + pageCount + ' >>';
    objects[font1Id] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objects[font2Id] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    if (imgObjId) {
      objects[imgObjId] = '<< /Type /XObject /Subtype /Image /Width 820 /Height 240 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
        jpegBytes.length + ' >>\nstream\n' + jpegBytes + '\nendstream';
    }

    var pdfStr = '%PDF-1.4\n';
    var offsets = [0];
    for (var id = 1; id < objects.length; id++) {
      offsets[id] = pdfStr.length;
      pdfStr += id + ' 0 obj\n' + objects[id] + '\nendobj\n';
    }
    var xrefPos = pdfStr.length;
    pdfStr += 'xref\n0 ' + objects.length + '\n';
    pdfStr += '0000000000 65535 f \n';
    for (var j = 1; j < objects.length; j++) {
      var off = String(offsets[j]);
      while (off.length < 10) off = '0' + off;
      pdfStr += off + ' 00000 n \n';
    }
    pdfStr += 'trailer\n<< /Size ' + objects.length + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF';

    var bytes = new Uint8Array(pdfStr.length);
    for (var b = 0; b < pdfStr.length; b++) {
      bytes[b] = pdfStr.charCodeAt(b) & 0xff;
    }
    return new Blob([bytes], { type: 'application/pdf' });
  }

  function buildWhatsappSummaryText() {
    var r = getReportData();
    var st = r.st;
    var lines = [];
    lines.push('*Relatório GlicDiário*');
    lines.push('Período: ' + fmtDate(r.range.from.toISOString()) + ' a ' + fmtDate(r.range.to.toISOString()) + ' (' + r.daysCount + ' dias)');
    lines.push('');
    if (st) {
      lines.push('*Resumo de Glicose:*');
      lines.push('• Média: ' + st.avg + ' mg/dL');
      lines.push('• Mín / Máx: ' + st.min + ' / ' + st.max + ' mg/dL');
      lines.push('• No alvo: ' + st.inTargetPct + '% (' + st.count + ' medições)');
      lines.push('• Hipo: ' + st.hypo + ' | Hiper: ' + st.hyper);
    } else {
      lines.push('Sem registros de glicose no período.');
    }
    lines.push('');
    lines.push('*Medicação:* ' + r.taken + '/' + r.planned + ' doses (' + (r.planned ? r.adherencePct + '%' : '—') + ')');
    lines.push('*Carboidratos:* média ' + r.avgCarbs.toFixed(1) + ' g/dia');
    if (r.glucoses.length) {
      lines.push('');
      lines.push('*Registros (' + r.glucoses.length + '):*');
      r.glucoses.forEach(function (g) {
        var tagTxt = g.tag ? ' (' + TAG_LABELS[g.tag] + ')' : '';
        lines.push('- ' + fmtDateTime(g.ts) + ': *' + g.value + ' mg/dL*' + tagTxt);
      });
    }
    return lines.join('\n');
  }

  function openExternalUrlSafe(url) {
    try {
      var a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (e) {}
  }

  function triggerBlobDownload(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  $('#btn-export-pdf').addEventListener('click', function () {
    renderReport();
    $('#pdf-modal').classList.remove('hidden');
  });
  $('#pdf-modal-close').addEventListener('click', function () {
    $('#pdf-modal').classList.add('hidden');
  });
  $('#pdf-modal').addEventListener('click', function (e) {
    if (e.target === $('#pdf-modal')) $('#pdf-modal').classList.add('hidden');
  });

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onloadend = function () {
        var dataUrl = String(reader.result || '');
        resolve(dataUrl.split(',')[1]);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  $('#btn-pdf-share').addEventListener('click', function () {
    var blob = buildReportPdfBlob();
    var filename = 'relatorio-glicdiario-' + new Date().toISOString().slice(0, 10) + '.pdf';
    var txt = buildWhatsappSummaryText();
    var cap = window.Capacitor;

    if (cap && cap.Plugins && cap.Plugins.Filesystem && cap.Plugins.Share) {
      toast('Gerando arquivo PDF...');
      blobToBase64(blob).then(function (base64Data) {
        return cap.Plugins.Filesystem.writeFile({
          path: filename,
          data: base64Data,
          directory: 'CACHE'
        });
      }).then(function () {
        return cap.Plugins.Filesystem.getUri({
          path: filename,
          directory: 'CACHE'
        });
      }).then(function (uriResult) {
        $('#pdf-modal').classList.add('hidden');
        return cap.Plugins.Share.share({
          title: 'Relatório GlicDiário',
          text: 'Relatório de glicemia - GlicDiário',
          url: uriResult.uri,
          dialogTitle: 'Enviar relatório PDF'
        });
      }).catch(function (err) {
        toast('Erro ao compartilhar PDF: ' + (err && err.message ? err.message : 'tente novamente'));
      });
      return;
    }

    try {
      var file = new File([blob], filename, { type: 'application/pdf' });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({
          title: 'Relatório GlicDiário',
          text: 'Relatório de glicemia - GlicDiário',
          files: [file]
        }).catch(function () {});
        return;
      }
    } catch (e) {}

    copyTextFallback(txt);
    $('#pdf-modal').classList.add('hidden');
    toast('Resumo copiado! Abra o WhatsApp e toque em Colar.');
  });

  $('#btn-pdf-download').addEventListener('click', function () {
    var blob = buildReportPdfBlob();
    var filename = 'relatorio-glicdiario-' + new Date().toISOString().slice(0, 10) + '.pdf';
    triggerBlobDownload(blob, filename);
    toast('Arquivo PDF gerado.');
  });

  $('#btn-pdf-whatsapp-text').addEventListener('click', function () {
    var txt = buildWhatsappSummaryText();
    copyTextFallback(txt);
    $('#pdf-modal').classList.add('hidden');
    toast('Relatório copiado! Abra o WhatsApp da médica e toque em Colar.');
    openExternalUrlSafe('whatsapp://send?text=' + encodeURIComponent(txt));
  });

  $('#btn-pdf-print').addEventListener('click', function () {
    $('#pdf-modal').classList.add('hidden');
    renderReport();
    setTimeout(function () { window.print(); }, 150);
  });

  // ============================================================
  //  BACKUP EXPORTAR / IMPORTAR (MODAL COM COPIAR, COLAR E ARQUIVO)
  // ============================================================
  function buildBackupJsonString() {
    var data = {
      app: 'GlicDiário', version: 1, exportedAt: new Date().toISOString(),
      glucose: state.glucose, meds: state.meds, doses: state.doses, meals: state.meals, settings: state.settings
    };
    return JSON.stringify(data, null, 2);
  }

  $('#btn-export').addEventListener('click', function () {
    var jsonStr = buildBackupJsonString();
    $('#backup-export-text').value = jsonStr;
    $('#backup-export-modal').classList.remove('hidden');
  });
  $('#backup-export-close').addEventListener('click', function () {
    $('#backup-export-modal').classList.add('hidden');
  });
  $('#backup-export-modal').addEventListener('click', function (e) {
    if (e.target === $('#backup-export-modal')) $('#backup-export-modal').classList.add('hidden');
  });

  $('#btn-copy-backup').addEventListener('click', function () {
    var txt = $('#backup-export-text').value;
    copyTextFallback(txt);
  });

  $('#btn-share-backup').addEventListener('click', function () {
    var txt = $('#backup-export-text').value;
    if (navigator.share) {
      navigator.share({ title: 'Backup GlicDiário', text: txt }).catch(function () {});
    } else {
      copyTextFallback(txt);
      openExternalUrlSafe('whatsapp://send?text=' + encodeURIComponent(txt));
    }
  });

  $('#btn-download-backup').addEventListener('click', function () {
    var txt = $('#backup-export-text').value;
    var blob = new Blob([txt], { type: 'application/json' });
    triggerBlobDownload(blob, 'glicdiario-backup-' + new Date().toISOString().slice(0, 10) + '.json');
    toast('Tentando baixar backup .JSON...');
  });

  function processBackupJson(rawText) {
    var data;
    try { data = JSON.parse(rawText); } catch (err) {
      toast('Texto inválido: não é um backup JSON válido.');
      return;
    }
    if (!data || !Array.isArray(data.glucose) || !Array.isArray(data.meds)) {
      toast('Este texto não parece ser um backup do GlicDiário.');
      return;
    }
    askConfirm('Restaurar este backup substituirá TODOS os dados atuais (' + data.glucose.length + ' registros de glicose). Continuar?', function () {
      state.glucose = data.glucose;
      state.meds = data.meds;
      state.doses = Array.isArray(data.doses) ? data.doses : [];
      state.meals = Array.isArray(data.meals) ? data.meals : [];
      state.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
      saveAll();
      applySettingsToForm();
      $('#backup-import-modal').classList.add('hidden');
      toast('Backup restaurado com sucesso!');
      renderAll();
    });
  }

  $('#btn-open-import-json').addEventListener('click', function () {
    $('#backup-import-text').value = '';
    $('#backup-import-modal').classList.remove('hidden');
  });
  $('#backup-import-close').addEventListener('click', function () {
    $('#backup-import-modal').classList.add('hidden');
  });
  $('#backup-import-cancel').addEventListener('click', function () {
    $('#backup-import-modal').classList.add('hidden');
  });
  $('#backup-import-modal').addEventListener('click', function (e) {
    if (e.target === $('#backup-import-modal')) $('#backup-import-modal').classList.add('hidden');
  });

  $('#btn-confirm-import-json').addEventListener('click', function () {
    var txt = $('#backup-import-text').value.trim();
    if (!txt) { toast('Cole o texto do backup antes de restaurar.'); return; }
    processBackupJson(txt);
  });

  $('#file-import').addEventListener('change', function (e) {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (ev) {
      var content = String(ev.target.result || '');
      $('#backup-import-text').value = content;
      processBackupJson(content);
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  // ============================================================
  //  AJUSTES
  // ============================================================
  function applySettingsToForm() {
    $('#set-target-low').value = state.settings.targetLow;
    $('#set-target-high').value = state.settings.targetHigh;
    $('#set-hypo').value = state.settings.hypo;
    $('#set-hyper').value = state.settings.hyper;
  }
  $('#btn-save-settings').addEventListener('click', function () {
    var tl = parseInt($('#set-target-low').value, 10);
    var th = parseInt($('#set-target-high').value, 10);
    var hy = parseInt($('#set-hypo').value, 10);
    var he = parseInt($('#set-hyper').value, 10);
    if (isNaN(tl) || isNaN(th) || isNaN(hy) || isNaN(he) || tl >= th || hy >= he) {
      toast('Valores inválidos: o limite inferior deve ser menor que o superior.');
      return;
    }
    state.settings.targetLow = tl;
    state.settings.targetHigh = th;
    state.settings.hypo = hy;
    state.settings.hyper = he;
    save(KEYS.settings, state.settings);
    toast('Ajustes salvos.');
    renderAll();
  });

  // ============================================================
  //  RENDER GERAL
  // ============================================================
  function renderAll() {
    renderDashboard();
    renderGlucoseStats();
    renderGlucoseList();
    drawChart('glu-chart', parseInt($('#glu-chart-period').value, 10));
    renderUpcoming('upcoming-doses');
    renderMedList();
    renderDoseHistory();
    renderMeals();
    renderMenu();
    renderReport();
    updateNotifyBtn();
  }

  $('#glu-period').addEventListener('change', renderGlucoseStats);
  $('#glu-chart-period').addEventListener('change', function () {
    drawChart('glu-chart', parseInt($('#glu-chart-period').value, 10));
  });

  function setDefaultDateTime() {
    var now = toLocalInputValue(new Date());
    var glu = $('#glu-datetime'); if (glu && !glu.value) glu.value = now;
    var meal = $('#meal-datetime'); if (meal && !meal.value) meal.value = now;
  }

  $('#form-glucose').addEventListener('submit', addGlucose);
  $('#form-med').addEventListener('submit', addMed);
  $('#form-meal').addEventListener('submit', addMeal);

  var resizeTimer;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      drawChart('dash-chart', 7);
      drawChart('glu-chart', parseInt($('#glu-chart-period').value, 10));
    }, 150);
  });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }

  // ============================================================
  //  IMPORTAÇÃO EM MASSA DE GLICOSE
  // ============================================================
  var importer = { valid: [], errors: [], delimiter: '', headerSkipped: false, skippedDup: 0 };

  function normalizeStr(s) {
    return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function parseDelimited(text, config) {
    var clean = String(text).replace(/^\uFEFF/, '');
    var rawLines = clean.split(/\r?\n/);
    var lines = [];
    rawLines.forEach(function (ln, i) {
      if (ln.trim() !== '') lines.push({ n: i + 1, text: ln });
    });
    if (!lines.length) return { valid: [], errors: [], delimiter: '', headerSkipped: false };

    var first = lines[0].text;
    var counts = { '\t': (first.match(/\t/g) || []).length, ';': (first.match(/;/g) || []).length, ',': (first.match(/,/g) || []).length };
    var delimiter = '';
    var max = 0;
    Object.keys(counts).forEach(function (d) { if (counts[d] > max) { max = counts[d]; delimiter = d; } });
    function splitLine(ln) {
      if (!delimiter) return [ln];
      return ln.split(delimiter).map(function (c) { return c.trim(); });
    }

    var valid = [], errors = [], headerSkipped = false;
    var start = 0;
    var firstCells = splitLine(lines[0].text);
    var firstTry = config.extract(firstCells);
    if (!firstTry || !firstTry.ok) {
      headerSkipped = true;
      start = 1;
    }
    for (var i = start; i < lines.length; i++) {
      var ln = lines[i];
      var cells = splitLine(ln.text);
      var res = config.extract(cells);
      if (!res || !res.ok) {
        errors.push({ line: ln.n, snippet: ln.text.slice(0, 80), reason: (res && res.reason) || 'linha inválida' });
      } else {
        valid.push({ line: ln.n, data: res.data, value: res.value, tag: res.tag || '' });
      }
    }
    return { valid: valid, errors: errors, delimiter: delimiter, headerSkipped: headerSkipped };
  }

  var GLUCOSE_CONFIG = {
    extract: function (cells) {
      var data = null, horaCellIdx = -1;
      var reBR = /(\d{2})\/(\d{2})\/(\d{4})/;
      var reISO = /(\d{4})-(\d{2})-(\d{2})/;
      var reTime = /(\d{1,2}):(\d{2})/;
      var dataCellIdx = -1;
      for (var i = 0; i < cells.length; i++) {
        var c = cells[i];
        var m = c.match(reBR) || c.match(reISO);
        if (m) {
          var isBR = /\//.test(m[0]);
          var day = isBR ? parseInt(m[1], 10) : parseInt(m[3], 10);
          var month = isBR ? parseInt(m[2], 10) : parseInt(m[2], 10);
          var year = isBR ? parseInt(m[3], 10) : parseInt(m[1], 10);
          var hh = 0, mm = 0;
          var mt = c.match(reTime);
          if (mt) { hh = parseInt(mt[1], 10); mm = parseInt(mt[2], 10); horaCellIdx = i; }
          if (year >= 1900 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31 &&
              hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
            data = new Date(year, month - 1, day, hh, mm, 0, 0);
            dataCellIdx = i;
            break;
          }
        }
      }
      if (data && horaCellIdx === -1) {
        for (var j = 0; j < cells.length; j++) {
          if (j === dataCellIdx) continue;
          var mt2 = cells[j].match(/^\s*(\d{1,2}):(\d{2})\s*$/);
          if (mt2) {
            var h2 = parseInt(mt2[1], 10), m2 = parseInt(mt2[2], 10);
            if (h2 >= 0 && h2 <= 23 && m2 >= 0 && m2 <= 59) {
              data.setHours(h2, m2, 0, 0);
              horaCellIdx = j;
              break;
            }
          }
        }
      }
      if (!data) return { ok: false, reason: 'data inválida ou não encontrada' };

      var value = null;
      for (var k = 0; k < cells.length; k++) {
        if (k === dataCellIdx || k === horaCellIdx) continue;
        var raw = cells[k];
        var cleaned = normalizeStr(raw)
          .replace(/mg\/?dl?/g, '')
          .replace(/g\/l/g, '')
          .replace(/,/g, '.')
          .replace(/[^\d.]/g, '')
          .trim();
        if (cleaned === '' || (cleaned.match(/\./g) || []).length > 1) continue;
        var num = parseFloat(cleaned);
        if (!isNaN(num) && num >= 20 && num <= 600) { value = num; break; }
      }
      if (value === null) return { ok: false, reason: 'valor de glicose não encontrado' };

      var tag = '';
      var keywordMap = [
        { keys: ['jejum'], tag: 'jejum' },
        { keys: ['pre-refeicao', 'pre refeicao', 'pre', 'antes de comer', 'antes da refeicao', 'antes refeicao'], tag: 'pre' },
        { keys: ['pos-refeicao', 'pos refeicao', 'pos', 'depois de comer', 'apos refeicao', 'apos comer', 'apos a refeicao'], tag: 'pos' },
        { keys: ['antes de dormir', 'dormir', 'deitar', 'sono', 'antes deitar'], tag: 'dormir' },
        { keys: ['noturno', 'noturna', 'madrugada'], tag: 'noturna' },
        { keys: ['atividade', 'exercicio', 'caminhada', 'academia', 'esporte'], tag: 'atividade' }
      ];
      outer: for (var t = 0; t < cells.length; t++) {
        if (t === dataCellIdx || t === horaCellIdx) continue;
        var norm = normalizeStr(cells[t]);
        for (var km = 0; km < keywordMap.length; km++) {
          for (var kw = 0; kw < keywordMap[km].keys.length; kw++) {
            if (norm.indexOf(keywordMap[km].keys[kw]) !== -1) { tag = keywordMap[km].tag; break outer; }
          }
        }
      }

      return { ok: true, data: data, value: Math.round(value), tag: tag };
    }
  };

  function openImportModal() {
    importer = { valid: [], errors: [], delimiter: '', headerSkipped: false, skippedDup: 0 };
    $('#import-paste').value = '';
    $('#import-file-input').value = '';
    $('#import-file-label').textContent = 'Toque para escolher um arquivo .csv ou .txt';
    $('#import-skip-dup').checked = true;
    showImportStep('source');
    $('#import-modal').classList.remove('hidden');
  }
  function closeImportModal() { $('#import-modal').classList.add('hidden'); }
  function showImportStep(step) {
    $('#import-step-source').classList.toggle('hidden', step !== 'source');
    $('#import-step-preview').classList.toggle('hidden', step !== 'preview');
  }

  $all('.import-tab').forEach(function (b) {
    b.addEventListener('click', function () {
      $all('.import-tab').forEach(function (x) { x.classList.toggle('active', x === b); });
      var which = b.dataset.importTab;
      $('#import-pane-file').classList.toggle('active', which === 'file');
      $('#import-pane-paste').classList.toggle('active', which === 'paste');
    });
  });

  function analyzeImportText(text) {
    var res = parseDelimited(text, GLUCOSE_CONFIG);
    importer.valid = res.valid;
    importer.errors = res.errors;
    importer.delimiter = res.delimiter;
    importer.headerSkipped = res.headerSkipped;
    renderImportPreview();
    showImportStep('preview');
  }

  function dupKeyOf(data, value) {
    var d = new Date(data);
    d.setSeconds(0, 0);
    return d.toISOString() + '|' + value;
  }

  function countImportable() {
    if (!$('#import-skip-dup').checked) return { n: importer.valid.length, skipped: 0 };
    var existing = {};
    state.glucose.forEach(function (g) { existing[dupKeyOf(g.ts, g.value)] = true; });
    var seen = {}, n = 0, skipped = 0;
    importer.valid.forEach(function (v) {
      var key = dupKeyOf(v.data, v.value);
      if (existing[key] || seen[key]) { skipped++; return; }
      seen[key] = true; n++;
    });
    return { n: n, skipped: skipped };
  }

  function renderImportPreview() {
    var delimiterName = { '\t': 'Tab', ';': 'ponto-e-vírgula', ',': 'vírgula', '': 'coluna única' }[importer.delimiter] || importer.delimiter;
    var cnt = countImportable();
    var sum = '<span class="ok">' + importer.valid.length + ' linhas válidas</span> · ' +
      '<span class="err">' + importer.errors.length + ' linhas com erro</span>' +
      ' · delimitador: ' + delimiterName +
      (importer.headerSkipped ? ' · cabeçalho ignorado' : '');
    if ($('#import-skip-dup').checked && cnt.skipped > 0) {
      sum += ' · <span class="err">' + cnt.skipped + ' duplicada(s) serão puladas</span>';
    }
    $('#import-summary').innerHTML = sum;

    var tbody = $('#import-preview-table tbody');
    tbody.innerHTML = '';
    importer.valid.slice(0, 5).forEach(function (v) {
      var tr = document.createElement('tr');
      tr.innerHTML = '<td>' + fmtDateTime(v.data.toISOString()) + '</td>' +
        '<td>' + v.value + ' mg/dL</td>' +
        '<td>' + (TAG_LABELS[v.tag] || '—') + '</td>';
      tbody.appendChild(tr);
    });
    if (!importer.valid.length) {
      tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;color:#64748b">Nenhuma linha válida.</td></tr>';
    }

    var ul = $('#import-errors');
    ul.innerHTML = '';
    importer.errors.forEach(function (e) {
      var li = document.createElement('li');
      li.innerHTML = '<span class="line-no">Linha ' + e.line + '</span>' +
        '<span class="reason">' + escapeHtml(e.reason) + '</span>' +
        '<br><span class="snippet">' + escapeHtml(e.snippet) + '</span>';
      ul.appendChild(li);
    });
    $('#import-no-errors').classList.toggle('hidden', importer.errors.length > 0);

    var btn = $('#import-confirm');
    btn.disabled = (cnt.n === 0);
    btn.textContent = 'Confirmar importação (' + cnt.n + ')';
  }

  $('#import-skip-dup').addEventListener('change', renderImportPreview);
  $('#import-analyze').addEventListener('click', function () {
    var txt = $('#import-paste').value;
    if (!txt || !txt.trim()) { toast('Cole o texto antes de analisar.'); return; }
    analyzeImportText(txt);
  });
  $('#import-file-input').addEventListener('change', function (e) {
    var file = e.target.files[0];
    if (!file) return;
    $('#import-file-label').textContent = 'Arquivo: ' + file.name + ' (lendo...)';
    var reader = new FileReader();
    reader.onload = function (ev) {
      $('#import-file-label').textContent = 'Arquivo: ' + file.name;
      analyzeImportText(String(ev.target.result || ''));
    };
    reader.onerror = function () { toast('Erro ao ler o arquivo.'); };
    reader.readAsText(file);
  });
  $('#btn-import-glucose').addEventListener('click', openImportModal);
  $('#import-close').addEventListener('click', closeImportModal);
  $('#import-cancel').addEventListener('click', closeImportModal);
  $('#import-back').addEventListener('click', function () { showImportStep('source'); });
  $('#import-modal').addEventListener('click', function (e) {
    if (e.target === $('#import-modal')) closeImportModal();
  });

  $('#import-confirm').addEventListener('click', function () {
    var skipDup = $('#import-skip-dup').checked;
    var existing = {};
    if (skipDup) state.glucose.forEach(function (g) { existing[dupKeyOf(g.ts, g.value)] = true; });
    var seen = {}, added = 0, skipped = 0;
    importer.valid.forEach(function (v) {
      var key = dupKeyOf(v.data, v.value);
      if (skipDup && (existing[key] || seen[key])) { skipped++; return; }
      seen[key] = true;
      state.glucose.push({ id: uid(), ts: v.data.toISOString(), value: v.value, tag: v.tag, note: '' });
      added++;
    });
    save(KEYS.glucose, state.glucose);
    closeImportModal();
    var msg = added + ' registro(s) de glicose importado(s).';
    if (skipped > 0) msg += ' ' + skipped + ' duplicada(s) pulada(s).';
    toast(msg);
    renderAll();
  });

  // ============================================================
  //  CARDÁPIO SEMANAL
  // ============================================================
  var MENU_KEY = LS_PREFIX + 'cardapioSemanal';
  var MENU_DAYS = [
    { key: 'segunda', label: 'Segunda-feira' },
    { key: 'terca',   label: 'Terça-feira' },
    { key: 'quarta',  label: 'Quarta-feira' },
    { key: 'quinta',  label: 'Quinta-feira' },
    { key: 'sexta',   label: 'Sexta-feira' },
    { key: 'sabado',  label: 'Sábado' },
    { key: 'domingo', label: 'Domingo' }
  ];
  var MENU_PATTERNS = [
    { key: 'segunda', long: /\bsegunda(?:-feira)?\b/i, short: /(^|\n)\s*seg([\s:.,;-]|$)/i },
    { key: 'terca',   long: /\bter[çc]a(?:-feira)?\b/i, short: /(^|\n)\s*ter([\s:.,;-]|$)/i },
    { key: 'quarta',  long: /\bquarta(?:-feira)?\b/i,   short: /(^|\n)\s*qua([\s:.,;-]|$)/i },
    { key: 'quinta',  long: /\bquinta(?:-feira)?\b/i,   short: /(^|\n)\s*qui([\s:.,;-]|$)/i },
    { key: 'sexta',   long: /\bsexta(?:-feira)?\b/i,    short: /(^|\n)\s*sex([\s:.,;-]|$)/i },
    { key: 'sabado',  long: /\bs[áa]bado\b/i,           short: /(^|\n)\s*sab([\s:.,;-]|$)/i },
    { key: 'domingo', long: /\bdomingo\b/i,              short: /(^|\n)\s*dom([\s:.,;-]|$)/i }
  ];

  function parseMenuWeek(text) {
    var raw = String(text || '');
    var hits = [];
    MENU_PATTERNS.forEach(function (p) {
      var m1 = raw.match(p.long);
      var m2 = raw.match(p.short);
      var idx = -1;
      if (m1) idx = m1.index;
      if (m2 && (idx === -1 || m2.index < idx)) idx = m2.index;
      if (idx !== -1) hits.push({ key: p.key, index: idx });
    });
    hits.sort(function (a, b) { return a.index - b.index; });
    var result = {};
    MENU_DAYS.forEach(function (d) { result[d.key] = ''; });
    for (var i = 0; i < hits.length; i++) {
      var start = hits[i].index;
      var end = (i + 1 < hits.length) ? hits[i + 1].index : raw.length;
      var segment = raw.slice(start, end);
      segment = segment.replace(/^[^\n:]*[:]?\s*/, '').trim();
      result[hits[i].key] = segment;
    }
    return result;
  }

  function loadMenu() { state.menuWeek = load(MENU_KEY, null); }
  function saveMenu() { save(MENU_KEY, state.menuWeek); }

  function renderMenu() {
    var box = $('#menu-week-list');
    var empty = $('#menu-empty');
    var btnClear = $('#btn-menu-clear');
    if (!state.menuWeek) {
      box.innerHTML = '';
      empty.classList.remove('hidden');
      btnClear.classList.add('hidden');
      return;
    }
    empty.classList.add('hidden');
    btnClear.classList.remove('hidden');
    box.innerHTML = '';
    MENU_DAYS.forEach(function (d) {
      var text = (state.menuWeek && state.menuWeek[d.key]) || '';
      var card = document.createElement('div');
      card.className = 'menu-day-card';
      var badge = text ? (text.length + ' caracteres') : 'sem cardápio';
      card.innerHTML =
        '<button type="button" class="menu-day-header" data-menu-day="' + d.key + '" aria-expanded="false">' +
          '<span>' + d.label + '</span>' +
          '<span class="menu-day-badge">' + badge + ' · toque para abrir</span>' +
        '</button>' +
        '<div class="menu-day-body ' + (text ? '' : 'empty') + '" style="display:none">' +
          (text ? escapeHtml(text) : 'Sem cardápio para este dia.') +
        '</div>';
      box.appendChild(card);
    });
    var firstWithContent = MENU_DAYS.find(function (d) { return state.menuWeek[d.key]; });
    if (firstWithContent) toggleMenuDay(firstWithContent.key, true);
    $all('.menu-day-header', box).forEach(function (btn) {
      btn.addEventListener('click', function () { toggleMenuDay(btn.dataset.menuDay); });
    });
  }
  function toggleMenuDay(key, forceOpen) {
    var header = document.querySelector('.menu-day-header[data-menu-day="' + key + '"]');
    var body = header ? header.nextElementSibling : null;
    if (!body) return;
    var open = (typeof forceOpen === 'boolean') ? forceOpen : (body.style.display === 'none');
    body.style.display = open ? 'block' : 'none';
    header.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  $('#btn-menu-import').addEventListener('click', function () {
    $('#menu-paste').value = '';
    $('#menu-modal').classList.remove('hidden');
  });
  $('#menu-close').addEventListener('click', function () { $('#menu-modal').classList.add('hidden'); });
  $('#menu-cancel').addEventListener('click', function () { $('#menu-modal').classList.add('hidden'); });
  $('#menu-modal').addEventListener('click', function (e) {
    if (e.target === $('#menu-modal')) $('#menu-modal').classList.add('hidden');
  });
  $('#menu-import-confirm').addEventListener('click', function () {
    var txt = $('#menu-paste').value;
    if (!txt || !txt.trim()) { toast('Cole o texto do cardápio antes de importar.'); return; }
    state.menuWeek = parseMenuWeek(txt);
    saveMenu();
    $('#menu-modal').classList.add('hidden');
    renderMenu();
    toast('Cardápio semanal importado.');
  });
  $('#btn-menu-clear').addEventListener('click', function () {
    askConfirm('Apagar o cardápio semanal?', function () {
      state.menuWeek = null;
      try { localStorage.removeItem(MENU_KEY); } catch (e) {}
      renderMenu();
      toast('Cardápio removido.');
    });
  });

  // ============================================================
  //  RESET / APAGAR TODOS OS DADOS
  // ============================================================
  function openResetModal() {
    $('#reset-step-1').classList.add('active');
    $('#reset-step-2').classList.remove('active');
    $('#reset-type').value = '';
    $('#reset-final').disabled = true;
    $('#reset-modal').classList.remove('hidden');
  }
  function closeResetModal() {
    $('#reset-modal').classList.add('hidden');
    $('#reset-step-1').classList.add('active');
    $('#reset-step-2').classList.remove('active');
  }
  $('#btn-reset').addEventListener('click', openResetModal);
  $('#reset-close').addEventListener('click', closeResetModal);
  $('#reset-cancel-1').addEventListener('click', closeResetModal);
  $('#reset-cancel-2').addEventListener('click', closeResetModal);
  $('#reset-modal').addEventListener('click', function (e) {
    if (e.target === $('#reset-modal')) closeResetModal();
  });
  $('#reset-continue').addEventListener('click', function () {
    $('#reset-step-1').classList.remove('active');
    $('#reset-step-2').classList.add('active');
    $('#reset-type').focus();
  });
  $('#reset-type').addEventListener('input', function () {
    $('#reset-final').disabled = ($('#reset-type').value !== 'APAGAR');
  });
  $('#reset-final').addEventListener('click', function () {
    if ($('#reset-type').value !== 'APAGAR') return;
    try {
      var toRemove = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(LS_PREFIX) === 0) toRemove.push(k);
      }
      toRemove.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) {}
    toast('Todos os dados foram apagados.');
    setTimeout(function () { location.reload(); }, 400);
  });

  // ============================================================
  //  IMPORTAÇÃO EM MASSA DE DOSES / INSULINA (MODELO LIVRE)
  // ============================================================
  var doseImporter = { valid: [], errors: [], delimiter: '', headerSkipped: false };
  var DOSE_TEMPLATE_CSV =
    'Data;Hora;Medicacao;Dose\n' +
    '15/11/2026;09:00;Insulina NPH;20 UI\n' +
    '15/11/2026;21:00;Insulina NPH;14 UI\n' +
    '16/11/2026;09:00;Insulina NPH;20 UI\n' +
    '16/11/2026;21:00;Insulina NPH;14 UI';

  function parseDoseDelimited(text) {
    var clean = String(text).replace(/^\uFEFF/, '');
    var rawLines = clean.split(/\r?\n/);
    var lines = [];
    rawLines.forEach(function (ln, i) {
      if (ln.trim() !== '') lines.push({ n: i + 1, text: ln });
    });
    if (!lines.length) return { valid: [], errors: [], delimiter: '', headerSkipped: false };

    var first = lines[0].text;
    var counts = { '\t': (first.match(/\t/g) || []).length, ';': (first.match(/;/g) || []).length, ',': (first.match(/,/g) || []).length };
    var delimiter = '';
    var max = 0;
    Object.keys(counts).forEach(function (d) { if (counts[d] > max) { max = counts[d]; delimiter = d; } });
    function splitLine(ln) {
      if (!delimiter) return [ln];
      return ln.split(delimiter).map(function (c) { return c.trim(); });
    }

    function extractDoseRow(cells) {
      var data = null, horaCellIdx = -1, dataCellIdx = -1;
      var reBR = /(\d{2})\/(\d{2})\/(\d{4})/;
      var reISO = /(\d{4})-(\d{2})-(\d{2})/;
      var reTime = /(\d{1,2}):(\d{2})/;

      for (var i = 0; i < cells.length; i++) {
        var c = cells[i];
        var m = c.match(reBR) || c.match(reISO);
        if (m) {
          var isBR = /\//.test(m[0]);
          var day = isBR ? parseInt(m[1], 10) : parseInt(m[3], 10);
          var month = parseInt(m[2], 10);
          var year = isBR ? parseInt(m[3], 10) : parseInt(m[1], 10);
          var hh = 8, mm = 0;
          var mt = c.match(reTime);
          if (mt) { hh = parseInt(mt[1], 10); mm = parseInt(mt[2], 10); horaCellIdx = i; }
          if (year >= 1900 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31 &&
              hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
            data = new Date(year, month - 1, day, hh, mm, 0, 0);
            dataCellIdx = i;
            break;
          }
        }
      }
      if (data && horaCellIdx === -1) {
        for (var j = 0; j < cells.length; j++) {
          if (j === dataCellIdx) continue;
          var mt2 = cells[j].match(/^\s*(\d{1,2}):(\d{2})\s*$/);
          if (mt2) {
            var h2 = parseInt(mt2[1], 10), m2 = parseInt(mt2[2], 10);
            if (h2 >= 0 && h2 <= 23 && m2 >= 0 && m2 <= 59) {
              data.setHours(h2, m2, 0, 0);
              horaCellIdx = j;
              break;
            }
          }
        }
      }
      if (!data) return { ok: false, reason: 'data inválida ou não encontrada' };

      var medName = '';
      var doseVal = 0;
      var unitVal = '';

      for (var k = 0; k < cells.length; k++) {
        if (k === dataCellIdx || k === horaCellIdx) continue;
        var raw = cells[k].trim();
        if (!raw) continue;
        var mDose = raw.match(/^(\d+(?:[.,]\d+)?)\s*(ui|u|mg|ml|cp|comp|gotas?)?$/i);
        if (mDose && doseVal === 0) {
          doseVal = parseFloat(mDose[1].replace(',', '.')) || 0;
          unitVal = (mDose[2] || '').toUpperCase();
          if (unitVal === 'U') unitVal = 'UI';
          if (unitVal === 'MG') unitVal = 'mg';
          continue;
        }
        if (!medName && /[a-zA-ZÀ-ÿ]/.test(raw)) {
          var inlineDose = raw.match(/^(.*?)\s+(\d+(?:[.,]\d+)?)\s*(ui|u|mg|ml)$/i);
          if (inlineDose) {
            medName = inlineDose[1].trim();
            if (!doseVal) {
              doseVal = parseFloat(inlineDose[2].replace(',', '.')) || 0;
              unitVal = inlineDose[3].toUpperCase();
              if (unitVal === 'U') unitVal = 'UI';
              if (unitVal === 'MG') unitVal = 'mg';
            }
          } else {
            medName = raw;
          }
        }
      }

      if (!medName) {
        var activeIns = state.meds.find(function (m) { return m.type === 'insulina'; }) || state.meds[0];
        if (activeIns) medName = activeIns.name;
        else return { ok: false, reason: 'nome da medicação/insulina não informado' };
      }

      if (!unitVal) {
        unitVal = /insulina|nph|regular|glargina|lispro|asparte|tresiba|lantus|novorapid|humalog/i.test(medName) ? 'UI' : 'mg';
      }

      return { ok: true, data: data, medName: medName, dose: doseVal, unit: unitVal };
    }

    var valid = [], errors = [], headerSkipped = false, start = 0;
    var firstTry = extractDoseRow(splitLine(lines[0].text));
    if (!firstTry || !firstTry.ok) {
      headerSkipped = true;
      start = 1;
    }
    for (var i = start; i < lines.length; i++) {
      var ln = lines[i];
      var cells = splitLine(ln.text);
      var res = extractDoseRow(cells);
      if (!res || !res.ok) {
        errors.push({ line: ln.n, snippet: ln.text.slice(0, 80), reason: (res && res.reason) || 'linha inválida' });
      } else {
        valid.push({ line: ln.n, data: res.data, medName: res.medName, dose: res.dose, unit: res.unit });
      }
    }
    return { valid: valid, errors: errors, delimiter: delimiter, headerSkipped: headerSkipped };
  }

  function findOrMatchMed(medName) {
    var normTarget = normalizeStr(medName).trim();
    return state.meds.find(function (m) {
      return normalizeStr(m.name).trim() === normTarget;
    });
  }

  function countDoseImportable() {
    if (!$('#dose-import-skip-dup').checked) return { n: doseImporter.valid.length, skipped: 0 };
    var existing = {};
    state.doses.forEach(function (d) {
      existing[d.medId + '|' + fmtDate(d.ts) + '|' + d.scheduledTime] = true;
    });
    var seen = {}, n = 0, skipped = 0;
    doseImporter.valid.forEach(function (v) {
      var med = findOrMatchMed(v.medName);
      var stTime = pad2(v.data.getHours()) + ':' + pad2(v.data.getMinutes());
      var key = (med ? med.id : normalizeStr(v.medName)) + '|' + fmtDate(v.data.toISOString()) + '|' + stTime;
      if (existing[key] || seen[key]) { skipped++; return; }
      seen[key] = true; n++;
    });
    return { n: n, skipped: skipped };
  }

  function renderDoseImportPreview() {
    var delimiterName = { '\t': 'Tab', ';': 'ponto-e-vírgula', ',': 'vírgula', '': 'coluna única' }[doseImporter.delimiter] || doseImporter.delimiter;
    var cnt = countDoseImportable();
    var sum = '<span class="ok">' + doseImporter.valid.length + ' linhas válidas</span> · ' +
      '<span class="err">' + doseImporter.errors.length + ' linhas com erro</span>' +
      ' · delimitador: ' + delimiterName +
      (doseImporter.headerSkipped ? ' · cabeçalho ignorado' : '');
    if ($('#dose-import-skip-dup').checked && cnt.skipped > 0) {
      sum += ' · <span class="err">' + cnt.skipped + ' duplicada(s) serão puladas</span>';
    }
    $('#dose-import-summary').innerHTML = sum;

    var tbody = $('#dose-import-preview-table tbody');
    tbody.innerHTML = '';
    doseImporter.valid.slice(0, 5).forEach(function (v) {
      var tr = document.createElement('tr');
      var doseTxt = v.dose ? (v.dose + ' ' + v.unit) : '—';
      tr.innerHTML = '<td>' + fmtDateTime(v.data.toISOString()) + '</td>' +
        '<td>' + escapeHtml(v.medName) + '</td>' +
        '<td>' + doseTxt + '</td>';
      tbody.appendChild(tr);
    });
    if (!doseImporter.valid.length) {
      tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;color:#64748b">Nenhuma linha válida.</td></tr>';
    }

    var ul = $('#dose-import-errors');
    ul.innerHTML = '';
    doseImporter.errors.forEach(function (e) {
      var li = document.createElement('li');
      li.innerHTML = '<span class="line-no">Linha ' + e.line + '</span>' +
        '<span class="reason">' + escapeHtml(e.reason) + '</span>' +
        '<br><span class="snippet">' + escapeHtml(e.snippet) + '</span>';
      ul.appendChild(li);
    });
    $('#dose-import-no-errors').classList.toggle('hidden', doseImporter.errors.length > 0);

    var btn = $('#dose-import-confirm');
    btn.disabled = (cnt.n === 0);
    btn.textContent = 'Confirmar importação (' + cnt.n + ')';
  }

  function showDoseImportStep(step) {
    $('#dose-import-step-source').classList.toggle('hidden', step !== 'source');
    $('#dose-import-step-preview').classList.toggle('hidden', step !== 'preview');
  }

  function analyzeDoseImportText(text) {
    var res = parseDoseDelimited(text);
    doseImporter.valid = res.valid;
    doseImporter.errors = res.errors;
    doseImporter.delimiter = res.delimiter;
    doseImporter.headerSkipped = res.headerSkipped;
    renderDoseImportPreview();
    showDoseImportStep('preview');
  }

  function openDoseImportModal() {
    doseImporter = { valid: [], errors: [], delimiter: '', headerSkipped: false };
    $('#dose-import-paste').value = '';
    $('#dose-import-file-input').value = '';
    $('#dose-import-file-label').textContent = 'Toque para escolher um arquivo .csv ou .txt';
    $('#dose-import-skip-dup').checked = true;
    showDoseImportStep('source');
    $('#dose-import-modal').classList.remove('hidden');
  }

  function closeDoseImportModal() {
    $('#dose-import-modal').classList.add('hidden');
  }

  function downloadDoseTemplate() {
    var blob = new Blob(['\uFEFF' + DOSE_TEMPLATE_CSV], { type: 'text/csv;charset=utf-8;' });
    triggerBlobDownload(blob, 'modelo-doses-glicdiario.csv');
    toast('Tabela modelo baixada!');
  }

  $all('[data-dose-import-tab]').forEach(function (b) {
    b.addEventListener('click', function () {
      $all('[data-dose-import-tab]').forEach(function (x) { x.classList.toggle('active', x === b); });
      var which = b.dataset.doseImportTab;
      $('#dose-import-pane-file').classList.toggle('active', which === 'file');
      $('#dose-import-pane-paste').classList.toggle('active', which === 'paste');
    });
  });

  $('#btn-import-doses').addEventListener('click', openDoseImportModal);
  $('#dose-import-close').addEventListener('click', closeDoseImportModal);
  $('#dose-import-cancel').addEventListener('click', closeDoseImportModal);
  $('#dose-import-back').addEventListener('click', function () { showDoseImportStep('source'); });
  $('#dose-import-modal').addEventListener('click', function (e) {
    if (e.target === $('#dose-import-modal')) closeDoseImportModal();
  });
  $('#dose-import-skip-dup').addEventListener('change', renderDoseImportPreview);

  $('#btn-dose-fill-template').addEventListener('click', function () {
    $('#dose-import-paste').value = DOSE_TEMPLATE_CSV;
    toast('Modelo inserido! Ajuste datas, horários ou doses e toque em Analisar.');
  });
  $('#btn-dose-download-template').addEventListener('click', downloadDoseTemplate);
  $('#btn-dose-download-template-file').addEventListener('click', downloadDoseTemplate);

  $('#dose-import-analyze').addEventListener('click', function () {
    var txt = $('#dose-import-paste').value;
    if (!txt || !txt.trim()) { toast('Cole o texto antes de analisar.'); return; }
    analyzeDoseImportText(txt);
  });

  $('#dose-import-file-input').addEventListener('change', function (e) {
    var file = e.target.files[0];
    if (!file) return;
    $('#dose-import-file-label').textContent = 'Arquivo: ' + file.name + ' (lendo...)';
    var reader = new FileReader();
    reader.onload = function (ev) {
      $('#dose-import-file-label').textContent = 'Arquivo: ' + file.name;
      analyzeDoseImportText(String(ev.target.result || ''));
    };
    reader.onerror = function () { toast('Erro ao ler o arquivo.'); };
    reader.readAsText(file);
  });

  $('#dose-import-confirm').addEventListener('click', function () {
    var skipDup = $('#dose-import-skip-dup').checked;
    var existing = {};
    if (skipDup) {
      state.doses.forEach(function (d) {
        existing[d.medId + '|' + fmtDate(d.ts) + '|' + d.scheduledTime] = true;
      });
    }
    var seen = {}, added = 0, skipped = 0, createdMeds = 0;

    doseImporter.valid.forEach(function (v) {
      var stTime = pad2(v.data.getHours()) + ':' + pad2(v.data.getMinutes());
      var med = findOrMatchMed(v.medName);
      if (!med) {
        var isIns = /insulina|nph|regular|glargina|lispro|asparte|tresiba|lantus|novorapid|humalog/i.test(v.medName) || v.unit === 'UI';
        med = {
          id: uid(),
          name: v.medName,
          type: isIns ? 'insulina' : 'oral',
          dose: v.dose || 0,
          unit: v.unit || (isIns ? 'UI' : 'mg'),
          times: [stTime],
          active: true
        };
        state.meds.push(med);
        createdMeds++;
      }

      var key = med.id + '|' + fmtDate(v.data.toISOString()) + '|' + stTime;
      if (skipDup && (existing[key] || seen[key])) { skipped++; return; }
      seen[key] = true;

      state.doses.push({
        id: uid(),
        medId: med.id,
        ts: v.data.toISOString(),
        scheduledTime: stTime,
        status: 'taken',
        dose: v.dose || med.dose || 0,
        unit: v.unit || med.unit || ''
      });
      added++;
    });

    save(KEYS.meds, state.meds);
    save(KEYS.doses, state.doses);
    closeDoseImportModal();

    var msg = added + ' dose(s) importada(s)!';
    if (createdMeds > 0) msg += ' (' + createdMeds + ' medicação(ões) cadastrada(s)).';
    if (skipped > 0) msg += ' ' + skipped + ' duplicada(s) pulada(s).';
    toast(msg);
    renderAll();
  });

  // ---------- Init ----------
  initTheme();
  loadAll();
  loadMenu();
  applySettingsToForm();
  setDefaultDateTime();
  renderMedTimesChips();
  renderAll();
  updateNotifyBtn();

  checkReminders();
  setInterval(checkReminders, 30 * 1000);
  setInterval(function () { renderUpcoming('upcoming-doses'); renderUpcoming('dash-upcoming', 4); }, 60 * 1000);

})();
