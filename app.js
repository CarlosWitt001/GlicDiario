/* ============================================================
   GlicDiário - app.js
   100% local (localStorage), offline, tema claro/escuro,
   métricas e gráficos 3D, cálculo automático de calorias,
   proteínas e carboidratos por gramagem, PDF nativo e WhatsApp.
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
  var DOSE_STATUS_LABELS = { taken: 'Tomada', skipped: 'Ignorada', pending: 'Pendente' }; function escHtml(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})} function cleanId(v){var s=String(v==null?'':v);if(/^[A-Za-z0-9_-]{1,80}$/.test(s))return s;var h=0;for(var i=0;i<s.length;i++)h=((h<<5)-h+s.charCodeAt(i))|0;return 'id'+Math.abs(h).toString(36)+s.length} function cleanDate(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v))?v:''} function cleanText(v,max){return typeof v==='string'?v.replace(/[<>]/g,'').slice(0,max||200):''} function cleanNum(v){var n=parseFloat(String(v==null?'':v).replace(',','.'));return isFinite(n)?n:''} function sanitizeRecord(r){if(!r||typeof r!=='object')return r;var y=Object.assign({},r);y.id=cleanId(y.id);['value','carbs','totalCarbs','calories','protein','grams','qty','quantity','weight'].forEach(function(f){if(f in y)y[f]=cleanNum(y[f])});['date','startDate'].forEach(function(f){if(f in y)y[f]=cleanDate(y[f])});['time','scheduledTime'].forEach(function(f){if(f in y)y[f]=validTime(y[f])});['name','note','type','tag','moment','mealType','status','unit'].forEach(function(f){if(f in y)y[f]=cleanText(y[f],200)});if(Array.isArray(y.items))y.items=y.items.slice(0,100).map(function(it){if(!it||typeof it!=='object')return it;var z=Object.assign({},it);['name','food','label'].forEach(function(f){if(f in z)z[f]=cleanText(z[f],200)});['carbs','calories','protein','grams','qty','quantity','weight'].forEach(function(f){if(f in z)z[f]=cleanNum(z[f])});return z});return y} function sanitizeSettings(s){var out=Object.assign({},DEFAULT_SETTINGS);if(s&&typeof s==='object')Object.keys(DEFAULT_SETTINGS).forEach(function(k){if(k in s)out[k]=typeof DEFAULT_SETTINGS[k]==='number'?(cleanNum(s[k])==='' ? DEFAULT_SETTINGS[k] : cleanNum(s[k])):typeof DEFAULT_SETTINGS[k]==='boolean'?!!s[k]:cleanText(s[k],100)});return out} function validTime(v){return typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?v:''} function cleanDose(v){var n=parseFloat(String(v==null?'':v).replace(',','.'));return isFinite(n)?n:''} function cleanUnit(v){return ['mg','g','ml','UI','un','cp','comp','gotas','mcg','%'].indexOf(v)>=0?v:''} function sanitizeMed(m){if(!m||typeof m!=='object')return m;var y=Object.assign({},m);y.id=cleanId(y.id);y.name=cleanText(y.name,200);y.type=MED_TYPE_LABELS[y.type]?y.type:'oral';y.startDate=cleanDate(y.startDate);y.active=y.active!==false;y.dose=cleanDose(y.dose);y.unit=cleanUnit(y.unit);if(Array.isArray(y.times))y.times=y.times.map(validTime).filter(Boolean);else if(y.times!=null)y.times=[];if('scheduledTime' in y)y.scheduledTime=validTime(y.scheduledTime);return y} function sanitizeDose(d){if(!d||typeof d!=='object')return d;var y=Object.assign({},d);y.id=cleanId(y.id);if('medId' in y)y.medId=cleanId(y.medId);if('dose' in y)y.dose=cleanDose(y.dose);if('unit' in y)y.unit=cleanUnit(y.unit);if('scheduledTime' in y)y.scheduledTime=validTime(y.scheduledTime);if(Array.isArray(y.times))y.times=y.times.map(validTime).filter(Boolean);return y}

  // ============================================================
  //  TABELA NUTRICIONAL EMBUTIDA (por 100g ou 100ml + peso unitário)
  // ============================================================
  var FOOD_DB = [
    // Proteínas animais & ovos
    { keys: ['peito de frango', 'frango grelhado', 'frango desfiado', 'file de frango', 'frango'], kcal: 159, prot: 32.0, carb: 0.0, unitG: 120 },
    { keys: ['coxa de frango', 'sobrecoxa'], kcal: 215, prot: 26.0, carb: 0.0, unitG: 100 },
    { keys: ['patinho', 'carne moida', 'carne bovina', 'carne grelhada', 'bife', 'alcatra', 'coxao mole', 'musculo', 'carne'], kcal: 219, prot: 31.9, carb: 0.0, unitG: 120 },
    { keys: ['lombo suino', 'porco', 'bisteca'], kcal: 210, prot: 27.0, carb: 0.0, unitG: 120 },
    { keys: ['tilapia', 'peixe', 'salmao', 'merluza', 'atum', 'sardinha'], kcal: 145, prot: 26.0, carb: 0.0, unitG: 120 },
    { keys: ['ovo cozido', 'ovo mexido', 'ovo frito', 'ovos', 'ovo', 'omelete'], kcal: 146, prot: 13.3, carb: 0.6, unitG: 50 },
    { keys: ['clara de ovo', 'claras'], kcal: 52, prot: 11.0, carb: 0.7, unitG: 35 },
    { keys: ['whey protein', 'whey'], kcal: 380, prot: 80.0, carb: 6.0, unitG: 30 },

    // Laticínios & queijos
    { keys: ['leite desnatado'], kcal: 35, prot: 3.4, carb: 4.9, unitG: 200 },
    { keys: ['leite semidesnatado'], kcal: 47, prot: 3.3, carb: 4.8, unitG: 200 },
    { keys: ['leite integral', 'leite'], kcal: 61, prot: 3.2, carb: 4.7, unitG: 200 },
    { keys: ['iogurte natural desnatado', 'iogurte desnatado'], kcal: 41, prot: 4.1, carb: 5.5, unitG: 170 },
    { keys: ['iogurte natural', 'iogurte grego', 'iogurte'], kcal: 61, prot: 4.5, carb: 5.0, unitG: 170 },
    { keys: ['queijo minas frescal', 'queijo minas', 'ricota', 'cottage'], kcal: 165, prot: 14.0, carb: 3.0, unitG: 30 },
    { keys: ['queijo mussarela', 'mussarela', 'queijo prato', 'queijo'], kcal: 330, prot: 22.6, carb: 3.0, unitG: 20 },
    { keys: ['requeijao light'], kcal: 180, prot: 9.0, carb: 3.5, unitG: 30 },
    { keys: ['requeijao'], kcal: 257, prot: 9.6, carb: 2.4, unitG: 30 },

    // Cereais, farinhas, raízes & pães
    { keys: ['arroz integral'], kcal: 124, prot: 2.6, carb: 25.8, unitG: 100 },
    { keys: ['arroz branco', 'arroz'], kcal: 128, prot: 2.5, carb: 28.1, unitG: 100 },
    { keys: ['feijao preto', 'feijao carioca', 'feijao'], kcal: 76, prot: 4.8, carb: 13.6, unitG: 80 },
    { keys: ['lentilha', 'grao de bico'], kcal: 93, prot: 6.3, carb: 16.3, unitG: 80 },
    { keys: ['farinha de aveia', 'aveia em flocos', 'farelo de aveia', 'aveia'], kcal: 394, prot: 13.9, carb: 66.6, unitG: 30 },
    { keys: ['goma de tapioca', 'tapioca'], kcal: 240, prot: 0.2, carb: 60.0, unitG: 50 },
    { keys: ['flocao de milho', 'flocao', 'cuscuz'], kcal: 355, prot: 7.5, carb: 78.0, unitG: 50 },
    { keys: ['pao integral'], kcal: 253, prot: 9.4, carb: 49.9, unitG: 25 },
    { keys: ['pao frances', 'pao de forma', 'pao'], kcal: 289, prot: 8.0, carb: 58.6, unitG: 50 },
    { keys: ['macarrao integral', 'macarrao', 'massa'], kcal: 125, prot: 4.5, carb: 25.0, unitG: 100 },
    { keys: ['batata doce'], kcal: 77, prot: 0.6, carb: 18.4, unitG: 100 },
    { keys: ['batata inglesa', 'pure de batata', 'batata'], kcal: 52, prot: 1.2, carb: 11.9, unitG: 100 },
    { keys: ['mandioca', 'aipim', 'macaxeira'], kcal: 125, prot: 0.6, carb: 30.1, unitG: 100 },

    // Legumes, verduras & saladas
    { keys: ['brocolis'], kcal: 25, prot: 2.1, carb: 4.4, unitG: 80 },
    { keys: ['abobrinha'], kcal: 15, prot: 1.1, carb: 3.0, unitG: 80 },
    { keys: ['cenoura'], kcal: 30, prot: 0.8, carb: 6.7, unitG: 60 },
    { keys: ['tomate cereja', 'tomate'], kcal: 15, prot: 1.1, carb: 3.1, unitG: 50 },
    { keys: ['alface', 'rucula', 'folhas', 'salada verde', 'salada'], kcal: 14, prot: 1.3, carb: 2.4, unitG: 50 },
    { keys: ['couve-flor', 'couve flor', 'couve', 'repolho', 'espinafre'], kcal: 22, prot: 1.9, carb: 4.2, unitG: 60 },
    { keys: ['chuchu', 'pepino', 'vagem', 'berinjela', 'pimentao'], kcal: 19, prot: 0.9, carb: 4.3, unitG: 70 },
    { keys: ['abobora', 'cabotia'], kcal: 48, prot: 1.4, carb: 10.8, unitG: 80 },

    // Frutas
    { keys: ['banana prata', 'banana nanica', 'banana'], kcal: 98, prot: 1.3, carb: 26.0, unitG: 70 },
    { keys: ['maca'], kcal: 56, prot: 0.3, carb: 15.2, unitG: 130 },
    { keys: ['mamao papaia', 'mamao'], kcal: 40, prot: 0.5, carb: 10.4, unitG: 140 },
    { keys: ['laranja', 'mexerica', 'bergamota'], kcal: 46, prot: 0.9, carb: 11.5, unitG: 140 },
    { keys: ['morango', 'morangos'], kcal: 30, prot: 0.9, carb: 6.8, unitG: 100 },
    { keys: ['melancia', 'melao'], kcal: 33, prot: 0.9, carb: 8.1, unitG: 150 },
    { keys: ['abacate'], kcal: 96, prot: 1.2, carb: 6.0, unitG: 50 },
    { keys: ['uva', 'abacaxi', 'manga', 'pera'], kcal: 54, prot: 0.6, carb: 14.0, unitG: 100 },

    // Gorduras, castanhas & extras
    { keys: ['azeite de oliva', 'azeite', 'oleo'], kcal: 884, prot: 0.0, carb: 0.0, unitG: 8 },
    { keys: ['manteiga', 'margarina'], kcal: 726, prot: 0.4, carb: 0.1, unitG: 10 },
    { keys: ['pasta de amendoim', 'amendoim'], kcal: 589, prot: 25.0, carb: 20.0, unitG: 15 },
    { keys: ['castanha do para', 'castanha de caju', 'nozes', 'castanha'], kcal: 640, prot: 15.0, carb: 15.0, unitG: 15 },
    { keys: ['cafe sem acucar', 'cafe preto', 'cafe'], kcal: 2, prot: 0.1, carb: 0.3, unitG: 100 }
  ];

  function normFoodStr(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function findFoodEntry(chunkNorm) {
    var best = null;
    var bestLen = 0;
    for (var i = 0; i < FOOD_DB.length; i++) {
      var item = FOOD_DB[i];
      for (var k = 0; k < item.keys.length; k++) {
        var key = item.keys[k];
        if (chunkNorm.indexOf(key) !== -1 && key.length > bestLen) {
          best = item;
          bestLen = key.length;
        }
      }
    }
    return best;
  }

  function calculateNutritionFromText(text) {
    var raw = String(text || '').trim();
    if (!raw) return { kcal: 0, prot: 0, carb: 0, matchedItems: 0 };

    // Quebra por vírgula, ponto-e-vírgula, quebra de linha, "+", " e " ou " com "
    var parts = raw.split(/[\n,;+]+|\be\b|\bcom\b/i);
    var totalKcal = 0;
    var totalProt = 0;
    var totalCarb = 0;
    var matched = 0;

    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i].trim();
      if (!seg) continue;
      var norm = normFoodStr(seg);
      var food = findFoodEntry(norm);
      if (!food) continue;

      var grams = 0;
      // 1) Procura peso/volume explícito: 150g, 150 g, 150gr, 200ml, 0.5kg
      var mWeight = norm.match(/(\d+(?:[.,]\d+)?)\s*(kg|g|gr|gramas|ml|l)\b/);
      if (mWeight) {
        var num = parseFloat(mWeight[1].replace(',', '.'));
        var unit = mWeight[2];
        if (unit === 'kg' || unit === 'l') grams = num * 1000;
        else grams = num;
      } else {
        // 2) Procura medida caseira (colher, fatia, xícara, concha, unidade)
        var mMeasure = norm.match(/(\d+(?:[.,]\d+)?)\s*(colher(?:es)?(?:\s+de\s+(?:sopa|cha))?|fatia(?:s)?|xicara(?:s)?|concha(?:s)?|unidade(?:s)?|scoop(?:s)?|pote(?:s)?)/);
        if (mMeasure) {
          var q = parseFloat(mMeasure[1].replace(',', '.'));
          var mType = mMeasure[2];
          var factorG = food.unitG || 50;
          if (mType.indexOf('colher') !== -1) factorG = (mType.indexOf('cha') !== -1) ? 5 : 20;
          else if (mType.indexOf('xicara') !== -1) factorG = 120;
          else if (mType.indexOf('concha') !== -1) factorG = 80;
          grams = q * factorG;
        } else {
          // 3) Procura número solto antes do alimento (ex: "2 ovos", "3 fatias", "1 banana")
          var mCount = norm.match(/(?:^|\s)(\d+(?:[.,]\d+)?)\s+[a-z]/);
          if (mCount) {
            var count = parseFloat(mCount[1].replace(',', '.'));
            // Se o usuário digitou um número grande sem "g" (ex: "150 frango"), trata como gramas
            grams = (count >= 25) ? count : count * (food.unitG || 100);
          } else {
            // 4) Sem número: usa 1 porção padrão
            grams = food.unitG || 100;
          }
        }
      }

      var ratio = grams / 100;
      totalKcal += food.kcal * ratio;
      totalProt += food.prot * ratio;
      totalCarb += food.carb * ratio;
      matched++;
    }

    return {
      kcal: Math.round(totalKcal),
      prot: Math.round(totalProt * 10) / 10,
      carb: Math.round(totalCarb * 10) / 10,
      matchedItems: matched
    };
  }

  // ---------- Estado ----------
  var state = {
    glucose: [], meds: [], doses: [], meals: [], settings: Object.assign({}, DEFAULT_SETTINGS),
    medFormTimes: [],
    editingMedId: null,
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

  function cleanTs(v){var n=Number(v);return isFinite(n)&&n>0&&n<4102444800000?n:Date.now()} function sanitizeRecord(r){if(!r||typeof r!=='object')return{id:cleanId(''),ts:Date.now(),value:'',tag:'',note:''};if('value' in r||'tag' in r)return{id:cleanId(r.id),ts:cleanTs(r.ts),value:cleanNum(r.value),tag:TAG_LABELS[r.tag]?r.tag:'',note:cleanText(r.note,500)};return{id:cleanId(r.id),ts:cleanTs(r.ts),type:MEAL_LABELS[r.type]?r.type:'almoco',desc:cleanText(r.desc,500),items:Array.isArray(r.items)?r.items.slice(0,100).filter(function(it){return it&&typeof it==='object'}).map(function(it){return{id:cleanId(it.id),name:cleanText(it.name,200),grams:cleanNum(it.grams),kcal:cleanNum(it.kcal),prot:cleanNum(it.prot),carb:cleanNum(it.carb)}}):[],kcal:cleanNum(r.kcal),prot:cleanNum(r.prot),carb:cleanNum(r.carb)}} function sanitizeMed(m){if(!m||typeof m!=='object')return{id:cleanId(''),name:'',type:'oral',dose:'',unit:'',times:[],startDate:'',active:true};return{id:cleanId(m.id),name:cleanText(m.name,200),type:MED_TYPE_LABELS[m.type]?m.type:'oral',dose:cleanDose(m.dose),unit:cleanUnit(m.unit),times:Array.isArray(m.times)?m.times.map(validTime).filter(Boolean):[],startDate:cleanDate(m.startDate),active:m.active!==false}} function sanitizeDose(d){if(!d||typeof d!=='object')return{id:cleanId(''),medId:'',date:'',scheduledTime:'',status:'pending',takenAt:null};return{id:cleanId(d.id),medId:cleanId(d.medId),date:cleanDate(d.date),scheduledTime:validTime(d.scheduledTime),status:DOSE_STATUS_LABELS[d.status]?d.status:'pending',takenAt:isFinite(Number(d.takenAt))&&Number(d.takenAt)>0?Number(d.takenAt):null}} function sanitizeSettings(s){function range(v,def,min,max){var n=cleanNum(v);return n===''||n<min||n>max?def:n}var x=s&&typeof s==='object'?s:{};return{targetLow:range(x.targetLow,70,20,400),targetHigh:range(x.targetHigh,140,20,600),hypo:range(x.hypo,70,20,400),hyper:range(x.hyper,180,20,600),notificationsEnabled:!!x.notificationsEnabled}} function cleanTs(v){var n=typeof v==='number'?v:(typeof v==='string'&&/^\d+$/.test(v)?Number(v):Date.parse(v));return isFinite(n)&&n>0&&n<4102444800000?n:Date.now()} function cleanText(v,max){return typeof v==='string'?v.replace(/<[^>]*>/g,'').replace(/\bon\w+\s*=/gi,'').replace(/javascript\s*:/gi,'').replace(/[<>]/g,'').slice(0,max||200):''} function sanitizeRecord(r){if(!r||typeof r!=='object')return{id:cleanId(''),ts:Date.now(),value:'',tag:'',note:''};if('value' in r||'tag' in r)return{id:cleanId(r.id),ts:cleanTs(r.ts),value:cleanNum(r.value),tag:TAG_LABELS[r.tag]?r.tag:'',note:cleanText(r.note,500)};return{id:cleanId(r.id),ts:cleanTs(r.ts),type:MEAL_LABELS[r.type]?r.type:'almoco',desc:cleanText(r.desc,500),items:Array.isArray(r.items)?r.items.slice(0,100).filter(function(it){return it&&typeof it==='object'}).map(function(it){return{id:cleanId(it.id),name:cleanText(it.name,200),grams:cleanNum(it.grams),kcal:cleanNum(it.kcal!=null?it.kcal:it.calories),calories:cleanNum(it.calories!=null?it.calories:it.kcal),protein:cleanNum(it.protein!=null?it.protein:it.prot),prot:cleanNum(it.prot!=null?it.prot:it.protein),carbs:cleanNum(it.carbs!=null?it.carbs:it.carb),carb:cleanNum(it.carb!=null?it.carb:it.carbs)}}):[],kcal:cleanNum(r.kcal!=null?r.kcal:r.calories),calories:cleanNum(r.calories!=null?r.calories:r.kcal),protein:cleanNum(r.protein!=null?r.protein:r.prot),prot:cleanNum(r.prot!=null?r.prot:r.protein),carbs:cleanNum(r.carbs!=null?r.carbs:r.carb),carb:cleanNum(r.carb!=null?r.carb:r.carbs)}} function sanitizeDose(d){if(!d||typeof d!=='object')return{id:cleanId(''),medId:'',date:'',scheduledTime:'',status:'pending',takenAt:null,ts:Date.now(),dose:'',unit:''};var ts=cleanTs(d.ts!=null?d.ts:d.takenAt);return{id:cleanId(d.id),medId:cleanId(d.medId),date:cleanDate(d.date)||new Date(ts).toISOString().slice(0,10),scheduledTime:validTime(d.scheduledTime),status:DOSE_STATUS_LABELS[d.status]?d.status:'pending',takenAt:isFinite(Number(d.takenAt))&&Number(d.takenAt)>0?Number(d.takenAt):(d.status==='taken'?ts:null),ts:ts,dose:cleanDose(d.dose),unit:cleanUnit(d.unit)}} function loadAll() {
    state.glucose = (Array.isArray(load(KEYS.glucose, [])) ? load(KEYS.glucose, []) : []).map(sanitizeRecord);
    state.meds = (Array.isArray(load(KEYS.meds, [])) ? load(KEYS.meds, []) : []).map(sanitizeMed);
    state.doses = (Array.isArray(load(KEYS.doses, [])) ? load(KEYS.doses, []) : []).map(sanitizeDose);
    state.meals = (Array.isArray(load(KEYS.meals, [])) ? load(KEYS.meals, []) : []).map(sanitizeRecord);
    state.settings = sanitizeSettings(load(KEYS.settings, {}));
  }
  function saveAll() { state.glucose=(state.glucose||[]).map(sanitizeRecord);state.meds=(state.meds||[]).map(sanitizeMed);state.doses=(state.doses||[]).map(sanitizeDose);state.meals=(state.meals||[]).map(sanitizeRecord);state.settings=sanitizeSettings(state.settings);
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
  function fmtNum(v) {
    var n = Number(v) || 0;
    return (n % 1 !== 0) ? n.toFixed(1) : String(Math.round(n));
  }
  function toLocalInputValue(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function toLocalDateStr(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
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
    t._timer = setTimeout(function () { t.classList.add('hidden'); }, 3500);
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
    if (metaTheme) metaTheme.setAttribute('content', isDark ? '#101d19' : '#f6faf8');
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
var controleSegment = 'glicose';

function setControleSegment(segment) {
  controleSegment = (segment === 'meds') ? 'meds' : 'glicose';
  $all('[data-controle-segment]').forEach(function (b) {
    var on = b.dataset.controleSegment === controleSegment;
    b.classList.toggle('active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
}

function switchTab(name) {
  if (name === 'glicose' || name === 'controle-glicose') {
    setControleSegment('glicose');
    name = 'controle';
  } else if (name === 'meds' || name === 'controle-medicacao') {
    setControleSegment('meds');
    name = 'controle';
  }

  var panelName = (name === 'controle') ? controleSegment : name;
  var segmentBar = $('#controle-segment');
  if (segmentBar) segmentBar.classList.toggle('hidden', name !== 'controle');

  $all('.tab-panel').forEach(function (p) { p.classList.toggle('active', p.dataset.tab === panelName); });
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
$all('[data-controle-segment]').forEach(function (b) {
  b.addEventListener('click', function () {
    setControleSegment(b.dataset.controleSegment);
    switchTab('controle');
  });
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
      statBox('Mínimo', st.min, 'mg/dL', 'hypo') +
      statBox('Máximo', st.max, 'mg/dL', 'hyper') +
      statBox('No alvo', st.inTargetPct + '%', st.count + ' registros', 'in-target') +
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
      var gradId = 'glicRingGrad_' + Math.random().toString(36).slice(2, 6);
      return '<div class="stat-box stat-box-3d in-target">' +
        '<div class="stat-label">' + label + '</div>' +
        '<div class="gauge-3d-wrap">' +
          '<svg class="gauge-3d-svg" viewBox="0 0 64 64">' +
            '<defs>' +
              '<linearGradient id="' + gradId + '" x1="0%" y1="0%" x2="100%" y2="100%">' +
                '<stop offset="0%" stop-color="#34d399"/>' +
                '<stop offset="100%" stop-color="#059669"/>' +
              '</linearGradient>' +
            '</defs>' +
            '<circle class="gauge-track" cx="32" cy="32" r="' + r + '"/>' +
            '<circle class="gauge-fill" cx="32" cy="32" r="' + r + '" stroke="url(#' + gradId + ')" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + offset.toFixed(1) + '"/>' +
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
        '<button class="del-btn" data-del-glu="' + escHtml(cleanId(g.id)) + '" aria-label="Excluir registro" title="Excluir">' + trashIcon() + '</button>';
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
  function drawChart(canvasId, days) {
    var canvas = document.getElementById(canvasId);
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    var dpr = window.devicePixelRatio || 1;
    var cssW = canvas.clientWidth || 600;
    var cssH = canvas.clientHeight || parseInt(canvas.getAttribute('height'), 10) || 240;
    if (cssW < 50) return;
    canvas.width = cssW * dpr;
    canvas.height = cssH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    var isDark = document.body.classList.contains('dark-mode');
    var s = state.settings;
    var from = daysAgo(days).getTime();
    var recs = state.glucose.filter(function (g) { return new Date(g.ts).getTime() >= from; })
      .sort(function (a, b) { return new Date(a.ts) - new Date(b.ts); });

    var padL = 44, padR = 14, padT = 18, padB = 28;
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
      var ticks = Math.min(5, days);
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
      areaGrad.addColorStop(0, isDark ? 'rgba(45, 212, 191, 0.36)' : 'rgba(13, 148, 136, 0.30)');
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

  function resetMedForm() {
    state.editingMedId = null;
    $('#form-med').reset();
    $('#med-active').checked = true;
    $('#med-start-date').value = toLocalDateStr(new Date());
    state.medFormTimes = [];
    renderMedTimesChips();
    $('#form-med-title').textContent = 'Cadastrar medicação';
    $('#btn-submit-med').textContent = 'Salvar medicação';
    $('#btn-cancel-edit-med').classList.add('hidden');
  }

  function startEditMed(id) {
    var m = state.meds.find(function (x) { return x.id === id; });
    if (!m) return;
    state.editingMedId = id;
    $('#med-name').value = m.name;
    $('#med-type').value = m.type || 'insulina';
    $('#med-dose').value = m.dose || '';
    $('#med-unit').value = m.unit || '';
    $('#med-active').checked = !!m.active;
    $('#med-start-date').value = m.startDate || toLocalDateStr(new Date());
    state.medFormTimes = (m.times || []).slice();
    renderMedTimesChips();
    $('#form-med-title').textContent = 'Editar medicação: ' + m.name;
    $('#btn-submit-med').textContent = 'Atualizar medicação';
    $('#btn-cancel-edit-med').classList.remove('hidden');
    var card = $('#card-form-med');
    if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  $('#btn-cancel-edit-med').addEventListener('click', resetMedForm);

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
    var startDate = $('#med-start-date').value || toLocalDateStr(new Date());

    if (state.editingMedId) {
      var target = state.meds.find(function (m) { return m.id === state.editingMedId; });
      if (target) {
        target.name = name;
        target.type = type;
        target.dose = dose;
        target.unit = unit;
        target.times = state.medFormTimes.slice();
        target.active = active;
        target.startDate = startDate;
      }
      save(KEYS.meds, state.meds);
      resetMedForm();
      toast('Medicação atualizada!');
      renderAll();
      return;
    }

    state.meds.push({
      id: uid(),
      name: name,
      type: type,
      dose: dose,
      unit: unit,
      times: state.medFormTimes.slice(),
      active: active,
      startDate: startDate
    });
    save(KEYS.meds, state.meds);
    resetMedForm();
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
      if (state.editingMedId === id) resetMedForm();
      state.meds = state.meds.filter(function (m) { return m.id !== id; });
      state.doses = state.doses.filter(function (d) { return d.medId !== id; });
      save(KEYS.meds, state.meds); save(KEYS.doses, state.doses);
      toast('Medicação excluída.');
      renderAll();
    });
  }

  function deleteDoseRecord(id) {
    askConfirm('Apagar este registro do histórico de doses? A dose voltará a ficar pendente se for agendada.', function () {
      state.doses = state.doses.filter(function (d) { return d.id !== id; });
      save(KEYS.doses, state.doses);
      toast('Registro de dose apagado.');
      renderAll();
    });
  }

  $('#btn-clear-doses').addEventListener('click', function () {
    askConfirm('Apagar TODO o histórico de doses registradas? As medicações cadastradas serão mantidas.', function () {
      state.doses = [];
      save(KEYS.doses, state.doses);
      toast('Histórico de doses limpo.');
      renderAll();
    });
  });

  function renderDoseMedSelect() {
    var sel = $('#dose-med-select');
    if (!sel) return;
    var prev = sel.value;
    sel.innerHTML = '';
    if (!state.meds.length) {
      var opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Cadastre uma medicação abaixo primeiro';
      sel.appendChild(opt);
      return;
    }
    state.meds.forEach(function (m) {
      var opt = document.createElement('option');
      opt.value = m.id;
      var doseTxt = m.dose ? ' (' + m.dose + ' ' + m.unit + ')' : '';
      var timeTxt = (m.times && m.times.length) ? ' · ' + m.times.join(', ') : '';
      opt.textContent = m.name + doseTxt + timeTxt;
      sel.appendChild(opt);
    });
    if (prev && state.meds.some(function (m) { return m.id === prev; })) {
      sel.value = prev;
    }
  }

  function addManualDose(e) {
    e.preventDefault();
    var form = e.target;
    clearErrors(form);
    var medId = $('#dose-med-select').value;
    var dtStr = $('#dose-datetime').value;
    var ok = true;
    if (!medId) {
      setError('dose-med-select', 'Cadastre e selecione uma medicação.');
      ok = false;
    }
    if (!dtStr) {
      setError('dose-datetime', 'Informe a data e hora da aplicação.');
      ok = false;
    }
    if (!ok) return;

    var dt = new Date(dtStr);
    var med = state.meds.find(function (m) { return m.id === medId; });
    var hhmm = pad2(dt.getHours()) + ':' + pad2(dt.getMinutes());

    var matchedSched = hhmm;
    if (med && med.times && med.times.length) {
      var targetMin = dt.getHours() * 60 + dt.getMinutes();
      var bestDiff = 180;
      med.times.forEach(function (t) {
        var parts = t.split(':');
        var tMin = parseInt(parts[0], 10) * 60 + parseInt(parts[1], 10);
        var diff = Math.abs(targetMin - tMin);
        if (diff <= bestDiff) {
          bestDiff = diff;
          matchedSched = t;
        }
      });
    }

    var existing = findDoseRecord(medId, dt, matchedSched);
    if (existing) {
      existing.status = 'taken';
      existing.ts = dt.toISOString();
      existing.dose = med ? med.dose : existing.dose;
      existing.unit = med ? med.unit : existing.unit;
    } else {
      state.doses.push({
        id: uid(),
        medId: medId,
        ts: dt.toISOString(),
        scheduledTime: matchedSched,
        status: 'taken',
        dose: med ? med.dose : 0,
        unit: med ? med.unit : ''
      });
    }
    save(KEYS.doses, state.doses);
    toast('Dose registrada em ' + fmtDateTime(dt.toISOString()) + '!');
    renderAll();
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
          if (dayIdx === 0 && scheduled.getTime() < now.getTime() - 6 * 3600 * 1000) return;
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

  function markDose(medId, scheduledTime, scheduledDate, status, useScheduledTs) {
    var existing = findDoseRecord(medId, scheduledDate, scheduledTime);
    var med = state.meds.find(function (m) { return m.id === medId; });
    var recordIso = useScheduledTs ? scheduledDate.toISOString() : new Date().toISOString();
    if (existing) {
      existing.status = status;
      existing.ts = recordIso;
    } else {
      state.doses.push({
        id: uid(), medId: medId, ts: recordIso,
        scheduledTime: scheduledTime, status: status,
        dose: med ? med.dose : 0, unit: med ? med.unit : ''
      });
    }
    save(KEYS.doses, state.doses);
    if (status === 'taken') {
      toast(useScheduledTs
        ? 'Confirmada no horário agendado (' + scheduledTime + ')!'
        : 'Dose marcada como tomada agora.');
    } else {
      toast(status === 'skipped' ? 'Dose ignorada.' : 'Dose adiada.');
    }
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
        '<div class="upcoming-top">' +
          '<div class="upcoming-time">' + item.scheduledTime + '</div>' +
          '<div class="upcoming-info">' +
            '<div class="upcoming-name">' + escapeHtml(med.name) + dayLabel + '</div>' +
            '<div class="upcoming-dose">' + MED_TYPE_LABELS[med.type] + ' · dose: ' + doseLabel + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="upcoming-actions">' +
          (rec ? '<span class="status-badge ' + status + '">' + DOSE_STATUS_LABELS[status] + ' (' + fmtTime(rec.ts) + ')</span>' :
            '<button class="btn btn-small btn-primary" data-dose-taken="' + med.id + '" data-time="' + item.scheduledTime + '" data-date="' + item.scheduled.toISOString() + '">Tomar</button>' +
            '<button class="btn btn-small btn-secondary" data-dose-sched="' + med.id + '" data-time="' + item.scheduledTime + '" data-date="' + item.scheduled.toISOString() + '">No horário</button>' +
            '<button class="btn btn-small btn-ghost" data-dose-skip="' + med.id + '" data-time="' + item.scheduledTime + '" data-date="' + item.scheduled.toISOString() + '">Ignorar</button>') +
        '</div>';
      box.appendChild(div);
    });
    $all('[data-dose-taken]', box).forEach(function (b) {
      b.addEventListener('click', function () { markDose(b.dataset.doseTaken, b.dataset.time, new Date(b.dataset.date), 'taken', false); });
    });
    $all('[data-dose-sched]', box).forEach(function (b) {
      b.addEventListener('click', function () { markDose(b.dataset.doseSched, b.dataset.time, new Date(b.dataset.date), 'taken', true); });
    });
    $all('[data-dose-skip]', box).forEach(function (b) {
      b.addEventListener('click', function () { markDose(b.dataset.doseSkip, b.dataset.time, new Date(b.dataset.date), 'skipped', false); });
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
      var startTxt = m.startDate ? ' · desde ' + m.startDate.split('-').reverse().join('/') : '';
      li.innerHTML =
        '<div class="rec-main">' +
          '<div class="rec-title">' + escapeHtml(m.name) +
            ' <span class="tag-pill">' + MED_TYPE_LABELS[m.type] + '</span>' +
            (m.active ? '' : ' <span class="tag-pill" style="opacity:0.6">Inativa</span>') +
          '</div>' +
          '<div class="rec-sub">' + doseLabel + ' · ' + times + startTxt + '</div>' +
        '</div>' +
        '<button class="btn btn-small btn-secondary" data-edit-med="' + escHtml(cleanId(m.id)) + '">Editar</button>' +
        '<button class="btn btn-small btn-ghost" data-toggle-med="' + escHtml(cleanId(m.id)) + '">' + (m.active ? 'Desativar' : 'Ativar') + '</button>' +
        '<button class="del-btn" data-del-med="' + escHtml(cleanId(m.id)) + '" aria-label="Excluir medicação" title="Excluir">' + trashIcon() + '</button>';
      ul.appendChild(li);
    });
    $all('[data-edit-med]', ul).forEach(function (b) {
      b.addEventListener('click', function () { startEditMed(b.dataset.editMed); });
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
    $('#btn-clear-doses').classList.toggle('hidden', sorted.length === 0);
    ul.innerHTML = '';
    sorted.slice(0, 60).forEach(function (d) {
      var med = state.meds.find(function (m) { return m.id === d.medId; });
      var name = med ? med.name : '(medicação excluída)';
      var li = document.createElement('li');
      li.className = 'record-item';
      li.innerHTML =
        '<div class="rec-main">' +
          '<div class="rec-title">' + escapeHtml(name) + '</div>' +
          '<div class="rec-sub">Agendada: ' + d.scheduledTime + ' · aplicada em: ' + fmtDateTime(d.ts) +
          (d.dose ? ' · ' + d.dose + ' ' + (d.unit || '') : '') + '</div>' +
        '</div>' +
        '<span class="status-badge ' + d.status + '">' + DOSE_STATUS_LABELS[d.status] + '</span>' +
        '<button class="del-btn" data-del-dose="' + d.id + '" aria-label="Excluir dose" title="Apagar dose">' + trashIcon() + '</button>';
      ul.appendChild(li);
    });
    $all('[data-del-dose]', ul).forEach(function (b) {
      b.addEventListener('click', function () { deleteDoseRecord(b.dataset.delDose); });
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
    if (r) markDose(r.med.id, r.scheduledTime, new Date(), 'taken', false);
    hideReminder();
  });
  $('#reminder-skip').addEventListener('click', function () {
    var r = state.activeReminder;
    if (r) markDose(r.med.id, r.scheduledTime, new Date(), 'skipped', false);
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
  //  ALIMENTAÇÃO (CARBOIDRATOS, PROTEÍNAS E CALORIAS)
  // ============================================================
  var mealManualOverride = { kcal: false, prot: false, carb: false };

  $('#meal-kcal').addEventListener('input', function () { mealManualOverride.kcal = ($('#meal-kcal').value !== ''); });
  $('#meal-protein').addEventListener('input', function () { mealManualOverride.prot = ($('#meal-protein').value !== ''); });
  $('#meal-carbs').addEventListener('input', function () { mealManualOverride.carb = ($('#meal-carbs').value !== ''); });

  $('#meal-desc').addEventListener('input', function () {
    var txt = $('#meal-desc').value;
    var hint = $('#meal-auto-preview');
    var calc = calculateNutritionFromText(txt);
    if (calc.matchedItems > 0) {
      hint.textContent = 'Calculado pela gramagem: ' + calc.kcal + ' kcal · ' + fmtNum(calc.prot) + 'g proteína · ' + fmtNum(calc.carb) + 'g carboidrato';
      hint.classList.remove('hidden');
      if (!mealManualOverride.kcal) $('#meal-kcal').value = calc.kcal;
      if (!mealManualOverride.prot) $('#meal-protein').value = calc.prot;
      if (!mealManualOverride.carb) $('#meal-carbs').value = calc.carb;
    } else {
      hint.classList.add('hidden');
      if (!mealManualOverride.kcal) $('#meal-kcal').value = '';
      if (!mealManualOverride.prot) $('#meal-protein').value = '';
      if (!mealManualOverride.carb) $('#meal-carbs').value = '';
    }
  });

  function addMeal(e) {
    e.preventDefault();
    var form = e.target;
    clearErrors(form);
    var type = $('#meal-type').value;
    var desc = $('#meal-desc').value.trim();
    var auto = calculateNutritionFromText(desc);

    var rawKcal = $('#meal-kcal').value;
    var rawProt = $('#meal-protein').value;
    var rawCarb = $('#meal-carbs').value;

    var kcal = (rawKcal !== '') ? parseFloat(rawKcal) : auto.kcal;
    var protein = (rawProt !== '') ? parseFloat(rawProt) : auto.prot;
    var carbs = (rawCarb !== '') ? parseFloat(rawCarb) : auto.carb;
    var dtStr = $('#meal-datetime').value;

    var ok = true;
    if (!type) { setError('meal-type', 'Selecione o tipo de refeição.'); ok = false; }
    if (isNaN(carbs) || carbs < 0 || carbs > 500) { setError('meal-carbs', 'Informe os alimentos com gramagem ou os carboidratos (0 a 500 g).'); ok = false; }
    if (!dtStr) { setError('meal-datetime', 'Informe a data e hora.'); ok = false; }
    if (!ok) return;

    state.meals.push({
      id: uid(),
      ts: new Date(dtStr).toISOString(),
      type: type,
      kcal: isNaN(kcal) ? 0 : Math.round(kcal),
      protein: isNaN(protein) ? 0 : Math.round(protein * 10) / 10,
      carbs: Math.round(carbs * 10) / 10,
      desc: desc
    });
    save(KEYS.meals, state.meals);
    form.reset();
    mealManualOverride = { kcal: false, prot: false, carb: false };
    $('#meal-auto-preview').classList.add('hidden');
    setDefaultDateTime();
    toast('Refeição salva (' + Math.round(kcal || 0) + ' kcal · ' + fmtNum(protein || 0) + 'g prot).');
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

  function macrosToday() {
    var today = new Date();
    var list = state.meals.filter(function (m) { return isSameDay(new Date(m.ts), today); });
    return list.reduce(function (acc, m) {
      var fallback = (m.kcal == null || m.protein == null) ? calculateNutritionFromText(m.desc) : { kcal: 0, prot: 0 };
      var k = (m.kcal != null) ? Number(m.kcal) : fallback.kcal;
      var p = (m.protein != null) ? Number(m.protein) : fallback.prot;
      var c = Number(m.carbs) || 0;
      acc.kcal += k;
      acc.prot += p;
      acc.carbs += c;
      return acc;
    }, { kcal: 0, prot: 0, carbs: 0 });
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
      var fallback = (m.kcal == null || m.protein == null) ? calculateNutritionFromText(m.desc) : { kcal: 0, prot: 0 };
      var k = (m.kcal != null) ? Number(m.kcal) : fallback.kcal;
      var p = (m.protein != null) ? Number(m.protein) : fallback.prot;
      var c = Number(m.carbs) || 0;

      var descHtml = m.desc ? '<div class="rec-sub">' + escapeHtml(m.desc) + '</div>' : '';
      var pillsHtml = '<div class="macro-pills">' +
        '<span class="macro-pill kcal">' + Math.round(k) + ' kcal</span>' +
        '<span class="macro-pill prot">' + fmtNum(p) + 'g prot</span>' +
        '<span class="macro-pill carb">' + fmtNum(c) + 'g carb</span>' +
      '</div>';

      li.innerHTML =
        '<div class="rec-main">' +
          '<div class="rec-title">' + MEAL_LABELS[m.type] + ' · ' + fmtDateTime(m.ts) + '</div>' +
          descHtml +
          pillsHtml +
        '</div>' +
        '<button class="del-btn" data-del-meal="' + escHtml(cleanId(m.id)) + '" aria-label="Excluir refeição" title="Excluir">' + trashIcon() + '</button>';
      ul.appendChild(li);
    });
    $all('[data-del-meal]', ul).forEach(function (b) {
      b.addEventListener('click', function () { deleteMeal(b.dataset.delMeal); });
    });

    var tot = macrosToday();
    $('#meal-kcal-total').textContent = Math.round(tot.kcal);
    $('#meal-prot-total').textContent = fmtNum(tot.prot) + 'g';
    $('#meal-carbs-total').textContent = fmtNum(tot.carbs) + 'g';

    $('#dash-kcal-total').textContent = Math.round(tot.kcal);
    $('#dash-prot-total').textContent = fmtNum(tot.prot) + 'g';
    $('#dash-carbs-total').textContent = fmtNum(tot.carbs) + 'g';

    var mini = $('#dash-meals-today');
    var todayMeals = state.meals.filter(function (m) { return isSameDay(new Date(m.ts), new Date()); })
      .sort(function (a, b) { return new Date(a.ts) - new Date(b.ts); });
    mini.innerHTML = '';
    todayMeals.forEach(function (m) {
      var fallback = (m.kcal == null || m.protein == null) ? calculateNutritionFromText(m.desc) : { kcal: 0, prot: 0 };
      var k = (m.kcal != null) ? Number(m.kcal) : fallback.kcal;
      var p = (m.protein != null) ? Number(m.protein) : fallback.prot;
      var div = document.createElement('div');
      div.className = 'meal-mini-item';
      div.innerHTML = '<span>' + fmtTime(m.ts) + ' ' + MEAL_LABELS[m.type] + '</span>' +
        '<strong>' + Math.round(k) + ' kcal · ' + fmtNum(p) + 'g prot · ' + fmtNum(m.carbs) + 'g carb</strong>';
      mini.appendChild(div);
    });
    if (!todayMeals.length) mini.innerHTML = '<p class="empty-msg" style="padding:4px 0">Nenhuma refeição hoje.</p>';
  }

  // ============================================================
  //  DASHBOARD (Início)
  // ============================================================
  function renderPrototypeHome() {
  var now = new Date();
  var dateEl = $('#home-date');
  if (dateEl) {
    var weekdays = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
    var months = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    var greeting = now.getHours() < 12 ? 'Bom dia' : (now.getHours() < 18 ? 'Boa tarde' : 'Boa noite');
    dateEl.textContent = greeting + ' · ' + weekdays[now.getDay()] + ', ' + now.getDate() + ' de ' + months[now.getMonth()];
  }
  var sorted = state.glucose.slice().sort(function (a, b) { return new Date(b.ts) - new Date(a.ts); });
  var last = sorted[0];
  var heroValue = $('#hero-glucose-value');
  var heroMeta = $('#hero-glucose-meta');
  if (heroValue) heroValue.textContent = last ? String(last.value) : '--';
  if (heroMeta) {
    heroMeta.textContent = last
      ? 'Meta ' + state.settings.targetLow + '–' + state.settings.targetHigh + ' mg/dL · ' + fmtDateTime(last.ts)
      : 'Registre uma leitura para acompanhar sua meta.';
  }
  $all('.movimento-day').forEach(function (day) {
    day.classList.toggle('is-today', parseInt(day.dataset.weekday, 10) === now.getDay());
  });
  var badge = $('#controle-meds-badge');
  if (badge) {
    var pending = upcomingDoses().filter(function (item) {
      return item.dayOffset === 0 && !item.alreadyRegistered && item.scheduled.getTime() <= Date.now();
    }).length;
    badge.textContent = pending ? String(pending) : '';
    badge.classList.toggle('hidden', !pending);
  }
}

function renderDashboard() {
  renderPrototypeHome();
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
    ['btn7d', 'btn15d', 'btn30d', 'btnCustom'].forEach(function (id) {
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
      inpStart.value = toLocalDateStr(dFrom);
    }
    if (inpEnd && !inpEnd.value) {
      inpEnd.value = toLocalDateStr(new Date());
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
  $('#btnCustom').addEventListener('click', mostrarDatasCustom);
  $('#btnAplicarPeriodo').addEventListener('click', aplicarPeriodo);

  function reportRange() {
    var from, to = new Date();
    if (reportState.mode === 'custom' && reportState.from && reportState.to) {
      from = new Date(reportState.from + 'T00:00:00');
      to = new Date(reportState.to + 'T23:59:59');
    } else {
      from = daysAgo(reportState.days || 30);
    }
    return { from: from, to: to };
  }

  function getReportData() {
    var range = reportRange();
    var f = range.from.getTime(), t = range.to.getTime();
    var now = new Date();
    var todayEnd = new Date(now);
    todayEnd.setHours(23, 59, 59, 999);
    var effectiveEnd = Math.min(t, todayEnd.getTime());

    var glucoses = state.glucose.filter(function (g) { var x = new Date(g.ts).getTime(); return x >= f && x <= t; })
      .sort(function (a, b) { return new Date(a.ts) - new Date(b.ts); });
    var meals = state.meals.filter(function (m) { var x = new Date(m.ts).getTime(); return x >= f && x <= t; });
    var st = glucoseStats(glucoses);

    var daysCount = Math.max(1, Math.round((t - f) / (24 * 3600 * 1000)) + 1);
    var activeMeds = state.meds.filter(function (m) { return m.active && m.times && m.times.length; });

    var periodDoses = state.doses.filter(function (d) {
      var x = new Date(d.ts).getTime();
      return x >= f && x <= t;
    }).sort(function (a, b) { return new Date(a.ts) - new Date(b.ts); });

    var takenDoses = periodDoses.filter(function (d) { return d.status === 'taken'; });
    var skippedDoses = periodDoses.filter(function (d) { return d.status === 'skipped'; });
    var taken = takenDoses.length;
    var skipped = skippedDoses.length;

    var planned = 0;
    var fDay = startOfDay(range.from).getTime();
    var endDay = startOfDay(new Date(effectiveEnd)).getTime();

    activeMeds.forEach(function (m) {
      var medStartMs = fDay;
      if (m.startDate) {
        var parsedStart = startOfDay(new Date(m.startDate + 'T00:00:00')).getTime();
        if (!isNaN(parsedStart) && parsedStart > medStartMs) {
          medStartMs = parsedStart;
        }
      } else {
        var medDoses = state.doses.filter(function (d) { return d.medId === m.id; });
        if (medDoses.length) {
          var firstTs = medDoses.reduce(function (min, d) {
            var ts = startOfDay(new Date(d.ts)).getTime();
            return ts < min ? ts : min;
          }, Infinity);
          if (firstTs > medStartMs) medStartMs = firstTs;
        } else {
          medStartMs = endDay;
        }
      }

      if (endDay >= medStartMs) {
        var medDays = Math.floor((endDay - medStartMs) / (24 * 3600 * 1000)) + 1;
        planned += m.times.length * medDays;
      }
    });

    if (planned < taken) planned = taken;
    var adherencePct = planned ? Math.min(100, Math.round((taken / planned) * 100)) : 0;

    var totalCarbs = 0, totalProt = 0, totalKcal = 0;
    meals.forEach(function (m) {
      var fallback = (m.kcal == null || m.protein == null) ? calculateNutritionFromText(m.desc) : { kcal: 0, prot: 0 };
      totalKcal += (m.kcal != null) ? Number(m.kcal) : fallback.kcal;
      totalProt += (m.protein != null) ? Number(m.protein) : fallback.prot;
      totalCarbs += Number(m.carbs) || 0;
    });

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
      periodDoses: periodDoses,
      avgCarbs: totalCarbs / daysCount,
      avgProt: totalProt / daysCount,
      avgKcal: totalKcal / daysCount,
      totalCarbs: totalCarbs,
      totalProt: totalProt,
      totalKcal: totalKcal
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
        rsItem('Mínimo', st.min + ' mg/dL') +
        rsItem('Máximo', st.max + ' mg/dL') +
        rsItem('No alvo', st.inTargetPct + '% (' + st.count + ' medições)') +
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
    if (r.activeMeds.length) {
      html += '<p style="margin-top:8px"><strong>Esquema atual:</strong> ' + r.activeMeds.map(function (m) {
        var dTxt = m.dose ? (m.dose + ' ' + m.unit) : '';
        var tTxt = (m.times || []).join(', ');
        var sTxt = m.startDate ? ' (desde ' + m.startDate.split('-').reverse().join('/') + ')' : '';
        return escapeHtml(m.name) + ' — ' + dTxt + ' às ' + tTxt + sTxt;
      }).join(' | ') + '</p>';
    } else {
      html += '<p>Nenhuma medicação com horário cadastrado.</p>';
    }
    html += '</div>';

    html += '<div class="report-section"><h3>Alimentação (média diária no período)</h3>';
    html += '<div class="report-summary-grid">' +
      rsItem('Calorias/dia', Math.round(r.avgKcal) + ' kcal') +
      rsItem('Proteínas/dia', r.avgProt.toFixed(1) + ' g') +
      rsItem('Carboidratos/dia', r.avgCarbs.toFixed(1) + ' g') +
      rsItem('Refeições', r.meals.length) +
      '</div></div>';

    html += '<div class="report-section"><h3>Tabela de registros de glicose</h3>';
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
  function rsItem(label, value) {
    return '<div class="report-summary-item"><div class="rs-label">' + label + '</div><div class="rs-value">' + value + '</div></div>';
  }

  // ============================================================
  //  GERADOR DE PDF NATIVO + WHATSAPP DIRETO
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

  function buildReportPdfBytes() {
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
      cur.push(rgb + ' rg\n' + font + ' ' + size + ' Tf\n1 0 0 1 ' + x + ' ' + y + ' Tm\n(' + toWinAnsiByteStr(txt) + ') Tj');
    }
    function addLine() {
      cur.push('0.80 0.85 0.88 RG\n0.6 w\n40 ' + y + ' m\n555 ' + y + ' l\nS');
    }

    addText('GlicDiário - Relatório de Acompanhamento', 40, 16, true, '0.05 0.58 0.53');
    y -= 18;
    addText('Período: ' + fmtDate(r.range.from.toISOString()) + ' até ' + fmtDate(r.range.to.toISOString()) +
      ' (' + r.daysCount + ' dias)  |  Gerado em: ' + fmtDateTime(new Date().toISOString()), 40, 9.5, false, '0.39 0.45 0.55');
    y -= 10;
    addLine();
    y -= 18;

    addText('1. Resumo de Glicose', 40, 12, true, '0.06 0.46 0.43');
    y -= 16;
    if (!st) {
      addText('Sem registros de glicose no período selecionado.', 40, 10, false);
      y -= 16;
    } else {
      addText('Média: ' + st.avg + ' mg/dL    |    Mínimo: ' + st.min + ' mg/dL    |    Máximo: ' + st.max + ' mg/dL', 40, 10, true);
      y -= 15;
      addText('No alvo (' + state.settings.targetLow + '-' + state.settings.targetHigh + ' mg/dL): ' + st.inTargetPct + '% (' + st.count + ' medições)', 40, 10, false);
      y -= 15;
      addText('Hipoglicemias (<' + state.settings.hypo + ' mg/dL): ' + st.hypo + '    |    Hiperglicemias (>' + state.settings.hyper + ' mg/dL): ' + st.hyper, 40, 10, false);
      y -= 18;
    }

    addText('2. Medicação e Alimentação', 40, 12, true, '0.06 0.46 0.43');
    y -= 16;
    addText('Doses previstas: ' + r.planned + '  |  Tomadas: ' + r.taken + '  |  Ignoradas: ' + r.skipped +
      '  |  Aderência: ' + (r.planned ? r.adherencePct + '%' : '-'), 40, 10, false);
    y -= 15;
    if (r.activeMeds.length) {
      r.activeMeds.forEach(function (m) {
        ensureSpace(15);
        var dTxt = m.dose ? (m.dose + ' ' + m.unit) : '';
        var sTxt = m.startDate ? ' (desde ' + m.startDate.split('-').reverse().join('/') + ')' : '';
        addText('Esquema: ' + m.name + ' - ' + dTxt + ' às ' + (m.times || []).join(', ') + sTxt, 40, 9.5, false);
        y -= 14;
      });
    }
    addText('Alimentação (média/dia): ' + Math.round(r.avgKcal) + ' kcal  |  Proteína: ' + r.avgProt.toFixed(1) + ' g  |  Carboidratos: ' +
      r.avgCarbs.toFixed(1) + ' g', 40, 10, false);
    y -= 18;

    addText('3. Tabela de Registros de Glicose (' + r.glucoses.length + ')', 40, 12, true, '0.06 0.46 0.43');
    y -= 16;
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
        addText(escHtml(cleanNum(g.value)) + ' mg/dL', 155, 9, true, valColor);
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

    objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    var kids = [];
    for (var p = 0; p < pageCount; p++) {
      var pageObjId = 3 + p * 2;
      var contentObjId = pageObjId + 1;
      kids.push(pageObjId + ' 0 R');
      var streamText = 'BT\n' + pages[p].join('\n') + '\nET';
      objects[pageObjId] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ' +
        font1Id + ' 0 R /F2 ' + font2Id + ' 0 R >> >> /Contents ' + contentObjId + ' 0 R >>';
      objects[contentObjId] = '<< /Length ' + streamText.length + ' >>\nstream\n' + streamText + '\nendstream';
    }
    objects[2] = '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + pageCount + ' >>';
    objects[font1Id] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objects[font2Id] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';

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
    return bytes;
  }

  function buildReportPdfDataUrl() {
    var bytes = buildReportPdfBytes();
    var binary = '';
    for (var i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return 'data:application/pdf;base64,' + btoa(binary);
  }

  function buildReportPdfBlob() {
    return new Blob([buildReportPdfBytes()], { type: 'application/pdf' });
  }

  function buildWhatsappReportText() {
    var r = getReportData();
    var st = r.st;
    var lines = [];
    lines.push('*GlicDiário - Relatório de Acompanhamento*');
    lines.push('Período: ' + fmtDate(r.range.from.toISOString()) + ' até ' + fmtDate(r.range.to.toISOString()) + ' (' + r.daysCount + ' dias)');
    lines.push('');
    if (st) {
      lines.push('*Resumo de Glicose:*');
      lines.push('• Média: ' + st.avg + ' mg/dL (Mín: ' + st.min + ' | Máx: ' + st.max + ')');
      lines.push('• No alvo (' + state.settings.targetLow + '–' + state.settings.targetHigh + ' mg/dL): ' + st.inTargetPct + '% (' + st.count + ' medições)');
      lines.push('• Hipoglicemias: ' + st.hypo + ' | Hiperglicemias: ' + st.hyper);
      lines.push('');
    }
    lines.push('*Alimentação (Média/dia):*');
    lines.push('• ' + Math.round(r.avgKcal) + ' kcal | ' + r.avgProt.toFixed(1) + 'g proteína | ' + r.avgCarbs.toFixed(1) + 'g carboidrato');
    lines.push('');
    lines.push('*Medicação:*');
    lines.push('• Aderência: ' + (r.planned ? r.adherencePct + '%' : '—') + ' (' + r.taken + ' tomadas de ' + r.planned + ' previstas)');
    if (r.activeMeds.length) {
      r.activeMeds.forEach(function (m) {
        var dTxt = m.dose ? (m.dose + ' ' + m.unit) : '';
        lines.push('• ' + m.name + ': ' + dTxt + ' às ' + (m.times || []).join(', '));
      });
    }
    if (r.glucoses.length) {
      lines.push('');
      lines.push('*Últimas leituras de glicose:*');
      r.glucoses.slice(-15).forEach(function (g) {
        var tagTxt = g.tag ? ' (' + TAG_LABELS[g.tag] + ')' : '';
        lines.push('• ' + fmtDateTime(g.ts) + ' — *' + escHtml(cleanNum(g.value)) + ' mg/dL*' + tagTxt);
      });
    }
    return lines.join('\n');
  }

  function preparePdfDownloadLink() {
    var link = $('#btn-pdf-download-link');
    if (!link) return;
    var filename = 'relatorio-glicdiario-' + new Date().toISOString().slice(0, 10) + '.pdf';
    link.setAttribute('download', filename);
    link.href = buildReportPdfDataUrl();
  }

  $('#btn-export-pdf').addEventListener('click', function () {
    renderReport();
    preparePdfDownloadLink();
    $('#pdf-modal').classList.remove('hidden');
  });
  $('#pdf-modal-close').addEventListener('click', function () {
    $('#pdf-modal').classList.add('hidden');
  });
  $('#pdf-modal').addEventListener('click', function (e) {
    if (e.target === $('#pdf-modal')) $('#pdf-modal').classList.add('hidden');
  });

  $('#btn-pdf-whatsapp').addEventListener('click', function () {
    var txt = buildWhatsappReportText();
    var encoded = encodeURIComponent(txt);
    var waUrl = 'https://api.whatsapp.com/send?text=' + encoded;
    window.open(waUrl, '_blank');
  });

  $('#btn-pdf-share').addEventListener('click', function () {
    var blob = buildReportPdfBlob();
    var filename = 'relatorio-glicdiario-' + new Date().toISOString().slice(0, 10) + '.pdf';
    try {
      var file = new File([blob], filename, { type: 'application/pdf' });
      if (navigator.share) {
        navigator.share({
          title: 'Relatório GlicDiário (PDF)',
          files: [file]
        }).catch(function () {});
        return;
      }
    } catch (e) {}
    var dataUrl = buildReportPdfDataUrl();
    window.open(dataUrl, '_blank');
  });

  $('#btn-pdf-download-link').addEventListener('click', function () {
    toast('Iniciando download do arquivo PDF...');
  });

  $('#btn-pdf-open').addEventListener('click', function () {
    $('#pdf-modal').classList.add('hidden');
    var dataUrl = buildReportPdfDataUrl();
    var win = window.open(dataUrl, '_blank');
    if (!win) {
      renderReport();
      setTimeout(function () { window.print(); }, 150);
    }
  });

  // ============================================================
  //  BACKUP EXPORTAR / IMPORTAR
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
    }
  });

  $('#btn-download-backup').addEventListener('click', function () {
    var txt = $('#backup-export-text').value;
    var dataUrl = 'data:application/json;charset=utf-8,' + encodeURIComponent(txt);
    var a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'glicdiario-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast('Backup .JSON gerado!');
  });

  function processBackupJson(rawText) {
    var data;
    try { data = JSON.parse(rawText); } catch (err) {
      toast('Texto inválido: não é um backup JSON válido.');
      return;
    }
    if (!data || typeof data !== 'object') {
      toast('Este arquivo não contém dados válidos.');
      return;
    }

    var newGlucose = Array.isArray(data.glucose) ? data.glucose : (Array.isArray(data) ? data : null);
    var newMeds = Array.isArray(data.meds) ? data.meds : [];
    var newDoses = Array.isArray(data.doses) ? data.doses : [];
    var newMeals = Array.isArray(data.meals) ? data.meals : [];

    if (!newGlucose && !newMeds.length && !newDoses.length && !newMeals.length) {
      toast('Nenhum registro encontrado neste backup.');
      return;
    }

    var gluList = newGlucose || [];
    askConfirm('Restaurar este backup substituirá os dados atuais por ' + gluList.length + ' registro(s) de glicose e ' + newMeds.length + ' medicação(ões). Continuar?', function () {
      state.glucose = gluList.map(sanitizeRecord);
      state.meds = newMeds.map(sanitizeMed);
      state.doses = newDoses.map(sanitizeDose);
      state.meals = newMeals.map(sanitizeRecord);
      if (data.settings && typeof data.settings === 'object') {
        state.settings = Object.assign({}, DEFAULT_SETTINGS, data.settings);
      }
      saveAll();
      applySettingsToForm();
      $('#backup-import-modal').classList.add('hidden');
      toast('Dados restaurados com sucesso!');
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
    renderDoseMedSelect();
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
    var dose = $('#dose-datetime'); if (dose && !dose.value) dose.value = now;
    var medStart = $('#med-start-date'); if (medStart && !medStart.value) medStart.value = toLocalDateStr(new Date());
  }

  $('#form-glucose').addEventListener('submit', addGlucose);
  $('#form-med').addEventListener('submit', addMed);
  $('#form-dose-manual').addEventListener('submit', addManualDose);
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
  //  CARDÁPIO SEMANAL COM SOMA AUTOMÁTICA DE KCAL, PROT E CARB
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

    // Caso o usuário cole apenas 1 dia sem cabeçalho de dia da semana, joga na Segunda-feira
    if (!hits.length && raw.trim()) {
      result.segunda = raw.trim();
      return result;
    }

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

  function registerMenuDayToday(dayKey, dayLabel) {
    var text = (state.menuWeek && state.menuWeek[dayKey]) || '';
    if (!text) return;
    var lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var added = 0;
    var now = new Date();

    lines.forEach(function (ln, idx) {
      var calc = calculateNutritionFromText(ln);
      if (calc.matchedItems === 0 && lines.length > 1) return;
      var norm = normFoodStr(ln);
      var mealType = 'almoco';
      if (norm.indexOf('cafe') !== -1) mealType = 'cafe';
      else if (norm.indexOf('lanche da manha') !== -1) mealType = 'lanche_manha';
      else if (norm.indexOf('lanche') !== -1) mealType = 'lanche_tarde';
      else if (norm.indexOf('jantar') !== -1 || norm.indexOf('janta') !== -1) mealType = 'jantar';
      else if (norm.indexOf('ceia') !== -1) mealType = 'ceia';

      var cleanDesc = ln.replace(/^[^:]{3,25}:\s*/, '').trim();
      var ts = new Date(now.getTime() + idx * 60000).toISOString();
      state.meals.push({
        id: uid(),
        ts: ts,
        type: mealType,
        kcal: calc.kcal,
        protein: calc.prot,
        carbs: calc.carb,
        desc: cleanDesc
      });
      added++;
    });

    if (added === 0) {
      var fullCalc = calculateNutritionFromText(text);
      state.meals.push({
        id: uid(),
        ts: now.toISOString(),
        type: 'almoco',
        kcal: fullCalc.kcal,
        protein: fullCalc.prot,
        carbs: fullCalc.carb,
        desc: text.slice(0, 180)
      });
      added = 1;
    }

    save(KEYS.meals, state.meals);
    toast(dayLabel + ' lançado hoje (' + added + ' refeição(ões))!');
    renderAll();
  }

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
      var calc = calculateNutritionFromText(text);
      var card = document.createElement('div');
      card.className = 'menu-day-card';

      var badge = text
        ? (calc.kcal + ' kcal · ' + fmtNum(calc.prot) + 'g prot · ' + fmtNum(calc.carb) + 'g carb')
        : 'sem cardápio';

      var totalsBar = text
        ? '<div class="menu-day-totals">' +
            '<span class="macro-pill kcal">Total: ' + calc.kcal + ' kcal</span>' +
            '<span class="macro-pill prot">Proteína: ' + fmtNum(calc.prot) + 'g</span>' +
            '<span class="macro-pill carb">Carboidrato: ' + fmtNum(calc.carb) + 'g</span>' +
          '</div>' +
          '<div class="menu-day-lines">' + escapeHtml(text) + '</div>' +
          '<div style="margin-top:10px">' +
            '<button type="button" class="btn btn-primary btn-small" data-apply-menu-day="' + d.key + '" data-apply-menu-label="' + d.label + '">Lançar refeições deste dia hoje</button>' +
          '</div>'
        : 'Sem cardápio para este dia.';

      card.innerHTML =
        '<button type="button" class="menu-day-header" data-menu-day="' + d.key + '" aria-expanded="false">' +
          '<span>' + d.label + '</span>' +
          '<span class="menu-day-badge">' + badge + '</span>' +
        '</button>' +
        '<div class="menu-day-body ' + (text ? '' : 'empty') + '" style="display:none">' +
          totalsBar +
        '</div>';
      box.appendChild(card);
    });

    var firstWithContent = MENU_DAYS.find(function (d) { return state.menuWeek[d.key]; });
    if (firstWithContent) toggleMenuDay(firstWithContent.key, true);
    $all('.menu-day-header', box).forEach(function (btn) {
      btn.addEventListener('click', function () { toggleMenuDay(btn.dataset.menuDay); });
    });
    $all('[data-apply-menu-day]', box).forEach(function (btn) {
      btn.addEventListener('click', function () {
        registerMenuDayToday(btn.dataset.applyMenuDay, btn.dataset.applyMenuLabel);
      });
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
    toast('Cardápio semanal importado e calculado!');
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
