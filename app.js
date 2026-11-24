/* ===========================================================
   GlicDiário - app.js
   100% local (localStorage), offline, tema claro/escuro,
   gerador de PDF nativo em JS e compartilhamento WhatsApp.
   ============================================================ */
(function () {
  'use strict';

  // ---------- Constantes ----------
  var LS_PREFIX = 'glicdiario.';
  var CHAVES = {
    glicose: LS_PREFIX + 'glicose',
    medicamentos: LS_PREFIX + 'medicamentos',
    doses: LS_PREFIX + 'doses',
    refeições: LS_PREFIX + 'refeições',
    configurações: LS_PREFIX + 'configurações',
    tema: LS_PREFIX + 'tema'
  };
  var DEFAULT_SETTINGS = { targetLow: 70, targetHigh: 140, hypo: 70, hyper: 180, notificationsEnabled: false };

  var TAG_LABELS = {
    jejum: 'Jejum', pré: 'Pré-refeição', pos: 'Pós-refeição',
    dormir: 'Antes de dormir', noturno: 'Noturna', atividade: 'Atividade física'
  };
  var MEAL_LABELS = {
    café: 'Café da manhã', lanche_manha: 'Lanche da manhã', almoco: 'Almoço',
    lanche_tarde: 'Lanche da tarde', jantar: 'Jantar', ceia: 'Ceia'
  };
  var MED_TYPE_LABELS = { oral: 'Oral', insulina: 'Insulina' };
  var DOSE_STATUS_LABELS = { taken: 'Tomada', skipped: 'Ignorada', pending: 'Pendente' };

  // ---------- Estado ----------
  var estado = {
    glicose: [], medicamentos: [], doses: [], refeições: [], configurações: Object.assign({}, DEFAULT_SETTINGS),
    medFormTimes: [],
    activeReminder: null,
    adiadoAté: {},
    glucoseListLimit: 30,
    menuSemana: nulo
  };

  var reportState = { mode: 'days', days: 30, from: '', to: '' };

  // ---------- Utilitários ----------
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  função uid() {
    retornar 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  função carregar(chave, fallback) {
    tente {
      var raw = localStorage.getItem(key);
      se (raw == null) retorne fallback;
      return JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  função salvar(chave, valor) {
    tente {localStorage.setItem(key, JSON.stringify(val)); } catch (e) { brinde('Erro ao salvar no armazenamento local.'); }
  }

  função loadAll() {
    estado.glicose = carregar(KEYS.glicose, []);
    estado.meds = carregar(KEYS.meds, []);
    estado.doses = carregar(KEYS.doses, []);
    estado.refeições = carregar(KEYS.refeições, []);
    state.settings = Object.assign({}, DEFAULT_SETTINGS, load(KEYS.settings, {}));
  }
  função salvarTudo() {
    salvar(KEYS.glicose, estado.glicose);
    salvar(KEYS.meds, estado.meds);
    salvar(KEYS.doses, estado.doses);
    salvar(KEYS.refeições, estado.refeições);
    salvar(KEYS.settings, state.settings);
  }

  função pad2(n) { return (n < 10 ? '0' : '') + n; }
  função fmtDateTime(iso) {
    var d = new Date(iso);
    retornar pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  função fmtDate(iso) {
    var d = new Date(iso);
    retornar pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear();
  }
  função fmtTime(iso) {
    var d = new Date(iso);
    retornar pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  função toLocalInputValue(d) {
    retornar d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function startOfDay(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x; }
  function daysAgo(n) { var d = new Date(); d.setDate(d.getDate() - n); return startOfDay(d); }
  função isSameDay(a, b) {
    retornar a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  função toast(msg) {
    var t = $('#toast');
    Se (!t) retornar;
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(t._timer);
    t._timer = setTimeout(function () { t.classList.add('hidden'); }, 3000);
  }

  função copyTextFallback(texto) {
    se (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        brinde('Copiado para a área de transferência!');
      }).catch(function () {
        legacyCopy(texto);
      });
    } else {
      legacyCopy(texto);
    }
  }
  função legacyCopy(texto) {
    tente {
      var ta = document.createElement('textarea');
      ta.value = texto;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      ta.remove();
      brinde('Copiado para a área de transferência!');
    } catch (e) {
      brinde('Selecione o texto e toque em Copiar.');
    }
  }

  // ---------- Tema Claro / Escuro ----------
  função applyTheme(tema) {
    var isDark = (tema === 'dark');
    document.body.classList.toggle('dark-mode', isDark);
    var lua = $('#icon-theme-moon');
    var sol = $('#icon-theme-sol');
    se (lua) lua.classList.toggle('oculto', isDark);
    se (sol) sun.classList.toggle('oculto', !isDark);
    var metaTheme = $('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', isDark ? '#0f766e' : '#0d9488');
  }
  função initTheme() {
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
    brinde(isDark ? 'Tema escuro ativado.' : 'Tema claro ativado.');
  });

  // ---------- Confirmação genérica ----------
  var confirmCallback = null;
  função askConfirm(texto, onYes) {
    $('#confirm-text').textContent = texto;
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
  função switchTab(nome) {
    $all('.tab-panel').forEach(function (p) { p.classList.toggle('active', p.dataset.tab === name); });
    $all('.tab-btn').forEach(function (b) {
      var on = b.dataset.tab === nome;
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
  função setError(inputId, msg) {
    var el = $('[data-error-for="' + inputId + '"]');
    if (el) el.textContent = mensagem || '';
  }
  função clearErrors(form) {
    $all('.field-error', form).forEach(function (e) { e.textContent = ''; });
  }

  // ===========================================================
  // GLICOSE
  // ===========================================================
  função adicionarGlicose(e) {
    e.preventDefault();
    var form = e.target;
    clearErrors(form);
    var val = parseFloat($('#glu-value').value);
    var dtStr = $('#glu-datetime').value;
    var tag = $('#glu-tag').valor;
    var nota = $('#glu-note').value.trim();
    var ok = verdadeiro;
    if (!val || isNaN(val) || val < 20 || val > 800) {
      setError('glu-value', 'Informa um valor entre 20 e 800 mg/dL.');
      ok = falso;
    }
    if (!dtStr) {
      setError('glu-datetime', 'Informa os dados e a hora.');
      ok = falso;
    }
    Se (!ok) retornar;
    state.glucose.push({ id: uid(), ts: new Date(dtStr).toISOString(), value: Math.round(val), tag: tag, note: note });
    salvar(KEYS.glicose, estado.glicose);
    form.reset();
    setDefaultDateTime();
    brinde('Registro de glicose salva.');
    renderAll();
  }

  função deleteGlucose(id) {
    askConfirm('Excluir este registro de glicose?', function () {
      estado.glicose = estado.glicose.filter(function (g) { return g.id !== id; });
      salvar(KEYS.glicose, estado.glicose);
      toast('Registro excluído.');
      renderAll();
    });
  }

  função glucoseStats(registros) {
    Se (!records.length) retornar nulo;
    var s = estado.configurações;
    var sum = 0, min = Infinity, max = -Infinity, inTarget = 0, hypo = 0, hyper = 0;
    registros.forEach(function (r) {
      soma += r.valor;
      se (r.valor < min) min = r.valor;
      se (r.valor > máximo) máximo = r.valor;
      se (r.valor >= s.targetLow && r.valor <= s.targetHigh) emTarget++;
      se (r.valor < s.hipo) hipo++;
      se (r.valor > s.hiper) hiper++;
    });
    retornar {
      contagem: registros.comprimento,
      média: Math.round(soma / registros.comprimento),
      mínimo: mínimo, máximo: máximo,
      inTargetPct: Math.round((inTarget / records.length) * 100),
      hipo: hipo, hiper: hiper
    };
  }

  função renderizarEstatísticasDeGlicose() {
    var dias = parseInt($('#glu-period').value, 10);
    var from = daysAgo(days).getTime();
    var recs = state.glucose.filter(function (g) { return new Date(g.ts).getTime() >= from; });
    var box = $('#glu-stats');
    var st = glucoseStats(recs);
    if (!st) {
      box.innerHTML = '<p class="empty-msg">Sem registros no período.</p>';
      retornar;
    }
    box.innerHTML =
      statBox('Média', st.avg, 'mg/dL') +
      statBox('Mínimo', st.min, 'mg/dL', 'hipo') +
      statBox('Máximo', st.max, 'mg/dL', 'hiper') +
      statBox('Sem alvo', st.inTargetPct + '%', st.count + ' registros', 'in-target') +
      statBox('Hipo', st.hipo, 'ocorrências', 'hipo') +
      statBox('Hiper', st.hyper, 'ocorrências', 'hiper');
  }

  função statBox(rótulo, valor, sub, cls) {
    retornar '<div class="stat-box ' + (cls || '') + '">' +
      '<div class="stat-label">' + label + '</div>' +
      '<div class="stat-value">' + valor + '</div>' +
      '<div class="stat-sub">' + (sub || '') + '</div></div>';
  }

  função renderizarListaDeGlicose() {
    var ul = $('#glu-list');
    var sorted = state.glucose.slice().sort(function (a, b) { return new Date(b.ts) - new Date(a.ts); });
    $('#glu-count').textContent = sorted.length + ' registro(s)';
    $('#glu-empty').classList.toggle('hidden', sorted.length > 0);
    ul.innerHTML = '';
    var s = estado.configurações;
    var limite = estado.glucoseListLimit || 30;
    var mostrado = classificado.slice(0, limite);
    mostrado.forEach(function (g) {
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
    var progresso = $('#glu-list-progress');
    var hasMore = sorted.length > limite;
    btnMore.classList.toggle('hidden', !hasMore);
    btnMore.textContent = 'Carregar mais (+30)';
    progress.textContent = hasMore
      ? 'Mostrando ' + comprimento.mostrado + ' de ' + comprimento.classificado + ' registro(s)'
      : (sorted.length ? 'Todos os ' + sorted.length + ' registro(s) agendados' : '');
  }

  $('#glu-load-more').addEventListener('click', function () {
    state.glucoseListLimit = (state.glucoseListLimit || 30) + 30;
    renderGlucoseList();
  });

  função escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&', '<': '<', '>': '>', '"': '"', "'": ''' }[c];
    });
  }
  função trashIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>';
  }

  // ===========================================================
  // GRÁFICO CANVAS 2D
  // ===========================================================
  função desenharGráfico(canvasId, dias) {
    var tela = document.getElementById(canvasId);
    Se (!canvas) retornar;
    var ctx = canvas.getContext('2d');
    var dpr = window.devicePixelRatio || 1;
    var cssW = canvas.clientWidth || 600;
    var cssH = canvas.clientHeight || parseInt(canvas.getAttribute('height'), 10) || 240;
    se (cssW < 50) retorne;
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    var isDark = document.body.classList.contains('dark-mode');
    var s = estado.configurações;
    var from = daysAgo(days).getTime();
    var recs = state.glucose.filter(function (g) { return new Date(g.ts).getTime() >= from; })
      .sort(function (a, b) { return new Date(a.ts) - new Date(b.ts); });

    var padL = 44, padR = 12, padT = 16, padB = 28;
    var w = cssW - padL - padR, h = cssH - padT - padB;

    var yMax = 200;
    recs.forEach(function (r) { if (r.value > yMax) yMax = r.value; });
    yMax = Math.ceil((yMax + 20)/50) * 50;
    var yMin = 0;

    função yPos(v) { return padT + h - ((v - yMin) / (yMax - yMin)) * h; }
    função xPos(ts) {
      se (recs.length <= 1) retorne padL + w / 2;
      var t0 = new Date(recs[0].ts).getTime();
      var t1 = new Date(recs[recs.length - 1].ts).getTime();
      var span = Math.max(t1 - t0, 1);
      retornar padL + ((ts - t0)/span) * w;
    }

    var yLow = yPos(s.targetHigh), yHigh = yPos(s.targetLow);
    ctx.fillStyle = isDark ? 'rgba(20, 184, 166, 0.16)' : 'rgba(187, 247, 208, 0.55)';
    ctx.fillRect(padL, yHigh, w, Math.max(0, yLow - yHigh));

    ctx.strokeStyle = isDark ? '#334155' : '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.fillStyle = isDark ? '#94a3b8' : '#64748b';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    var step = yMax <= 200 ? 50 : 100;
    para (var v = 0; v <= yMax; v += passo) {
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
      var ticks = Math.min(5, dias);
      para (var i = 0; i <= ticks; i++) {
        var tt = t0 + ((t1 - t0) * i / Math.max(ticks, 1));
        var dd = new Date(tt);
        ctx.fillText(pad2(dd.getDate()) + '/' + pad2(dd.getMonth() + 1), xPos(tt), padT + h + 6);
      }
    }

    if (!recs.length) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Sem registros no período', padL + w/2, padT + h/2);
      retornar;
    }

    ctx.strokeStyle = isDark ? '#2dd4bf' : '#0d9488';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    recs.forEach(function (r, i) {
      var x = xPos(new Date(r.ts).getTime()), y = yPos(r.value);
      se (i === 0) ctx.moveTo(x, y); senão ctx.lineTo(x, y);
    });
    ctx.stroke();

    recs.forEach(function (r) {
      var x = xPos(new Date(r.ts).getTime()), y = yPos(r.value);
      var cor = isDark ? '#2dd4bf' : '#0d9488';
      se (r.valor < s.hipo) cor = '#dc2626';
      senão se (r.valor > s.hiper) cor = '#ea580c';
      ctx.beginPath();
      ctx.arc(x, y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = isDark ? '#1e293b' : '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }

  // ===========================================================
  // MEDICAÇÕES / DOSES / LEMBRETES
  // ===========================================================
  função renderizarMedTimesChips() {
    var box = $('#med-times-list');
    box.innerHTML = '';
    estado.medFormTimes.forEach(function (t, i) {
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
    var v = $('#med-time-input').valor;
    if (!v) { brinde('Selecione um horário.'); retornar; }
    se (state.medFormTimes.indexOf(v) === -1) {
      state.medFormTimes.push(v);
      state.medFormTimes.sort();
    }
    $('#med-time-input').value = '';
    renderMedTimesChips();
  });

  função addMed(e) {
    e.preventDefault();
    var form = e.target;
    clearErrors(form);
    var nome = $('#med-name').value.trim();
    if (!name) { setError('med-name', 'Informe o nome da medicação.'); retornar; }
    var tipo = $('#med-type').value;
    var dose = parseFloat($('#med-dose').value) || 0;
    var unidade = $('#med-unit').value.trim() || (tipo === 'insulina' ? 'UI' : 'mg');
    var active = $('#med-active').checked;
    state.meds.push({ id: uid(), name: name, type: type, dose: dose, unit: unit, times: state.medFormTimes.slice(), active: active });
    salvar(KEYS.meds, estado.meds);
    form.reset();
    $('#med-active').checked = true;
    state.medFormTimes = [];
    renderMedTimesChips();
    toast('Medicação salva.');
    renderAll();
  }

  função toggleMedActive(id) {
    estado.meds.forEach(function (m) { if (m.id === id) m.active = !m.active; });
    salvar(KEYS.meds, estado.meds);
    renderAll();
  }
  função deleteMed(id) {
    askConfirm('Excluir esta medicação e seu histórico de doses?', function () {
      estado.meds = estado.meds.filter(function (m) { return m.id !== id; });
      estado.doses = estado.doses.filter(function (d) { return d.medId !== id; });
      salvar(KEYS.meds, state.meds); salvar(KEYS.doses, state.doses);
      brinde('Medicação restauração.');
      renderAll();
    });
  }

  função upcomingDoses() {
    var now = new Date();
    var hoje = inícioDoDia(agora);
    var tomorrow = new Date(today); tomorrow.setDate(tomorrow.getDate() + 1);
    var resultado = [];
    var activeMeds = state.meds.filter(function (m) { return m.active && m.times && m.times.length; });
    [hoje, amanhã].forEach(function (dia, dayIdx) {
      activeMeds.forEach(function (m) {
        m.times.forEach(function (t) {
          var parts = t.split(':');
          var scheduled = new Date(day);
          scheduled.setHours(parseInt(parts[0], 10), parseInt(parts[1], 10), 0, 0);
          se (dayIdx === 0 && scheduled.getTime() < now.getTime() - 2 * 3600 * 1000) retorne;
          var já = estado.doses.alguma(função (d) {
            if (d.medId! == m.id) retornar falso;
            var dd = new Date(d.ts);
            retornar isSameDay(dd, dia) && d.scheduledTime === t;
          });
          result.push({
            med: m, tempo agendado: t, agendado: agendado,
            dayOffset: dayIdx, alreadyRegistered: already,
            chave: m.id + '|' + fmtDate(scheduled.toISOString()) + '|' + t
          });
        });
      });
    });
    resultado.sort(function (a, b) { return a.agendado - b.agendado; });
    retornar resultado;
  }

  função findDoseRecord(medId, dia, tempoAgendado) {
    retornar estado.doses.encontrar(função (d) {
      if (d.medId! == medId || d.scheduledTime! == ScheduledTime) retornar falso;
      retornar isSameDay(new Date(d.ts), dia);
    });
  }

  função marcarDose(medId, tempoAgendado, dataAgendada, status) {
    var existente = findDoseRecord(medId, ScheduledDate, ScheduledTime);
    var med = state.meds.find(function (m) { return m.id === medId; });
    se (existente) {
      status.existente = status;
      existing.ts = new Date().toISOString();
    } else {
      state.doses.push({
        id: uid(), medId: medId, ts: new Date().toISOString(),
        tempoAgendado: tempoAgendado, status: status,
        dose: med? med.dose: 0, unidade: med? unidade médica: ''
      });
    }
    salvar(KEYS.doses, estado.doses);
    brinde(status === 'tomada' ? 'Dose marcada como tomada.' : (status === 'skipped' ? 'Dose ignorada.' : 'Dose adiada.'));
    renderAll();
  }

  função renderUpcoming(containerId, limite) {
    var box = document.getElementById(containerId);
    Se (!box) retornar;
    var lista = dosesPróximas();
    se (limite) lista = lista.slice(0, limite);
    box.innerHTML = '';
    if (!list.length) {
      if (containerId === 'upcoming-doses') $('#upcoming-empty').classList.remove('hidden');
      else box.innerHTML = '<p class="empty-msg">Nenhuma dose prevista.</p>';
      retornar;
    }
    if (containerId === 'upcoming-doses') $('#upcoming-empty').classList.add('hidden');
    list.forEach(function (item) {
      var med = item.med;
      var rec = findDoseRecord(med.id, item.scheduled, item.scheduledTime);
      var status = rec ? rec.status : 'pendente';
      var div = document.createElement('div');
      div.className = 'upcoming-item ' + status;
      var dayLabel = item.dayOffset === 1? '(amanhã)' : '';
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

  função renderizarListaMed() {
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
          '<div class="rec-sub">' + doseLabel + ' · ' + vezes + '</div>' +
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

  função renderizarHistóricoDeDose() {
    var ul = $('#dose-history');
    var sorted = state.doses.slice().sort(function (a, b) { return new Date(b.ts) - new Date(a.ts); });
    $('#dose-empty').classList.toggle('hidden', sorted.length > 0);
    ul.innerHTML = '';
    sorted.slice(0, 50).forEach(function (d) {
      var med = state.meds.find(function (m) { return m.id === d.medId; });
      var nome = med? med.name : '(medicação restauração)';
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
  var audioCtx = nulo;
  função beep() {
    tente {
      if (!audioCtx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        Se (!AC) retornar;
        audioCtx = novo AC();
      }
      if (audioCtx.state === 'suspenso') audioCtx.resume();
      var now = audioCtx.currentTime;
      [0, 0.25, 0.5].forEach(function (offset) {
        var osc = audioCtx.createOscillator();
        var ganho = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        ganho.ganho.definirValorNoTempo(0.0001, agora + deslocamento);
        ganho.ganho.rampa exponencialParaValorNoTempo(0.25, agora + deslocamento + 0.02);
        ganho.ganho.rampa exponencialParaValorNoTempo(0.0001, agora + deslocamento + 0.18);
        osc.connect(gain); gain.connect(audioCtx.destination);
        osc.start(now + offset); osc.stop(now + offset + 0.2);
      });
    } catch (e) {}
  }

  função verificarLembretes() {
    Se (estado.lembreteativo) retornar;
    var now = new Date();
    var hhmm = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
    var activeMeds = state.meds.filter(function (m) { return m.active && m.times && m.times.length; });
    var match = null;
    var candidatos = [hhmm];
    var dPrev = new Date(now.getTime() - 60000);
    var dNext = new Date(now.getTime() + 60000);
    candidates.push(pad2(dPrev.getHours()) + ':' + pad2(dPrev.getMinutes()));
    candidates.push(pad2(dNext.getHours()) + ':' + pad2(dNext.getMinutes()));

    para (var i = 0; i < activeMeds.length && !match; i++) {
      var m = activeMeds[i];
      para (var j = 0; j < m.times.length && !match; j++) {
        var t = m.times[j];
        se (candidatos.indexOf(t) === -1) continue;
        var rec = findDoseRecord(m.id, now, t);
        se (rec) continuar;
        var snoozeKey = m.id + '|' + fmtDate(now.toISOString()) + '|' + t;
        se (estado.adiadoAté[chaveadiar] && Data.agora() < estado.adiadoAté[chaveadiar]) continue;
        correspondência = { med: m, tempoAgendado: t };
      }
    }
    if (match) showReminder(match);
  }

  função showReminder(match) {
    state.activeReminder = match;
    var med = match.med;
    $('#reminder-title').textContent = 'Hora da dose: ' + med.name;
    var doseLabel = med.dose ? med.dose + ' ' + med.unit : 'dose padrão';
    $('#reminder-text').textContent = 'Horário: ' + match.scheduledTime + ' · ' + MED_TYPE_LABELS[med.type] + ' · ' + doseLabel;
    $('#reminder-banner').classList.remove('hidden');
    beep();
    se (state.settings.notificationsEnabled && 'Notificação' na janela && Notification.permission === 'granted') {
      tente {
        new Notification('GlicDiário - Hora da dose', {
          corpo: med.name + ' às ' + match.scheduledTime + ' (' + doseLabel + ')',
          tag: 'glicdiario-dose'
        });
      } catch (e) {}
    }
  }
  função hideReminder() {
    state.activeReminder = null;
    $('#reminder-banner').classList.add('hidden');
  }
  $('#reminder-close').addEventListener('click', hideReminder);
  $('#reminder-taken').addEventListener('click', function () {
    var r = estado.activeReminder;
    se (r) marcarDose(r.med.id, r.scheduledTime, novo Date(), 'tomado');
    hideReminder();
  });
  $('#reminder-skip').addEventListener('click', function () {
    var r = estado.activeReminder;
    se (r) marcarDose(r.med.id, r.scheduledTime, novo Date(), 'pulado');
    hideReminder();
  });
  $('#reminder-later').addEventListener('click', function () {
    var r = estado.activeReminder;
    if (r) {
      var key = r.med.id + '|' + fmtDate(new Date().toISOString()) + '|' + r.scheduledTime;
      estado.snoozedUntil[chave] = Date.now() + 10 * 60 * 1000;
      brinde('Lembrete adiado por 10 minutos.');
    }
    hideReminder();
  });

  // ---------- Notificações ----------
  função updateNotifyBtn() {
    var btn = $('#btn-notify');
    var on = state.settings.notificationsEnabled && 'Notificação' in window && Notification.permission === 'granted';
    btn.classList.toggle('notif-on', on);
    btn.title = ativado? 'Notificações ativadas' : 'Permitir notificações';
  }
  $('#btn-notify').addEventListener('click', function () {
    se (!('Notificação' na janela)) {
      brinde('Este dispositivo usa alertas visuais e sonoros no app.');
      retornar;
    }
    se (Notificação.permissão === 'concedida') {
      state.settings.notificationsEnabled = !state.settings.notificationsEnabled;
      salvar(KEYS.settings, state.settings);
      brinde(state.settings.notificationsEnabled ? 'Notificações ativadas.' : 'Notificações desativadas.');
      updateNotifyBtn();
      retornar;
    }
    se (Notificação.permissão === 'negada') {
      brinde('Notificações bloqueadas nas permissões do Android.');
      retornar;
    }
    Notification.requestPermission().then(function (p) {
      state.settings.notificationsEnabled = (p === 'granted');
      salvar(KEYS.settings, state.settings);
      brinde(p === 'concedido' ? 'Notificações ativadas.' : 'Permissão negada.');
      updateNotifyBtn();
    });
  });

  // ===========================================================
  // ALIMENTAÇÃO
  // ===========================================================
  função adicionarRefeição(e) {
    e.preventDefault();
    var form = e.target;
    clearErrors(form);
    var type = $('#meal-type').value;
    var carboidratos = parseFloat($('#carbos-da-refeição').value);
    var desc = $('#refeição-desc').value.trim();
    var dtStr = $('#meal-datetime').value;
    var ok = verdadeiro;
    if (!type) { setError('meal-type', 'Selecione o tipo de refeição.'); ok = falso; }
    if (isNaN(carboidratos) || carboidratos < 0 || carboidratos > 500) { setError('refeição-carboidratos', 'Informar carboidratos entre 0 e 500 g.'); ok = falso; }
    if (!dtStr) { setError('refeição-datetime', 'Informar dados e hora.'); ok = falso; }
    Se (!ok) retornar;
    state.meals.push({ id: uid(), ts: new Date(dtStr).toISOString(), type: type, carbs: carbs, desc: desc });
    salvar(KEYS.refeições, estado.refeições);
    form.reset();
    setDefaultDateTime();
    toast('Refeição salva.');
    renderAll();
  }
  função deleteMeal(id) {
    askConfirm('Excluir esta refeição?', function () {
      estado.refeições = estado.refeições.filter(function (m) { return m.id !== id; });
      salvar(KEYS.refeições, estado.refeições);
      brinde('Refeição de arquivo.');
      renderAll();
    });
  }
  função carboidratosHoje() {
    var hoje = novo Date();
    retornar state.meals.filter(function (m) { return isSameDay(new Date(m.ts), today); })
      .reduce(function (acc, m) { return acc + (m.carbs || 0); }, 0);
  }
  função renderMeals() {
    var ul = $('#meal-list');
    var sorted = state.meals.slice().sort(function (a, b) { return new Date(b.ts) - new Date(a.ts); });
    $('#refeição-contagem').textContent = sorted.length + 'refeição(ões)';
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
    var total = carboidratosHoje();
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

  // ===========================================================
  // PAINEL (Início)
  // ===========================================================
  função renderDashboard() {
    var from = diasAgo(7).getTime();
    var recs = state.glucose.filter(function (g) { return new Date(g.ts).getTime() >= from; });
    var st = glucoseStats(recs);
    var box = $('#dash-stats');
    if (!st) {
      box.innerHTML = '<p class="empty-msg">Registre sua primeira glicose para ver estatísticas.</p>';
    } else {
      box.innerHTML =
        statBox('Média 7d', st.avg, 'mg/dL') +
        statBox('No alvo', st.inTargetPct + '%', st.count + 'referência', 'in-target') +
        statBox('Hipo 7d', st.hypo, 'vezes', 'hipo') +
        statBox('Hiper 7d', st.hyper, 'vezes', 'hiper');
    }
    drawChart('dash-chart', 7);
    renderUpcoming('dash-upcoming', 4);
  }

  // ===========================================================
  // RELATÓRIO & BOTÕES DE PERÍODO
  // ===========================================================
  função updatePeriodButtons(activeId) {
    ['btn7d', 'btn15d', 'btn30d', 'btnCustom'].forEach(function (id) {
      var btn = document.getElementById(id);
      Se (!btn) retornar;
      var isActive = (id === activeId);
      btn.classList.toggle('btn-primary', isActive);
      btn.classList.toggle('btn-secondary', !isActive);
    });
  }

  função definirPeriodo(dias) {
    reportState.mode = 'days';
    reportState.days = dias;
    var customBox = $('#datasCustom');
    if (customBox) customBox.classList.add('hidden');
    var label = $('#periodoAtual');
    if (label) label.textContent = 'Período: últimos ' + dias + ' dias';
    atualizarBotõesPeríodo('btn' + dias + 'd');
    renderReport();
  }

  função mostrarDadosPersonalizados() {
    var customBox = $('#datasCustom');
    if (customBox) customBox.classList.remove('hidden');
    updatePeriodButtons('btnCustom');
    var inpStart = $('#dataInicio');
    var inpEnd = $('#dataFim');
    se (inpStart && !inpStart.value) {
      var dFrom = dias atrás (reportState.days || 30);
      inpStart.value = dFrom.getFullYear() + '-' + pad2(dFrom.getMonth() + 1) + '-' + pad2(dFrom.getDate());
    }
    if (inpEnd && !inpEnd.value) {
      var dTo = new Date();
      inpEnd.value = dTo.getFullYear() + '-' + pad2(dTo.getMonth() + 1) + '-' + pad2(dTo.getDate());
    }
  }

  função aplicarPeriodo() {
    var inicio = $('#dataInicio') ? $('#dataInicio').value : '';
    var fim = $('#dataFim') ? $('#dataFim').value : '';
    se (!início || !fim) {
      brinde('Selecione os dados inicial e final.');
      retornar;
    }
    se (início > fim) {
      brinde('O dado inicial deve ser anterior ou igual ao final.');
      retornar;
    }
    reportState.mode = 'custom';
    reportState.from = início;
    reportState.to = fim;
    var pIni = inicio.split('-');
    var pFim = fim.split('-');
    var label = $('#periodoAtual');
    if (rótulo) {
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
  $('#btnCustom').addEventListener('click', mostrarDatasCustom);
  $('#btnAplicarPeriodo').addEventListener('click', aplicarPeriodo);

  função reportRange() {
    var from, to = new Date();
    se (reportState.mode === 'custom' && reportState.from && reportState.to) {
      de = novo Date(reportState.from + 'T00:00:00');
      para = novo Date(reportState.to + 'T23:59:59');
    } else {
      de = diasAtrás(reportState.days || 30);
    }
    retornar { de: de, para: para };
  }

  função getReportData() {
    var range = reportRange();
    var f = range.from.getTime(), t = range.to.getTime();
    var glucoses = state.glucose.filter(function (g) { var x = new Date(g.ts).getTime(); return x >= f && x <= t; })
      .sort(function (a, b) { return new Date(a.ts) - new Date(b.ts); });
    var meals = state.meals.filter(function (m) { var x = new Date(m.ts).getTime(); return x >= f && x <= t; });
    var st = glucoseStats(glicoses);

    var daysCount = Math.max(1, Math.round((t - f) / (24 * 3600 * 1000)) + 1);
    var activeMeds = state.meds.filter(function (m) { return m.times && m.times.length; });
    var planejado = 0;
    activeMeds.forEach(function (m) { planned += m.times.length * daysCount; });
    var taken = state.doses.filter(function (d) {
      var x = new Date(d.ts).getTime(); return x >= f && x <= t && d.status === 'taken';
    }).length;
    var skipped = state.doses.filter(function (d) {
      var x = new Date(d.ts).getTime(); return x >= f && x <= t && d.status === 'skipped';
    }).length;
    var adherencePct = planned ? Math.round((taken / planned) * 100) : 0;

    var carboidratoPorDia = {};
    meals.forEach(function (m) {
      var k = fmtDate(m.ts);
      carboidratoPorDia[k] = (carboidratoPorDia[k] || 0) + m.carboidrato;
    });
    var dayKeys = Object.keys(carbsByDay);
    var avgCarbs = dayKeys.length ? (dayKeys.reduce(function (a, k) { return a + carbsByDay[k]; }, 0) / daysCount) : 0;
    var totalCarbs = meals.reduce(function (a, m) { return a + m.carbs; }, 0);

    retornar {
      intervalo: intervalo,
      daysCount: daysCount,
      glicoses: glicoses,
      refeições: refeições,
      st: st,
      activeMeds: activeMeds,
      planejado: planejado,
      usado: usado,
      ignorado: ignorado,
      porcentagem de adesão: porcentagem de adesão,
      avgCarbs: avgCarbs,
      totalCarbos: totalCarbos
    };
  }

  função renderReport() {
    var r = getReportData();
    var st = r.st;
    var html = '';
    html += '<div class="report-section"><h3>Período</h3>';
    html += '<p>De ' + fmtDate(r.range.from.toISOString()) + ' até ' + fmtDate(r.range.to.toISOString()) +
      ' (' + r.diasCount + ' dia(s)). Gerado em ' + fmtDateTime(new Date().toISOString()) + '.</p></div>';

    html += '<div class="report-section"><h3>Resumo de glicose</h3>';
    if (!st) {
      html += '<p>Sem registros de glicose no período.</p>';
    } else {
      html += '<div class="report-summary-grid">' +
        rsItem('Média', st.avg + ' mg/dL') +
        rsItem('Mínimo', st.min + ' mg/dL') +
        rsItem('Máximo', st.max + ' mg/dL') +
        rsItem('No alvo', st.inTargetPct + '% (' + st.count + ' precisão)') +
        rsItem('Hipoglicemias', st.hypo + ' (<' + state.settings.hypo + ')') +
        rsItem('Hiperglicemias', st.hyper + ' (>' + state.settings.hyper + ')') +
        '</div>';
      html += '<p>Faixa-alvo considerado: ' + state.settings.targetLow + '–' + state.settings.targetHigh + ' mg/dL.</p>';
    }
    html += '</div>';

    html += '<div class="report-section"><h3>Aderência à medicação</h3>';
    html += '<div class="report-summary-grid">' +
      rsItem('Doses previstas', r.planejadas) +
      rsItem('Doses tomadas', r.taken) +
      rsItem('Doses ignoradas', r.skipped) +
      rsItem('Aderência', r.planejado ? r.adherencePct + '%' : '—') +
      '</div>';
    if (!r.activeMeds.length) html += '<p>Nenhuma medicação com horário cadastrado.</p>';
    html += '</div>';

    html += '<div class="report-section"><h3>Carboidratos</h3>';
    html += '<div class="report-summary-grid">' +
      rsItem('Média diária', r.avgCarbs.toFixed(1) + ' g') +
      rsItem('Refeições registradas', r.refeições.length) +
      rsItem('Total sem período', r.totalCarbs.toFixed(1) + ' g') +
      '</div></div>';

    html += '<div class="report-section"><h3>Tabela de registros de glicose</h3>';
    if (!r.glucoses.length) {
      html += '<p>Sem registros.</p>';
    } else {
      html += '<table class="report-table"><thead><tr><th>Data/hora</th><th>Valor (mg/dL)</th><th>Momento</th><th>Nota</th><th>Classificação</th></tr></thead><tbody>';
      r.glicoses.forEach(function (g) {
        var cls = g.value < state.settings.hypo ? 'Hipo' : (g.value > state.settings.hyper ? 'Hiper' : 'Sem alvo');
        html += '<tr><td>' + fmtDateTime(g.ts) + '</td><td>' + g.value + '</td><td>' + (TAG_LABELS[g.tag] || '—') +
          '</td><td>' + escapeHtml(g.note || '') + '</td><td>' + cls + '</td></tr>';
      });
      html += '</tbody></table>';
    }
    html += '</div>';

    $('#report-content').innerHTML = html;
  }
  função rsItem(rótulo, valor) {
    retornar '<div class="report-summary-item"><div class="rs-label">' + label + '</div><div class="rs-value">' + value + '</div></div>';
  }

  // ===========================================================
  //GERADOR DE PDF NATIVO (100% OFFLINE) + WHATSAPP
  // ===========================================================
  função toWinAnsiByteStr(str) {
    var s = String(str || '').replace(/[–—]/g, '-').replace(/[•·]/g, '-');
    var out = '';
    para (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      se (código === 0x20AC) código = 0x80;
      senão se (código > 255) código = 63; // '?'
      var ch = String.fromCharCode(code);
      se (ch === '\\' || ch === '(' || ch === ')') saída += '\\' + ch;
      senão se (código >= 32) saída += ch;
    }
    retornar;
  }

  função buildReportPdfBlob() {
    var r = getReportData();
    var st = r.st;
    var páginas = [];
    var cur = [];
    var y = 795;

    função novaPágina() {
      if (cur.length) pages.push(cur);
      cur = [];
      y = 795;
    }
    função ensureSpace(need) {
      se (y - necessidade < 50) novaPágina();
    }
    função adicionarTexto(txt, x, tamanho, negrito, corRgb) {
      var fonte = negrito? '/F2' : '/F1';
      var rgb = corRgb || '0,06 0,09 0,16';
      cur.push(rgb + ' rg\n' + font + ' ' + size + ' Tf\n1 0 0 1 ' + x + ' ' + y + ' Tm\n(' + toWinAnsiByteStr(txt) + ') Tj');
    }
    função addLine() {
      cur.push('0.80 0.85 0.88 RG\n0.6 w\n40 ' + y + ' m\n555 ' + y + ' l\nS');
    }

    // Cabeçalho
    addText('GlicDiário - Relatório de Acompanhamento', 40, 16, true, '0,05 0,58 0,53');
    y == 18;
    addText('Período: ' + fmtDate(r.range.from.toISOString()) + ' até ' + fmtDate(r.range.to.toISOString()) +
      ' (' + r.diasCount + ' dias) | Gerado em: ' + fmtDateTime(new Date().toISOString()), 40, 9.5, false, '0.39 0.45 0.55');
    y == 10;
    addLine();
    y == 18;

    // Resumo de glicose
    addText('1. Resumo de Glicose', 40, 12, true, '0,06 0,46 0,43');
    y == 16;
    if (!st) {
      addText('Sem registros de glicose no período selecionado.', 40, 10, false);
      y == 16;
    } else {
      addText('Média: ' + st.avg + ' mg/dL | Mínimo: ' + st.min + ' mg/dL | Máximo: ' + st.max + ' mg/dL', 40, 10, true);
      y == 15;
      addText('No alvo (' + state.settings.targetLow + '-' + state.settings.targetHigh + ' mg/dL): ' + st.inTargetPct + '% (' + st.count + ' medir)', 40, 10, false);
      y == 15;
      addText('Hipoglicemias (<' + state.settings.hypo + ' mg/dL): ' + st.hypo + ' | Hiperglicemias (>' + state.settings.hyper + ' mg/dL): ' + st.hyper, 40, 10, false);
      y == 18;
    }

    // Medite & Carboidratos
    addText('2. Medicamentos e Carboidratos', 40, 12, true, '0,06 0,46 0,43');
    y == 16;
    addText('Doses previstas: ' + r.planned + ' | Tomadas: ' + r.taken + ' | Ignoradas: ' + r.skipped +
      ' | Aderência: ' + (r.planned ? r.adherencePct + '%' : '-'), 40, 10, false);
    y == 15;
    addText('Carboidratos - Média diária: ' + r.avgCarbs.toFixed(1) + ' g | Refeições: ' + r.refeições.length +
      ' | Total: ' + r.totalCarbs.toFixed(1) + ' g', 40, 10, false);
    y == 18;

    // Tabela de registros
    addText('3. Tabela de Registros de Glicose (' + r.glicoses.length + ')', 40, 12, true, '0,06 0,46 0,43');
    y == 16;
    if (!r.glucoses.length) {
      addText('Nenhum registro encontrado neste período.', 40, 10, false);
    } else {
      // Cabeçalho da V
      addText('Dados/Hora', 40, 9,5, true);
      adicionarTexto('Valor', 155, 9.5, verdadeiro);
      addText('Momento', 235, 9,5, verdadeiro);
      adicionarTexto('Status', 340, 9.5, verdadeiro);
      addText('Observação', 420, 9.5, true);
      y == 6;
      addLine();
      y == 13;

      r.glicoses.forEach(function (g) {
        ensureSpace(16);
        var cls = g.value < state.settings.hypo ? 'Hipo' : (g.value > state.settings.hyper ? 'Hiper' : 'Sem alvo');
        var valColor = g.value < state.settings.hypo ? '0.86 0.15 0.15' : (g.value > state.settings.hyper ? '0.92 0.35 0.05' : '0.09 0.64 0.29');
        var noteShort = (g.note || '-').slice(0, 26);

        adicionarTexto(fmtDateTime(g.ts), 40, 9, falso);
        adicionarTexto(g.value + ' mg/dL', 155, 9, true, valColor);
        addText(TAG_LABELS[g.tag] || '-', 235, 9, false);
        adicionarTexto(cls, 340, 9, verdadeiro, valColor);
        adicionarTexto(notaCurta, 420, 9, falso);
        y == 14;
      });
    }

    if (cur.length) pages.push(cur);

    // Monta estrutura binária PDF 1.4
    var objetos = [];
    var pageCount = pages.length;
    var fonte1Id = 3 + contagem de páginas * 2;
    var font2Id = font1Id + 1;

    objetos[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    var crianças = [];
    para (var p = 0; p < pageCount; p++) {
      var pageObjId = 3 + p * 2;
      var contentObjId = pageObjId + 1;
      kids.push(pageObjId + ' 0 R');
      var streamText = 'BT\n' + pages[p].join('\n') + '\nET';
      objetos[pageObjId] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ' +
        font1Id + ' 0 R /F2 ' + font2Id + ' 0 R >> >> /Contents ' + contentObjId + ' 0 R >>';
      objects[contentObjId] = '<< /Comprimento ' + streamText.length + ' >>\nstream\n' + streamText + '\nendstream';
    }
    objetos[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + pageCount + ' >>';
    objetos[font1Id] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objetos[font2Id] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';

    var pdfStr = '%PDF-1.4\n';
    var offsets = [0];
    para (var id = 1; id < objects.length; id++) {
      offsets[id] = pdfStr.length;
      pdfStr += id + ' 0 obj\n' + objects[id] + '\nendobj\n';
    }
    var xrefPos = pdfStr.length;
    pdfStr += 'xref\n0 ' + objects.length + '\n';
    pdfStr += '0000000000 65535 f \n';
    para (var j = 1; j < objects.length; j++) {
      var off = String(offsets[j]);
      enquanto (off.length < 10) off = '0' + off;
      pdfStr += off + ' 00000 n \n';
    }
    pdfStr += 'trailer\n<< /Size ' + objects.length + ' /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF';

    var bytes = new Uint8Array(pdfStr.length);
    para (var b = 0; b < pdfStr.length; b++) {
      bytes[b] = pdfStr.charCodeAt(b) & 0xff;
    }
    retornar novo Blob([bytes], { tipo: 'application/pdf' });
  }

  função buildWhatsappSummaryText() {
    var r = getReportData();
    var st = r.st;
    var linhas = [];
    lines.push('*Relatório GlicDiário*');
    lines.push('Período: ' + fmtDate(r.range.from.toISOString()) + ' a ' + fmtDate(r.range.to.toISOString()));
    linhas.push('');
    if (st) {
      lines.push('*Resumo de Glicose:*');
      linhas.push('• Média: ' + st.avg + ' mg/dL');
      linhas.push('• Mín / Máx: ' + st.min + ' / ' + st.max + ' mg/dL');
      linhas.push('• Sem alvo: ' + st.inTargetPct + '% (' + st.count + ' precisão)');
      linhas.push('• Hipo: ' + st.hipo + ' | Hiper: ' + st.hiper);
    } else {
      linhas.push('Sem registros de glicose no período.');
    }
    linhas.push('');
    lines.push('*Medicação:* ' + r.taken + '/' + r.planned + ' doses (' + (r.planned ? r.adherencePct + '%' : '—') + ')');
    linhas.push('*Carboidratos:* média ' + r.avgCarbs.toFixed(1) + ' g/dia');
    if (r.glucoses.length) {
      linhas.push('');
      lines.push('*Registros:*');
      r.glucoses.slice(-30).forEach(function (g) {
        var tagTxt = g.tag? ' (' + TAG_LABELS[g.tag] + ')' : '';
        linhas.push('- ' + fmtDateTime(g.ts) + ': *' + g.value + ' mg/dL*' + tagTxt);
      });
    }
    return lines.join('\n');
  }

  função triggerBlobDownload(blob, nome_do_arquivo) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = nome do arquivo;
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

  $('#btn-pdf-share').addEventListener('click', function () {
    var blob = buildReportPdfBlob();
    var filename = 'relatorio-glicdiario-' + new Date().toISOString().slice(0, 10) + '.pdf';
    tente {
      var file = new File([blob], filename, { type: 'application/pdf' });
      if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({
          título: 'Relatório GlicDiário',
          texto: 'Relatório de glicemia - GlicDiário',
          arquivos: [arquivo]
        }).catch(function () {});
        retornar;
      }
    } catch (e) {}
    // Fallback se o WebView bloquear compartilhamento de arquivo
    triggerBlobDownload(blob, filename);
    brinde('PDF baixado! Se não abrir o menu, use o botão WhatsApp abaixo.');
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
    var waUrl = 'https://api.whatsapp.com/send?text=' + encodeURIComponent(txt);
    window.location.href = waUrl;
  });

  $('#btn-pdf-print').addEventListener('click', function () {
    $('#pdf-modal').classList.add('hidden');
    renderReport();
    setTimeout(function () { window.print(); }, 150);
  });

  // ===========================================================
  // BACKUP EXPORTAR/IMPORTAR (MODAL COM COPIAR, COLAR E ARQUIVO)
  // ===========================================================
  função buildBackupJsonString() {
    var dados = {
      app: 'GlicDiário', versão: 1, exportadoEm: new Date().toISOString(),
      glicose: estado.glicose, medicamentos: estado.medicamentos, doses: estado.doses, refeições: estado.refeições, configurações: estado.configurações
    };
    retornar JSON.stringify(dados, null, 2);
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
      window.location.href = 'https://api.whatsapp.com/send?text=' + encodeURIComponent(txt);
    }
  });

  $('#btn-download-backup').addEventListener('click', function () {
    var txt = $('#backup-export-text').value;
    var blob = new Blob([txt], { type: 'application/json' });
    triggerBlobDownload(blob, 'glicdiario-backup-' + new Date().toISOString().slice(0, 10) + '.json');
    brinde('Tentando baixar backup .JSON...');
  });

  função processBackupJson(rawText) {
    var data;
    tente { dados = JSON.parse(texto bruto); } catch (erro) {
      brinde('Texto inválido: não é um backup JSON válido.');
      retornar;
    }
    if (!data || !Array.isArray(data.glucose) || !Array.isArray(data.meds)) {
      brinde('Este texto não parece ser um backup do GlicDiário.');
      retornar;
    }
    askConfirm('Restaurar este backup substituirá TODOS os dados atuais (' + data.glucose.length + ' registros de glicose). Continuar?', function () {
      estado.glicose = dados.glicose;
      state.meds = data.meds;
      estado.doses = Array.isArray(dados.doses) ? dados.doses : [];
      state.meals = Array.isArray(data.meals) ? data.meals : [];
      state.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings || {});
      saveAll();
      applySettingsToForm();
      $('#backup-import-modal').classList.add('hidden');
      brinde('Backup restaurado com sucesso!');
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
    if (!txt) { brinde('Cole o texto do backup antes de restaurar.'); retornar; }
    processBackupJson(txt);
  });

  $('#file-import').addEventListener('change', function (e) {
    var file = e.target.files[0];
    Se (!arquivo) retornar;
    var leitor = new FileReader();
    leitor.onload = função (ev) {
      var content = String(ev.target.result || '');
      $('#backup-import-text').value = conteúdo;
      processBackupJson(content);
    };
    leitor.readAsText(arquivo);
    e.target.value = '';
  });

  // ===========================================================
  // AJUSTES
  // ===========================================================
  função applySettingsToForm() {
    $('#set-target-low').value = state.settings.targetLow;
    $('#set-target-high').value = state.settings.targetHigh;
    $('#set-hypo').value = state.settings.hypo;
    $('#set-hyper').value = state.settings.hyper;
  }
  $('#btn-save-settings').addEventListener('click', function () {
    var tl = parseInt($('#set-target-low').valor, 10);
    var th = parseInt($('#set-target-high').value, 10);
    var hy = parseInt($('#set-hypo').value, 10);
    var he = parseInt($('#set-hyper').value, 10);
    if (isNaN(tl) || isNaN(th) || isNaN(hy) || isNaN(he) || tl >= th || hy >= ele) {
      brinde('Valores inválidos: o limite inferior deve ser menor que o superior.');
      retornar;
    }
    state.settings.targetLow = tl;
    state.settings.targetHigh = th;
    state.settings.hypo = hy;
    state.settings.hyper = ele;
    salvar(KEYS.settings, state.settings);
    toast('Ajusta salvamentos.');
    renderAll();
  });

  // ===========================================================
  // RENDERIZAR GERAL
  // ===========================================================
  função renderAll() {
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

  função setDefaultDateTime() {
    var now = toLocalInputValue(new Date());
    var glu = $('#glu-datetime'); if (glu && !glu.value) glu.value = now;
    var refeição = $('#refeição-datetime'); if (refeição && !refeição.valor) refeição.valor = agora;
  }

  $('#form-glucose').addEventListener('submit', addGlucose);
  $('#form-med').addEventListener('submit', addMed);
  $('#form-meal').addEventListener('submit', addMeal);

  var resizeTimer;
  janela.adicionarOuvinteDeEvento('redimensionar', função () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      drawChart('dash-chart', 7);
      drawChart('glu-chart', parseInt($('#glu-chart-period').value, 10));
    }, 150);
  });

  se ('serviceWorker' em navigator && location.protocol !== 'file:') {
    janela.adicionarOuvinteDeEvento('carregar', função () {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    });
  }

  // ===========================================================
  // IMPORTAÇÃO EM MASSA DE GLICOSE
  // ===========================================================
  var importador = { válido: [], erros: [], delimitador: '', headerSkipped: false, skipDup: 0 };

  função normalizeStr(s) {
    return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  função parseDelimited(texto, config) {
    var clean = String(text).replace(/^\uFEFF/, '');
    var rawLines = clean.split(/\r?\n/);
    var linhas = [];
    rawLines.forEach(function (ln, i) {
      if (ln.trim() !== '') lines.push({ n: i + 1, text: ln });
    });
    if (!lines.length) return { valid: [], errors: [], delimiter: '', headerSkipped: false };

    var first = lines[0].text;
    var counts = { '\t': (first.match(/\t/g) || []).length, ';': (first.match(/;/g) || []).length, ',': (first.match(/,/g) || []).length };
    var delimitador = '';
    var max = 0;
    Object.keys(counts).forEach(function (d) { if (counts[d] > max) { max = counts[d]; delimiter = d; } });
    função splitLine(ln) {
      se (!delimitador) retorne [ln];
      return ln.split(delimiter).map(function (c) { return c.trim(); });
    }

    var válido = [], erros = [], headerSkipped = false;
    var start = 0;
    var firstCells = splitLine(linhas[0].texto);
    var firstTry = config.extract(firstCells);
    se (!primeiraTentativa || !primeiraTentativa.ok) {
      headerSkipped = true;
      início = 1;
    }
    para (var i = início; i < linhas.comprimento; i++) {
      var ln = linhas[i];
      var células = splitLine(ln.text);
      var res = config.extract(cells);
      se (!res || !res.ok) {
        errors.push({ line: ln.n, snippet: ln.text.slice(0, 80), reason: (res && res.reason) || 'linha inválida' });
      } else {
        valid.push({ line: ln.n, data: res.data, value: res.value, tag: res.tag || '' });
      }
    }
    retornar { válido: válido, erros: erros, delimitador: delimitador, cabeçalhoIgnorado: cabeçalhoIgnorado };
  }

  var GLUCOSE_CONFIG = {
    extrair: função (células) {
      var data = null, horaCellIdx = -1;
      var reBR = /(\d{2})\/(\d{2})\/(\d{4})/;
      var reISO = /(\d{4})-(\d{2})-(\d{2})/;
      var reTime = /(\d{1,2}):(\d{2})/;
      var dataCellIdx = -1;
      para (var i = 0; i < cells.length; i++) {
        var c = células[i];
        var m = c.match(reBR) || c.match(reISO);
        if (m) {
          var isBR = /\//.test(m[0]);
          var dia = isBR ? parseInt(m[1], 10) : parseInt(m[3], 10);
          var mês = éBR ? parseInt(m[2], 10) : parseInt(m[2], 10);
          var ano = isBR ? parseInt(m[3], 10): parseInt(m[1], 10);
          var hh = 0, mm = 0;
          var mt = c.match(reTime);
          se (mt) { hh = parseInt(mt[1], 10); mm = parseInt(mt[2], 10); horaCellIdx = i; }
          se (ano >= 1900 && ano <= 2100 && mês >= 1 && mês <= 12 && dia >= 1 && dia <= 31 &&
              hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
            dados = novo Date(ano, mês - 1, dia, hh, mm, 0, 0);
            dataCellIdx = i;
            quebra;
          }
        }
      }
      se (dados && horaCellIdx === -1) {
        para (var j = 0; j < cells.length; j++) {
          se (j === dataCellIdx) continue;
          var mt2 = cells[j].match(/^\s*(\d{1,2}):(\d{2})\s*$/);
          if (mt2) {
            var h2 = parseInt(mt2[1], 10), m2 = parseInt(mt2[2], 10);
            se (h2 >= 0 && h2 <= 23 && m2 >= 0 && m2 <= 59) {
              dados.setHoras(h2, m2, 0, 0);
              horaCellIdx = j;
              quebra;
            }
          }
        }
      }
      if (!data) return { ok: false, reason: 'dados inválidos ou não encontrados' };

      var valor = nulo;
      para (var k = 0; k < cells.length; k++) {
        se (k === dataCellIdx || k === horaCellIdx) continue;
        var raw = células[k];
        var cleaned = normalizeStr(raw)
          .replace(/mg\/?dl?/g, '')
          .replace(/g\/l/g, '')
          .replace(/,/g, '.')
          .replace(/[^\d.]/g, '')
          .trim();
        if (cleaned === '' || (cleaned.match(/\./g) || []).length > 1) continue;
        var num = parseFloat(limpo);
        if (!isNaN(num) && num >= 20 && num <= 600) { valor = num; quebrar; }
      }
      if (valor === null) return { ok: false, motivo: 'valor de glicose não encontrado' };

      var tag = '';
      var keywordMap = [
        {chaves: ['jejum'], tag: 'jejum' },
        {keys: ['pré-refeicao', 'pré refeicao', 'pré', 'antes de comer', 'antes da refeicao', 'antes refeicao'], tag: 'pré' },
        {keys: ['pos-refeicao', 'pos refeicao', 'pos', 'depois de comer', 'apos refeicao', 'apos comer', 'apos a refeicao'], tag: 'pos' },
        {keys: ['antes de dormir', 'dormir', 'deitar', 'sono', 'antes deitar'], tag: 'dormir' },
        { chaves: ['noturno', 'noturna', 'madrugada'], tag: 'noturna' },
        { chaves: ['atividade', 'exercício', 'caminhada', 'academia', 'esporte'], tag: 'atividade' }
      ];
      externo: para (var t = 0; t < células.comprimento; t++) {
        se (t === dataCellIdx || t === horaCellIdx) continue;
        var norm = normalizeStr(cells[t]);
        para (var km = 0; km < keywordMap.length; km++) {
          para (var kw = 0; kw < keywordMap[km].keys.length; kw++) {
            if (norm.indexOf(keywordMap[km].keys[kw]) !== -1) { tag = keywordMap[km].tag; break outer; }
          }
        }
      }

      return { ok: true, data: data, value: Math.round(value), tag: tag };
    }
  };

  função openImportModal() {
    importador = { válido: [], erros: [], delimitador: '', cabeçalhoIgnorado: falso, duplicadoIgnorado: 0 };
    $('#import-paste').value = '';
    $('#import-file-input').value = '';
    $('#import-file-label').textContent = 'Toque para escolher um arquivo .csv ou .txt';
    $('#import-skip-dup').checked = true;
    showImportStep('source');
    $('#import-modal').classList.remove('hidden');
  }
  function closeImportModal() { $('#import-modal').classList.add('hidden'); }
  função showImportStep(step) {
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

  função analyzeImportText(texto) {
    var res = parseDelimited(text, GLUCOSE_CONFIG);
    importer.valid = res.valid;
    importer.errors = res.errors;
    importer.delimiter = res.delimiter;
    importer.headerSkipped = res.headerSkipped;
    renderImportPreview();
    showImportStep('preview');
  }

  função dupKeyOf(dados, valor) {
    var d = new Date(dados);
    d.setSeconds(0, 0);
    retornar d.toISOString() + '|' + valor;
  }

  função countImportable() {
    if (!$('#import-skip-dup').checked) return { n: importer.valid.length, skipped: 0 };
    var existente = {};
    estado.glicose.forEach(function (g) { existing[dupKeyOf(g.ts, g.value)] = true; });
    var visto = {}, n = 0, ignorado = 0;
    importer.valid.forEach(function (v) {
      var chave = dupKeyOf(v.dados, v.valor);
      se (existindo[chave] || visto[chave]) { ignorado++; retornar; }
      visto[chave] = verdadeiro; n++;
    });
    retornar { n: n, ignorado: ignorado };
  }

  função renderImportPreview() {
    var delimiterName = { '\t': 'Tab', ';': 'ponto-e-vírgula', ',': 'vírgula', '': 'coluna única' }[importador.delimitador] || importador.delimitador;
    var cnt = countImportable();
    var sum = '<span class="ok">' + importer.valid.length + ' linhas válidas</span> · ' +
      '<span class="err">' + importer.errors.length + ' linhas com erro</span>' +
      ' · delimitador: ' + delimitadorNome +
      (importador.headerSkipped ? ' cabeçalho ignorado' : '');
    se ($('#import-skip-dup').checked && cnt.skipped > 0) {
      sum += ' · <span class="err">' + cnt.skipped + 'duplicada(s)serão puladas</span>';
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
    if (!txt || !txt.trim()) { brinde('Cole o texto antes de analisar.'); retornar; }
    analyzeImportText(txt);
  });
  $('#import-file-input').addEventListener('change', function (e) {
    var file = e.target.files[0];
    Se (!arquivo) retornar;
    $('#import-file-label').textContent = 'Arquivo: ' + file.name + ' (lendo...)';
    var leitor = new FileReader();
    leitor.onload = função (ev) {
      $('#import-file-label').textContent = 'Arquivo: ' + file.name;
      analyzeImportText(String(ev.target.result || ''));
    };
    leitor.onerror = function() { brinde('Erro ao ler o arquivo.'); };
    leitor.readAsText(arquivo);
  });
  $('#btn-import-glucose').addEventListener('click', openImportModal);
  $('#import-close').addEventListener('click', closeImportModal);
  $('#import-cancel').addEventListener('click', closeImportModal);
  $('#import-back').addEventListener('click', function () { showImportStep('source'); });
  $('#import-modal').addEventListener('click', function (e) {
    se (e.target === $('#import-modal')) fecheImportModal();
  });

  $('#import-confirm').addEventListener('click', function () {
    var skipDup = $('#import-skip-dup').checked;
    var existente = {};
    se (skipDup) estado.glicose.forEach(function (g) { existing[dupKeyOf(g.ts, g.value)] = true; });
    var visto = {}, adicionado = 0, ignorado = 0;
    importer.valid.forEach(function (v) {
      var chave = dupKeyOf(v.dados, v.valor);
      if (skipDup && (existing[key] || seen[key])) { skipped++; return; }
      visto[chave] = verdadeiro;
      state.glucose.push({ id: uid(), ts: v.data.toISOString(), value: v.value, tag: v.tag, note: '' });
      adicionado++;
    });
    salvar(KEYS.glicose, estado.glicose);
    closeImportModal();
    var msg = adicionado + ' registro(s) de glicose importado(s).';
    se (pulado > 0) msg ​​+= ' ' + pulado + ' duplicada(s) pulada(s).';
    toast(msg);
    renderAll();
  });

  // ===========================================================
  // CARDÁPIO SEMANAL
  // ===========================================================
  var MENU_KEY = LS_PREFIX + 'cardapioSemanal';
  var MENU_DAYS = [
    { chave: 'segunda', rótulo: 'Segunda-feira' },
    { key: 'terca', label: 'Terça-feira' },
    { chave: 'quarta', rótulo: 'Quarta-feira' },
    { chave: 'quinta', etiqueta: 'Quinta-feira' },
    { chave: 'sexta', rótulo: 'Sexta-feira' },
    {chave: 'sabado', rótulo: 'Sábado' },
    { key: 'domingo', label: 'Domingo' }
  ];
  var MENU_PATTERNS = [
    { chave: 'segunda', longa: /\bsegunda(?:-feira)?\b/i, curta: /(^|\n)\s*seg([\s:.,;-]|$)/i },
    { chave: 'terca', longo: /\bter[çc]a(?:-feira)?\b/i, curto: /(^|\n)\s*ter([\s:.,;-]|$)/i },
    { chave: 'quarta', longo: /\bquarta(?:-feira)?\b/i, curto: /(^|\n)\s*qua([\s:.,;-]|$)/i },
    { chave: 'quinta', longa: /\bquinta(?:-feira)?\b/i, curta: /(^|\n)\s*qui([\s:.,;-]|$)/i },
    { chave: 'sexta', longo: /\bsexta(?:-feira)?\b/i, curto: /(^|\n)\s*sex([\s:.,;-]|$)/i },
    { chave: 'sabado', longa: /\bs[áa]bado\b/i, curta: /(^|\n)\s*sab([\s:.,;-]|$)/i },
    { key: 'domingo', long: /\bdomingo\b/i, short: /(^|\n)\s*dom([\s:.,;-]|$)/i }
  ];

  função parseMenuWeek(texto) {
    var raw = String(texto || '');
    var hits = [];
    MENU_PATTERNS.forEach(function (p) {
      var m1 = raw.match(p.long);
      var m2 = raw.match(p.short);
      var idx = -1;
      se (m1) idx = m1.index;
      se (m2 && (idx === -1 || m2.index < idx)) idx = m2.index;
      if (idx !== -1) hits.push({ key: p.key, index: idx });
    });
    hits.sort(function (a, b) { return a.index - b.index; });
    var resultado = {};
    MENU_DAYS.forEach(function (d) { result[d.key] = ''; });
    para (var i = 0; i < hits.length; i++) {
      var start = hits[i].index;
      var end = (i + 1 < hits.length) ? hits[i + 1].index : raw.length;
      var segment = raw.slice(start, end);
      segmento = segmento.replace(/^[^\n:]*[:]?\s*/, '').trim();
      result[hits[i].key] = segment;
    }
    retornar resultado;
  }

  function loadMenu() { state.menuWeek = load(MENU_KEY, null); }
  function saveMenu() { save(MENU_KEY, state.menuWeek); }

  função renderMenu() {
    var box = $('#menu-week-list');
    var empty = $('#menu-empty');
    var btnClear = $('#btn-menu-clear');
    if (!state.menuWeek) {
      box.innerHTML = '';
      empty.classList.remove('hidden');
      btnClear.classList.add('hidden');
      retornar;
    }
    empty.classList.add('hidden');
    btnClear.classList.remove('hidden');
    box.innerHTML = '';
    MENU_DAYS.forEach(function (d) {
      var text = (state.menuWeek && state.menuWeek[d.key]) || '';
      var card = document.createElement('div');
      card.className = 'menu-day-card';
      var emblema = texto? (text.length + 'caracteres') : 'sem cardápio';
      card.innerHTML =
        '<button type="button" class="menu-day-header" data-menu-day="' + d.key + '" aria-expanded="false">' +
          '<span>' + d.label + '</span>' +
          '<span class="menu-day-badge">' + badge + ' · toque para abrir</span>' +
        '</button>' +
        '<div class="menu-day-body ' + (text ? '' : 'vazio') + '" style="display:none">' +
          (text ? escapeHtml(text) : 'Sem cardápio para este dia.') +
        '</div>';
      box.appendChild(card);
    });
    var firstWithContent = MENU_DAYS.find(function (d) { return state.menuWeek[d.key]; });
    se (primeiroComConteúdo) alternarMenuDia(primeiroComConteúdo.chave, verdadeiro);
    $all('.menu-day-header', box).forEach(function (btn) {
      btn.addEventListener('click', function () { toggleMenuDay(btn.dataset.menuDay); });
    });
  }
  função toggleMenuDay(key, forceOpen) {
    var header = document.querySelector('.menu-day-header[data-menu-day="' + key + '"]');
    var body = header ? header.nextElementSibling : null;
    Se (!body) retornar;
    var open = (typeof forceOpen === 'boolean') ? forceOpen : (body.style.display === 'none');
    body.style.display = aberto ? 'bloco' : 'nenhum';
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
    if (!txt || !txt.trim()) { brinde('Cole o texto do cardápio antes de importar.'); retornar; }
    state.menuWeek = parseMenuWeek(txt);
    saveMenu();
    $('#menu-modal').classList.add('hidden');
    renderMenu();
    toast('Cardápio semanal importado.');
  });
  $('#btn-menu-clear').addEventListener('click', function () {
    askConfirm('Apagar o cardápio semanal?', function () {
      state.menuWeek = null;
      tente { localStorage.removeItem(MENU_KEY); } catch (e) {}
      renderMenu();
      toast('Cardápio removido.');
    });
  });

  // ===========================================================
  // RESET / APAGAR TODOS OS DADOS
  // ===========================================================
  função openResetModal() {
    $('#reset-step-1').classList.add('active');
    $('#reset-step-2').classList.remove('active');
    $('#reset-type').value = '';
    $('#reset-final').disabled = true;
    $('#reset-modal').classList.remove('hidden');
  }
  função closeResetModal() {
    $('#reset-modal').classList.add('hidden');
    $('#reset-step-1').classList.add('active');
    $('#reset-step-2').classList.remove('active');
  }
  $('#btn-reset').addEventListener('click', openResetModal);
  $('#reset-close').addEventListener('click', closeResetModal);
  $('#reset-cancel-1').addEventListener('click', closeResetModal);
  $('#reset-cancel-2').addEventListener('click', closeResetModal);
  $('#reset-modal').addEventListener('click', function (e) {
    se (e.target === $('#reset-modal')) fecheResetModal();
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
    tente {
      var toRemove = [];
      para (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        se (k && k.indexOf(LS_PREFIX) === 0) toRemove.push(k);
      }
      toRemove.forEach(function (k) { localStorage.removeItem(k); });
    } catch (e) {}
    brinde('Todos os dados foram apagados.');
    setTimeout(function () { location.reload(); }, 400);
  });

  // ---------- Inicialização ----------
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
