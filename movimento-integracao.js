/* GlicDiário — Movimento: navegação, outros movimentos e integração
   com Início, Relatório/PDF, backup/importação, apagar dados e privacidade. */
(function(){
'use strict';var M=window.GlicMovimento;if(!M)return;
var esc=M.esc,fmtDate=M.fmtDate,fmtClock=M.fmtClock;
function render(){
 var tab=M.$('#tab-movimento');if(!tab)return;
 var container=tab.querySelector('.container')||tab;
 var seg=M.getSeg();
 var body=seg==='fichas'?M.templatesHtml():seg==='historico'?M.historyHtml():seg==='execucao'?M.executionHtml():M.todayHtml();
 container.innerHTML='<div class="mv-wrap"><h1 style="margin:8px 0 2px">Movimento</h1><p class="mv-muted">Treinos e movimentos no seu ritmo, salvos somente neste aparelho.</p>'+
 '<div class="mv-segments" role="tablist">'+[['hoje','Hoje'],['fichas','Fichas'],['historico','Histórico']].map(function(o){return '<button role="tab" aria-selected="'+(seg===o[0]||(seg==='execucao'&&o[0]==='hoje'))+'" class="'+(seg===o[0]||(seg==='execucao'&&o[0]==='hoje')?'active':'')+'" data-action="segment" data-seg="'+o[0]+'">'+o[1]+'</button>'}).join('')+'</div>'+body+'</div>';
 var evo=M.$('#mv-evolution');if(evo){var upd=function(){M.$('#mv-evolution-list').innerHTML=M.evolutionHtml(evo.value)};evo.addEventListener('change',upd);upd()}
 updateHome();updateReport();startTick();
}
M.render=render;
function startTick(){if(M.tickInt)clearInterval(M.tickInt);M.tickInt=setInterval(function(){var s=M.settings().activeSession;if(!s)return;var el=M.$('#mv-elapsed');if(el)el.textContent=fmtClock(M.elapsed(s));var r=M.$('#mv-rest-clock');if(r){var left=M.restRemaining(s);r.textContent=fmtClock(left);if(left<=0&&!s.rest.pausedAt){s.rest=null;M.saveActive(s);render()}}},500)}
function movementModal(type,existing){
 var d=existing||{id:M.uid(),type:type,date:M.today(),durationMin:'',intensity:'',feeling:'',pain:'',glucose:'',note:''};
 var h='<h2>'+esc(M.TYPES[d.type]||'Movimento')+'</h2><form id="mv-move-form">';
 h+=M.field('Data','date',d.date,'date');
 if(d.type==='pos_refeicao')h+='<div class="mv-card" style="margin:0 0 12px"><div class="mv-timer" id="mv-move-clock">00:00</div><div class="mv-actions"><button type="button" class="mv-btn2" id="mv-move-start">Iniciar timer</button><button type="button" class="mv-btn2" id="mv-move-pause">Pausar</button></div><p class="mv-muted">Timer opcional: ao pausar, a duração é preenchida.</p></div>';
 h+=M.field('Duração (minutos)','durationMin',d.durationMin,'number');
 h+=M.selectField('Intensidade','intensity',['Leve','Moderada','Forte'],d.intensity);
 h+=M.selectField('Sensação depois','feeling',['Bem','Cansado','Muito cansado','Com dor'],d.feeling);
 h+=M.selectField('Dor','pain',['Sem dor','Leve','Moderada','Forte'],d.pain);
 h+=M.field('Glicose (mg/dL, opcional)','glucose',d.glucose,'number');
 h+='<div class="mv-field"><label>Observação</label><textarea name="note" rows="3">'+esc(d.note||'')+'</textarea></div>';
 h+='<div class="mv-actions"><button type="button" class="mv-btn2" data-action="close-modal">Cancelar</button><button class="mv-btn">Salvar</button></div></form>';
 M.modal(h);
 var started=null,accum=0;
 var startBtn=M.$('#mv-move-start'),pauseBtn=M.$('#mv-move-pause');
 if(startBtn)startBtn.addEventListener('click',function(){if(started)return;started=Date.now();M.moveTimer=setInterval(function(){var c=M.$('#mv-move-clock');if(c)c.textContent=fmtClock(accum+(Date.now()-started)/1000)},500)});
 if(pauseBtn)pauseBtn.addEventListener('click',function(){if(started){accum+=(Date.now()-started)/1000;started=null}if(M.moveTimer)clearInterval(M.moveTimer);var input=M.$('#mv-move-form [name=durationMin]');if(input&&accum)input.value=Math.max(1,Math.round(accum/60))});
 M.$('#mv-move-form').addEventListener('submit',function(ev){ev.preventDefault();var fd=new FormData(ev.target);Object.assign(d,{date:fd.get('date')||M.today(),durationMin:fd.get('durationMin'),intensity:fd.get('intensity'),feeling:fd.get('feeling'),pain:fd.get('pain'),glucose:fd.get('glucose'),note:fd.get('note')});var list=M.movements().filter(function(x){return x.id!==d.id});list.unshift(d);M.save(M.K.movements,list);M.closeModal();render()});
}
function historyDetail(kind,id){
 if(kind==='movement'){var m=M.movements().find(function(x){return x.id===id});if(!m)return;
  M.modal('<h2>'+esc(M.TYPES[m.type]||'Movimento')+'</h2><p class="mv-muted">'+fmtDate(m.date)+(m.durationMin?' · '+esc(m.durationMin)+' min':'')+(m.intensity?' · '+esc(m.intensity):'')+(m.feeling?' · '+esc(m.feeling):'')+(m.pain?' · Dor: '+esc(m.pain):'')+(m.glucose?' · Glicose: '+esc(m.glucose)+' mg/dL':'')+'</p>'+(m.note?'<p>'+esc(m.note)+'</p>':'')+'<div class="mv-actions"><button class="mv-btn2" data-action="edit-movement" data-id="'+id+'">Editar</button><button class="mv-danger" data-action="delete-movement" data-id="'+id+'">Excluir</button><button class="mv-btn2" data-action="close-modal">Fechar</button></div>');return}
 var s=M.sessions().find(function(x){return x.id===id});if(!s)return;var st=M.sessionStats(s);
 var h='<h2>'+esc(s.name)+'</h2><p class="mv-muted">'+fmtDate(s.date)+' · '+fmtClock(s.durationSec)+' · '+st.exercises+' exercícios · '+st.sets+' séries'+(st.volume!=null?' · volume '+st.volume+' kg':'')+(s.intensity?' · '+esc(s.intensity):'')+(s.feeling?' · '+esc(s.feeling):'')+(s.pain?' · Dor: '+esc(s.pain):'')+'</p>';
 if(s.glucoseBefore||s.glucoseAfter)h+='<p class="mv-muted">Glicose: '+(s.glucoseBefore?esc(s.glucoseBefore)+' mg/dL antes':'')+(s.glucoseBefore&&s.glucoseAfter?' · ':'')+(s.glucoseAfter?esc(s.glucoseAfter)+' mg/dL depois':'')+'</p>';
 (s.exercises||[]).forEach(function(e){var done=e.sets.filter(function(x){return x.done});h+='<div class="mv-ex"><strong>'+esc(e.name)+(e.skipped?' (pulado)':'')+'</strong><br><span class="mv-muted">'+(done.length?done.map(function(x){var l=M.num(x.load),r=M.num(x.reps);return (l!=null?l+' kg × ':'')+(r!=null?r+' reps':fmtClock(M.num(x.seconds)||0))}).join(' · '):'Nenhuma série concluída')+'</span></div>'});
 if(s.note)h+='<p>'+esc(s.note)+'</p>';
 h+='<form id="mv-session-edit"><h3>Editar registro</h3>'+M.field('Data','date',s.date,'date')+M.field('Duração (minutos)','durationMin',Math.round((s.durationSec||0)/60),'number')+M.selectField('Intensidade','intensity',['Leve','Moderada','Forte'],s.intensity)+M.selectField('Sensação depois','feeling',['Bem','Cansado','Muito cansado','Com dor'],s.feeling)+M.selectField('Dor','pain',['Sem dor','Leve','Moderada','Forte'],s.pain)+'<div class="mv-grid">'+M.field('Glicose antes (opcional)','glucoseBefore',s.glucoseBefore,'number')+M.field('Glicose depois (opcional)','glucoseAfter',s.glucoseAfter,'number')+'</div><div class="mv-field"><label>Observação</label><textarea name="note" rows="2">'+esc(s.note||'')+'</textarea></div><div class="mv-actions"><button class="mv-btn">Salvar alterações</button><button type="button" class="mv-danger" data-action="delete-session" data-id="'+id+'">Excluir</button><button type="button" class="mv-btn2" data-action="close-modal">Fechar</button></div></form>';
 M.modal(h);
 M.$('#mv-session-edit').addEventListener('submit',function(ev){ev.preventDefault();var fd=new FormData(ev.target);Object.assign(s,{date:fd.get('date'),durationSec:(parseFloat(fd.get('durationMin'))||0)*60,intensity:fd.get('intensity'),feeling:fd.get('feeling'),pain:fd.get('pain'),glucoseBefore:fd.get('glucoseBefore'),glucoseAfter:fd.get('glucoseAfter'),note:fd.get('note')});M.save(M.K.sessions,M.sessions().map(function(x){return x.id===s.id?s:x}));M.closeModal();render()});
}
function goMovement(){var btn=M.$('[data-tab="movimento"]')||M.$('#nav-movimento');if(btn)btn.click()}
function updateHome(){
 var home=M.$('#tab-inicio');if(!home)return;
 var card=M.$('#mv-home-card',home);
 if(!card){var candidates=M.$$('.card',home).filter(function(c){return /movimento/i.test(c.textContent)});card=candidates[0];if(card)card.id='mv-home-card'}
 if(!card){var container=home.querySelector('.container')||home;card=document.createElement('section');card.className='card mv-home';card.id='mv-home-card';container.appendChild(card)}
 var w=M.weekSummary(),next=M.nextTemplate(),active=M.settings().activeSession;
 card.classList.add('mv-home');
 card.innerHTML='<h2 style="margin-top:0">🏃 Movimento</h2><p class="mv-muted">'+(active?'Treino em andamento: <strong>'+esc(active.name)+'</strong> — toque para continuar.':next?'Próximo treino: <strong>'+esc(next.name)+'</strong>':'Nenhuma ficha ativa.')+'</p><p class="mv-muted">Esta semana: '+w.sessions+' treino(s), '+w.movements+' outro(s) movimento(s), '+w.minutes+' minutos.</p><button class="mv-btn" type="button">Abrir Movimento</button>';
 card.onclick=function(){goMovement()};
}
function updateReport(){
 var tab=M.$('#tab-relatorio');if(!tab)return;var container=tab.querySelector('.container')||tab;
 var sec=M.$('#mv-report',container);if(!sec){sec=document.createElement('section');sec.id='mv-report';sec.className='mv-card';container.appendChild(sec)}
 var w=M.weekSummary();var recent=[];M.sessions().slice(0,5).forEach(function(s){recent.push(fmtDate(s.date)+' — '+s.name+' ('+fmtClock(s.durationSec)+', '+M.sessionStats(s).sets+' séries)')});M.movements().slice(0,5).forEach(function(m){recent.push(fmtDate(m.date)+' — '+(M.TYPES[m.type]||'Movimento')+(m.durationMin?' ('+m.durationMin+' min)':''))});
 sec.innerHTML='<h2>Movimento</h2><p class="mv-muted">Semana de '+fmtDate(w.range.start)+' a '+fmtDate(w.range.end)+': '+w.sessions+' treino(s), '+w.movements+' outro(s) movimento(s), '+w.rest+' descanso(s), '+w.minutes+' minutos no total.</p>'+(recent.length?'<ul>'+recent.map(function(r){return '<li>'+esc(r)+'</li>'}).join('')+'</ul>':'<p class="mv-muted">Nenhum registro de movimento ainda.</p>')+'<p class="mv-muted">Dados registrados localmente pelo usuário, sem prescrição de carga ou treino.</p>';
}
function movementData(){return{workoutTemplates:M.templates(),workoutSessions:M.sessions(),movements:M.movements(),dailyCheckins:M.checkins(),movementSettings:M.settings()}}
function cleanStr(v,max){return typeof v==='string'?v.replace(/<[^>]*>/g,'').replace(/\bon\w+\s*=/gi,'').replace(/javascript\s*:/gi,'').replace(/[<>]/g,'').slice(0,max||300):''} function cleanNum(v){var n=M.num(v);return n==null?'':n} function cleanId(v){return typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v)?v:M.uid()} function cleanDate(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v:M.today()} function cleanUrl(v){if(typeof v!=='string')return '';try{var u=new URL(v.trim());return u.protocol==='http:'||u.protocol==='https:'?u.href:''}catch(e){return ''}} function cleanExercise(e){if(!e||typeof e!=='object')return null;return{id:cleanId(e.id),name:cleanStr(e.name,120),sets:Math.max(1,Math.min(50,parseInt(e.sets)||1)),reps:cleanNum(e.reps),seconds:cleanNum(e.seconds),load:cleanNum(e.load),rest:Math.max(0,Math.min(3600,parseInt(e.rest)||0)),note:cleanStr(e.note,500),video:cleanUrl(e.video)}} function cleanSet(s){if(!s||typeof s!=='object')return{load:'',reps:'',seconds:'',done:false};return{load:cleanNum(s.load),reps:cleanNum(s.reps),seconds:cleanNum(s.seconds),done:!!s.done}} function cleanSessionExercise(e){if(!e||typeof e!=='object')return null;return{id:cleanId(e.id),name:cleanStr(e.name,120),note:cleanStr(e.note,500),video:cleanUrl(e.video),restSec:Math.max(0,Math.min(3600,parseInt(e.restSec)||0)),skipped:!!e.skipped,sets:Array.isArray(e.sets)?e.sets.slice(0,50).map(cleanSet):[]}} function cleanSession(s){if(!s||typeof s!=='object')return null;return{id:cleanId(s.id),templateId:typeof s.templateId==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(s.templateId)?s.templateId:'',name:cleanStr(s.name,120)||'Treino',date:cleanDate(s.date),startedAt:M.num(s.startedAt)||Date.now(),endedAt:M.num(s.endedAt)||null,durationSec:Math.max(0,M.num(s.durationSec)||0),reduced:!!s.reduced,exercises:Array.isArray(s.exercises)?s.exercises.slice(0,100).map(cleanSessionExercise).filter(Boolean):[],intensity:cleanStr(s.intensity,40),feeling:cleanStr(s.feeling,40),pain:cleanStr(s.pain,40),glucoseBefore:cleanNum(s.glucoseBefore),glucoseAfter:cleanNum(s.glucoseAfter),note:cleanStr(s.note,1000),volume:cleanNum(s.volume)}} function cleanMovementData(key,value){if(key==='workoutTemplates')return Array.isArray(value)?value.slice(0,100).filter(function(t){return t&&typeof t==='object'}).map(function(t){return{id:cleanId(t.id),name:cleanStr(t.name,120)||'Ficha',archived:!!t.archived,exercises:Array.isArray(t.exercises)?t.exercises.slice(0,100).map(cleanExercise).filter(Boolean):[]}}):[];if(key==='workoutSessions')return Array.isArray(value)?value.slice(0,1000).map(cleanSession).filter(Boolean):[];if(key==='movements')return Array.isArray(value)?value.slice(0,1000).filter(function(m){return m&&typeof m==='object'}).map(function(m){return{id:cleanId(m.id),type:M.TYPES[m.type]?m.type:'outro',date:cleanDate(m.date),durationMin:cleanNum(m.durationMin),intensity:cleanStr(m.intensity,40),feeling:cleanStr(m.feeling,40),pain:cleanStr(m.pain,40),glucose:cleanNum(m.glucose),note:cleanStr(m.note,1000)}}):[];if(key==='dailyCheckins'){var out={};if(value&&typeof value==='object')Object.keys(value).slice(0,1000).forEach(function(d){if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return;var c=value[d]||{};out[d]={sleep:cleanStr(c.sleep,30),pain:cleanStr(c.pain,30),energy:cleanStr(c.energy,30),dayType:cleanStr(c.dayType,30),minutes:cleanNum(c.minutes)}});return out}if(key==='movementSettings'){var s=value&&typeof value==='object'?value:{};var clean={seeded:!!s.seeded};if(s.activeSession){var active=cleanSession(s.activeSession);if(active){active.pausedAt=M.num(s.activeSession.pausedAt)||null;active.pausedAccum=Math.max(0,M.num(s.activeSession.pausedAccum)||0);active.rest=null;clean.activeSession=active}}return clean}return value} function applyMovementData(data){
 if(!data||typeof data!=='object')return false;
 var src=data.movement&&typeof data.movement==='object'?data.movement:data;var applied=false;
 [['workoutTemplates',M.K.templates],['workoutSessions',M.K.sessions],['movements',M.K.movements],['dailyCheckins',M.K.checkins],['movementSettings',M.K.settings]].forEach(function(p){if(src[p[0]]!=null){M.save(p[1],cleanMovementData(p[0],src[p[0]]));applied=true}});
 return applied;
}
function augmentBackupText(){
 var ta=M.$('#backup-export-text');if(!ta||!ta.value)return;
 try{var data=JSON.parse(ta.value);data.movement=movementData();Object.assign(data,movementData());ta.value=JSON.stringify(data,null,2)}catch(e){}
}
function storePendingImport(parsed){try{sessionStorage.setItem('mv-pending-import',JSON.stringify(parsed))}catch(e){}} function clearPendingImport(){try{sessionStorage.removeItem('mv-pending-import');sessionStorage.removeItem('mv-apply-import')}catch(e){}} function cleanTime(v){return typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v)?v:''} function sanitizeStoredMeds(){var units=['mg','g','ml','UI','un','cp','comp','gotas','mcg','%'];['glicdiario.meds','glicdiario.doses'].forEach(function(key){var list;try{list=JSON.parse(localStorage.getItem(key))}catch(e){list=null}if(!Array.isArray(list))return;list=list.filter(function(x){return x&&typeof x==='object'}).map(function(x){var y=Object.assign({},x);if('dose' in y)y.dose=M.num(y.dose)==null?'':M.num(y.dose);if('unit' in y)y.unit=units.indexOf(y.unit)>=0?y.unit:'';if(Array.isArray(y.times))y.times=y.times.map(cleanTime).filter(Boolean);if('scheduledTime' in y)y.scheduledTime=cleanTime(y.scheduledTime);if('time' in y&&typeof y.time==='string'&&y.time.indexOf(':')>=0)y.time=cleanTime(y.time);['name','medName','type','status','note'].forEach(function(f){if(typeof y[f]==='string')y[f]=y[f].replace(/[<>]/g,'').slice(0,200)});return y});try{localStorage.setItem(key,JSON.stringify(list))}catch(e){}})} function applyPendingImport(){var raw;try{raw=sessionStorage.getItem('mv-pending-import')}catch(e){}if(!raw)return;try{applyMovementData(JSON.parse(raw))}catch(e){}sanitizeStoredMeds();clearPendingImport();render()} function integrateBackup(){
 document.addEventListener('click',function(ev){
  var t=ev.target.closest?ev.target.closest('button,a'):null;if(!t)return;
  if(t.id==='btn-export')setTimeout(augmentBackupText,80); if(t.id==='btn-copy-backup'||t.id==='btn-share-backup')augmentBackupText();
  if(t.id==='btn-download-backup'){augmentBackupText();if(false){
   ev.preventDefault();ev.stopPropagation();
   var gen=M.$('#btn-backup-generate');if(gen)gen.click();
   setTimeout(function(){augmentBackupText();var ta=M.$('#backup-export-text');var text=ta&&ta.value?ta.value:JSON.stringify(Object.assign({app:'GlicDiario',exportedAt:new Date().toISOString()},movementData()),null,2);var blob=new Blob([text],{type:'application/json'});var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='glicdiario-backup-'+M.today()+'.json';document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},500)},120);}
  }
  if(t.id==='btn-confirm-import-json'){var mc=M.$('#confirm-modal');if(mc){document.body.appendChild(mc);mc.style.zIndex='200'}var im=M.$('#backup-import-modal');if(im)im.classList.add('hidden');
   var ta2=M.$('#backup-import-text');if(ta2&&ta2.value){try{var parsed=JSON.parse(ta2.value);storePendingImport(parsed)}catch(e){}}
  }
  if(t.id==='confirm-no')clearPendingImport(); if(t.id==='confirm-yes'){try{sessionStorage.setItem('mv-apply-import','1')}catch(e){}setTimeout(applyPendingImport,150)} if(t.id==='btn-clear-all'){
   ev.preventDefault();ev.stopPropagation();
   if(confirm('Apagar todos os dados do GlicDiário neste aparelho, incluindo Movimento? Esta ação não pode ser desfeita.')){
    Object.keys(localStorage).filter(function(k){return k.indexOf('glicdiario.')===0}).forEach(function(k){localStorage.removeItem(k)});
    location.reload();
   }
  }
 },true);
 document.addEventListener('change',function(ev){
  if(ev.target.id!=='file-import'||!ev.target.files||!ev.target.files[0])return;
  var reader=new FileReader();reader.onload=function(){try{storePendingImport(JSON.parse(reader.result))}catch(e){}};reader.readAsText(ev.target.files[0]);
 },true);
}
function integratePrivacy(){
 var existing=M.$('#mv-privacy-note');if(existing)return;
 var note=document.createElement('p');note.id='mv-privacy-note';note.className='mv-note';
 note.textContent='Movimento: fichas, sessões de treino, outros movimentos e check-ins também ficam somente neste aparelho (localStorage), entram no backup que você exportar e são apagados ao apagar os dados do app.';
 var exportBtn=M.$('#btn-export');if(!exportBtn)return;var settingsTab=exportBtn.closest('.card')||exportBtn.parentElement;
 note.style.margin='12px 0';var anchor=M.$('#privacy-link',settingsTab)||M.$('#btn-reset',settingsTab);if(anchor&&anchor.parentElement)anchor.parentElement.insertBefore(note,anchor);else settingsTab.appendChild(note);
 if(anchor&&anchor.parentElement)anchor.parentElement.insertBefore(note,anchor);
 else if(settingsTab.querySelector('.settings-section'))settingsTab.querySelector('.settings-section').appendChild(note);
}
document.addEventListener('click',function(ev){
 var btn=ev.target.closest?ev.target.closest('[data-action]'):null;if(!btn||btn.closest('#tab-movimento,#mv-modal')==null)return;
 var a=btn.dataset.action,id=btn.dataset.id;
 if(a==='segment'){M.setSeg(btn.dataset.seg);M.setDraft(null);render()}
 else if(a==='checkin'){var all=M.checkins(),c=all[M.today()]||{};c[btn.dataset.field]=c[btn.dataset.field]===btn.dataset.value?'':btn.dataset.value;all[M.today()]=c;M.save(M.K.checkins,all);render()}
 else if(a==='start')M.startSession(id,false);
 else if(a==='start-reduced')M.startSession(id,true);
 else if(a==='resume'){M.setSeg('execucao');render()}
 else if(a==='discard-active'){if(confirm('Descartar a sessão em andamento?')){var s=M.settings();delete s.activeSession;M.saveSettings(s);render()}}
 else if(a==='quick')movementModal(btn.dataset.type);
 else if(a==='close-modal')M.closeModal();
 else if(a==='new-template'){M.setDraft({id:'',name:'Nova ficha',archived:false,exercises:[M.ex('Exercício 1',3,12)]});render()}
 else if(a==='edit-template'){var t=M.templates().find(function(x){return x.id===id});M.setDraft(JSON.parse(JSON.stringify(t)));render()}
 else if(a==='duplicate-template'){var list=M.templates(),orig=list.find(function(x){return x.id===id});if(orig){var copy=JSON.parse(JSON.stringify(orig));copy.id=M.uid();copy.name=orig.name+' (cópia)';copy.exercises.forEach(function(e){e.id=M.uid()});list.push(copy);M.save(M.K.templates,list);render()}}
 else if(a==='archive-template'){M.save(M.K.templates,M.templates().map(function(x){if(x.id===id)x.archived=!x.archived;return x}));render()}
 else if(a==='delete-template'){if(confirm('Excluir esta ficha? O histórico de treinos já feitos será mantido.')){M.save(M.K.templates,M.templates().filter(function(x){return x.id!==id}));render()}}
 else if(a==='ex-add'){M.getDraft().exercises.push(M.ex('Novo exercício',3,12));render()}
 else if(a==='ex-remove'){M.getDraft().exercises.splice(+btn.dataset.i,1);render()}
 else if(a==='ex-up'||a==='ex-down'){var i=+btn.dataset.i,j=a==='ex-up'?i-1:i+1,arr=M.getDraft().exercises;if(j>=0&&j<arr.length){var tmp=arr[i];arr[i]=arr[j];arr[j]=tmp;render()}}
 else if(a==='cancel-template'){M.setDraft(null);render()}
 else if(a==='save-template'){var d=M.getDraft();d.name=(d.name||'').trim()||'Ficha sem nome';d.exercises=d.exercises.filter(function(e){return (e.name||'').trim()});var ts=M.templates();if(d.id)ts=ts.map(function(x){return x.id===d.id?d:x});else{d.id=M.uid();ts.push(d)}M.save(M.K.templates,ts);M.setDraft(null);render()}
 else if(a==='pause-session'){var s2=M.settings().activeSession;if(s2.pausedAt){s2.pausedAccum=(s2.pausedAccum||0)+(Date.now()-s2.pausedAt);s2.pausedAt=null}else s2.pausedAt=Date.now();M.saveActive(s2);render()}
 else if(a==='toggle-set'){var s3=M.settings().activeSession,e=s3.exercises[+btn.dataset.ei],set=e.sets[+btn.dataset.si];set.done=!set.done;if(set.done&&e.restSec>0)s3.rest={endsAt:Date.now()+e.restSec*1000,remaining:e.restSec,pausedAt:null};M.saveActive(s3);render()}
 else if(a==='add-set'){var s4=M.settings().activeSession,ex4=s4.exercises[+btn.dataset.ei],last=ex4.sets[ex4.sets.length-1]||{};ex4.sets.push({load:last.load||'',reps:last.reps||'',seconds:last.seconds||'',done:false});M.saveActive(s4);render()}
 else if(a==='remove-set'){var s5=M.settings().activeSession;if(s5.exercises[+btn.dataset.ei].sets.length>1)s5.exercises[+btn.dataset.ei].sets.pop();M.saveActive(s5);render()}
 else if(a==='skip-exercise'){var s6=M.settings().activeSession;s6.exercises[+btn.dataset.ei].skipped=!s6.exercises[+btn.dataset.ei].skipped;M.saveActive(s6);render()}
 else if(a==='rest-pause'){var s7=M.settings().activeSession;if(s7.rest.pausedAt){s7.rest.endsAt=Date.now()+s7.rest.remaining*1000;s7.rest.pausedAt=null}else{s7.rest.remaining=M.restRemaining(s7);s7.rest.pausedAt=Date.now()}M.saveActive(s7);render()}
 else if(a==='rest-plus'){var s8=M.settings().activeSession;if(s8.rest.pausedAt)s8.rest.remaining+=15;else s8.rest.endsAt+=15000;M.saveActive(s8);render()}
 else if(a==='rest-skip'){var s9=M.settings().activeSession;s9.rest=null;M.saveActive(s9);render()}
 else if(a==='finish-open')M.finishModal(!!btn.dataset.early);
 else if(a==='open-history')historyDetail(btn.dataset.kind,id);
 else if(a==='edit-movement'){var m=M.movements().find(function(x){return x.id===id});if(m)movementModal(m.type,JSON.parse(JSON.stringify(m)))}
 else if(a==='delete-movement'){if(confirm('Excluir este registro?')){M.save(M.K.movements,M.movements().filter(function(x){return x.id!==id}));M.closeModal();render()}}
 else if(a==='delete-session'){if(confirm('Excluir este treino do histórico?')){M.save(M.K.sessions,M.sessions().filter(function(x){return x.id!==id}));M.closeModal();render()}}
});
document.addEventListener('input',function(ev){
 var t=ev.target;
 if(t.hasAttribute&&t.hasAttribute('data-checkin-minutes')){var all=M.checkins(),c=all[M.today()]||{};c.minutes=t.value;all[M.today()]=c;M.save(M.K.checkins,all);return}
 if(t.dataset&&t.dataset.draft&&M.getDraft()){M.getDraft()[t.dataset.draft]=t.value;return}
 if(t.dataset&&t.dataset.ex&&M.getDraft()){var p=t.dataset.ex.split(':');M.getDraft().exercises[+p[0]][p[1]]=t.value;return}
 if(t.dataset&&t.dataset.set){var s=M.settings().activeSession;if(!s)return;var q=t.dataset.set.split(':');s.exercises[+q[0]].sets[+q[1]][q[2]]=t.value;M.saveActive(s)}
});
function init(){M.seed();sanitizeStoredMeds();render();integrateBackup();integratePrivacy();try{if(sessionStorage.getItem('mv-apply-import'))applyPendingImport()}catch(e){}
 document.addEventListener('click',function(ev){var nav=ev.target.closest?ev.target.closest('[data-tab]'):null;if(nav)setTimeout(function(){updateHome();updateReport();integratePrivacy()},150)});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
