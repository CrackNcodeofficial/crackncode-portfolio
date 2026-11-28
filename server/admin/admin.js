(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data = null, current = 'company', editing = null;

const STATUS = [['use','In use'],['demo','Live demo'],['proto','Prototype'],['review','In review'],['off','Not public']];
const SOURCES = [['auto:total','Count: all systems'],['auto:live','Count: systems with a demo link'],['auto:use','Count: in real use'],['auto:industries','Count: industries'],['auto:team','Count: team members'],['manual','Typed value']];

const SCHEMA = {
  products: {title:'Software', single:'software', blurb:'Every system shown on the Software and Portfolio pages, with demo links and logins.', label:d=>d.name, sub:d=>[d.kind, industryLabel(d.industry)].filter(Boolean).join(' · '), thumb:d=>d.logo || d.images?.[0]?.src, pill:d=>[d.status, (STATUS.find(s=>s[0]===d.status)||[])[1]],
    fields:[['name','Name','text',{required:1}],['bn','Bangla name','text'],['kind','What it is (one line)','text',{full:1}],['industry','Industry','industry'],['status','Status','select',{options:STATUS}],['statusLabel','Status text shown on card','text'],['brand','Brand colour','color'],['promise','Headline promise','textarea',{full:1}],['who','Who uses it','textarea',{full:1}],['demoUrl','Demo link','url'],['demoLabel','Demo button text','text'],['login','Demo login (shown with a copy button)','text'],['loginNote','Login note','text'],['guide','Manual / guide link','url'],['offer','Pricing or offer','text'],['note','Extra note','text',{full:1}],['private','Private reason (hides demo)','text',{full:1}],['logo','Logo','image'],['images','Screenshots','images',{full:1}],['facts','Key facts (one per line)','lines',{full:1}],['stack','Tech stack (one per line)','lines'],['links','Extra links (Label | https://…, one per line)','links'],['keywords','Search keywords','text',{full:1}],['featured','Featured on Portfolio','bool'],['visible','Visible on site','bool']]},
  projects: {title:'Featured projects', single:'project', blurb:'The horizontal project cards on the Portfolio page. Upload a 16:10 screenshot for each card; drag order with the arrows.', label:d=>d.title, sub:d=>[(d.tags||[]).join(' · '), d.href].filter(Boolean).join(' — '), thumb:d=>d.image,
    fields:[['title','Title','text',{required:1}],['image','Card image (16:10 screenshot)','image'],['alt','Image alt text','text'],['href','Link (e.g. /premium/ or https://…)','text',{required:1}],['tags','Tags (one per line)','lines'],['external','Open in a new tab','bool'],['visible','Visible on site','bool']]},
  team: {title:'Team', single:'person', blurb:'People shown on the Portfolio page. Leave the photo empty to show initials.', label:d=>d.name, sub:d=>d.role, thumb:d=>d.photo,
    fields:[['name','Name','text',{required:1}],['role','Role','text',{required:1}],['bio','Short bio (card)','textarea',{full:1}],['about','Full profile (popup, one paragraph per line)','textarea',{full:1}],['skills','Skills (comma separated)','text',{full:1}],['highlights','Highlights (one per line)','textarea',{full:1}],['location','Based in','text'],['since','With us since (e.g. 2024)','text'],['email','Public email','text'],['photo','Photo (square, face centred)','image'],['linkedin','LinkedIn link','url'],['github','GitHub link','url'],['facebook','Facebook link','url'],['visible','Visible on site','bool']]},
  milestones: {title:'Roadmap', single:'milestone', blurb:'The animated journey and roadmap on the Portfolio page. Done items fill in; next items show as upcoming.', label:d=>d.title, sub:d=>d.date+' · '+d.text, pill:d=>[d.state==='done'?'use':'proto', d.state==='done'?'Done':'Next'],
    fields:[['date','Date (e.g. Oct 2026)','text',{required:1}],['title','Title','text',{required:1}],['text','Description','textarea',{full:1}],['state','State','select',{options:[['done','Done'],['next','Next / upcoming']]}],['visible','Visible on site','bool']]},
  industries: {title:'Industries', single:'industry', blurb:'Filter tabs on the Software page. The id is used by each software entry.', label:d=>d.label, sub:d=>'id: '+d.id,
    fields:[['id','Id (short, no spaces)','text',{required:1}],['label','Label','text',{required:1}],['icon','Icon','select',{options:['cross','cart','briefcase','cap','chart','chat','spark','globe','users','book','code','shield'].map(x=>[x,x])}]]},
  testimonials: {title:'Testimonials', single:'testimonial', blurb:'Only add real quotes from real customers. The section stays hidden while this list is empty.', label:d=>d.name, sub:d=>d.quote, thumb:d=>d.photo,
    fields:[['name','Name','text',{required:1}],['role','Role / business','text'],['quote','Quote','textarea',{full:1,required:1}],['product','Product id (optional)','text'],['photo','Photo','image'],['visible','Visible on site','bool']]}
};

const COMPANY_FIELDS = [['name','Company name','text'],['tagline','Tagline','text'],['heroTitle','Portfolio headline','text'],['heroAccent','Headline accent (red)','text'],['heroText','Portfolio intro','textarea',{full:1}],['aboutTitle','About headline','text'],['aboutAccent','About headline accent (red)','text'],['aboutTail','About headline end','text'],['aboutText','About intro','textarea',{full:1}],['whoTitle','Who we are headline','text'],['whoAccent','Who we are accent (red)','text'],['about','Who we are, paragraph 1','textarea',{full:1}],['about2','Who we are, paragraph 2','textarea',{full:1}],['mission','Mission','textarea'],['vision','Vision','textarea'],['purpose','Purpose','textarea'],['founded','Founded (year)','text'],['revenue','Revenue (figure as text, e.g. 12,00,000)','text'],['revenueNote','Revenue note (e.g. FY 2025–26)','text'],['whatsapp','WhatsApp number (8801…)','text'],['phone','Phone','text'],['email','Email','text']];

function industryLabel(id){return (data?.industries||[]).find(i=>i.id===id)?.label||id||'';}

async function api(path, opts = {}) {
  const res = await fetch('/admin/api' + path, {credentials:'same-origin', headers: opts.body && !(opts.body instanceof FormData) ? {'Content-Type':'application/json'} : {}, ...opts});
  let body = null;
  try { body = await res.json(); } catch {}
  if (res.status === 401 && path !== '/login') { showLogin(); throw new Error('Signed out'); }
  if (!res.ok) throw new Error(body?.error || 'Request failed');
  return body;
}

let toastTimer;
function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : ''); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = 'toast', 2600); }

function showLogin() { $('#shell').hidden = true; $('#login').hidden = false; $('#login-form [name=password]').focus(); }

async function boot() {
  try { await api('/me'); } catch { showLogin(); return; }
  $('#login').hidden = true; $('#shell').hidden = false;
  await reload();
  go(location.hash.slice(1) || 'company');
}

async function reload() { data = await api('/content'); renderNav(); }

const NAV = [['company','Company & numbers'],['projects','Featured projects'],['products','Software'],['team','Team'],['milestones','Roadmap'],['industries','Industries'],['testimonials','Testimonials'],['inquiries','Inquiries'],['history','Change history'],['settings','Settings']];
function renderNav() {
  $('#nav').innerHTML = NAV.map(([k,t]) => `<button type="button" data-go="${k}" ${k===current?'aria-current="page"':''}>${t}${Array.isArray(data?.[k])?`<span class="count">${data[k].length}</span>`:''}</button>`).join('');
}

function go(view) {
  current = NAV.some(n => n[0] === view) ? view : 'company';
  history.replaceState(null, '', '#' + current);
  renderNav();
  const v = $('#view');
  if (current === 'company') v.innerHTML = companyView();
  else if (SCHEMA[current]) v.innerHTML = listView(current);
  else if (current === 'inquiries') inquiriesView();
  else if (current === 'history') historyView();
  else v.innerHTML = settingsView();
  v.focus();
}

function field([key, label, type, opt = {}], value) {
  const req = opt.required ? 'required' : '';
  const cls = opt.full || type === 'images' ? 'full' : '';
  const name = `name="${key}"`;
  if (type === 'textarea') return `<label class="${cls}">${label}<textarea ${name} ${req}>${esc(value)}</textarea></label>`;
  if (type === 'lines') return `<label class="${cls}">${label}<textarea ${name} data-kind="lines">${esc((value||[]).join('\n'))}</textarea></label>`;
  if (type === 'links') return `<label class="${cls}">${label}<textarea ${name} data-kind="links">${esc((value||[]).map(l=>l.label+' | '+l.url).join('\n'))}</textarea></label>`;
  if (type === 'bool') return `<label class="check ${cls}"><input type="checkbox" ${name} data-kind="bool" ${value!==false?'checked':''}>${label}</label>`;
  if (type === 'select') return `<label class="${cls}">${label}<select ${name}>${opt.options.map(([v,t])=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
  if (type === 'industry') return `<label class="${cls}">${label}<select ${name}>${(data.industries||[]).map(i=>`<option value="${esc(i.id)}" ${i.id===value?'selected':''}>${esc(i.label)}</option>`).join('')}</select></label>`;
  if (type === 'color') return `<label class="${cls}">${label}<input type="color" ${name} value="${esc(value||'#2A2A2A')}"></label>`;
  if (type === 'image') return `<div class="${cls}"><label>${label}<span class="upload"><span class="thumb" data-preview="${key}"></span><input ${name} type="text" value="${esc(value)}" placeholder="/uploads/… or https://…"><button type="button" class="btn small" data-upload="${key}">Upload</button></span></label></div>`;
  if (type === 'images') return `<div class="full"><label>${label}</label><div class="images" data-images="${key}">${(value||[]).map(imgRow).join('')}</div><div class="toolbar"><button type="button" class="btn small" data-add-image="${key}">Add screenshot</button></div></div>`;
  const t = type === 'url' ? 'url' : 'text';
  return `<label class="${cls}">${label}<input type="${t}" ${name} value="${esc(value)}" ${req}></label>`;
}
function imgRow(img = {}) { return `<div class="img-row"><span class="thumb" data-thumb></span><input data-img="src" value="${esc(img.src)}" placeholder="/uploads/… or /assets/…"><input data-img="caption" value="${esc(img.caption)}" placeholder="Caption"><span class="ops"><button type="button" class="btn small" data-img-upload>Upload</button><button type="button" class="btn small" data-img-up aria-label="Move up">↑</button><button type="button" class="btn small danger" data-img-del aria-label="Remove">✕</button></span></div>`; }

function paintThumbs(root) {
  root.querySelectorAll('[data-preview]').forEach(t => { const v = root.querySelector(`[name="${t.dataset.preview}"]`)?.value; t.style.backgroundImage = v ? `url("${v.replace(/"/g,'')}")` : ''; });
  root.querySelectorAll('.img-row').forEach(r => { const v = r.querySelector('[data-img=src]').value; r.querySelector('[data-thumb]').style.backgroundImage = v ? `url("${v.replace(/"/g,'')}")` : ''; });
  document.querySelectorAll('.row .thumb[data-src]').forEach(t => { t.style.backgroundImage = `url("${t.dataset.src.replace(/"/g,'')}")`; });
}

function safeHref(h) { h = String(h || '').trim(); return /^(https?:\/\/|#|\/(?!\/))/i.test(h) ? h : ''; }

function pvCard(d) {
  const tags = (d.tags || []).filter(Boolean).map(t => `<span>${esc(t)}</span>`).join('');
  const href = safeHref(d.href);
  const hidden = d.visible === false;
  return `<div class="pp-card${hidden ? ' off' : ''}"><span class="pp-media">${d.image ? `<img src="${esc(d.image)}" alt="${esc(d.alt || d.title || '')}">` : '<em>No image</em>'}<i>↗</i></span><b>${esc(d.title || 'Untitled project')}</b>${tags ? `<span class="pp-tags">${tags}</span>` : ''}<small class="pp-meta">${href ? esc(href) : 'No link'}${hidden ? ' · hidden' : ''}</small></div>`;
}

function paintProjectPreview() {
  const box = $('#pv-card');
  if (!box || !editing || editing.col !== 'projects') return;
  box.innerHTML = pvCard(readForm($('#editor-form'), SCHEMA.projects.fields));
}

function previewSection(col) {
  if (col !== 'projects') return;
  const list = data.projects || [];
  $('#preview-body').innerHTML = `<div class="pp-section"><span class="pp-label"><i></i>FEATURED PROJECTS</span><h3>Projects That Create <em>Real Impact</em></h3><p class="pp-note">A selection of my recent work across different industries.</p>${list.length ? `<div class="pp-row pp-row-lg">${list.map(pvCard).join('')}</div>` : '<div class="empty">No projects yet. Add one to see it here.</div>'}<p class="hint">This is the strip shown on the Portfolio page. Hidden cards stay in the list but are dimmed here and left off the site.</p></div>`;
  $('#preview').showModal();
}

function companyView() {
  const c = data.company || {};
  const stats = c.stats || [];
  return `<div class="head"><div><h1>Company & numbers</h1><p>Headline copy, contact details and the animated counters on the Portfolio page.</p></div><div class="actions"><button class="btn primary" form="company-form" type="submit">Save changes</button></div></div>
  <form id="company-form" class="stack"><div class="card grid2">${COMPANY_FIELDS.map(f=>field(f, c[f[0]])).join('')}</div>
  <div class="card"><div class="head"><div><h2>Counters</h2><p class="hint">Auto counts update themselves from the Software and Team lists. Revenue and other typed numbers use “Typed value”.</p></div><button type="button" class="btn small" data-add-stat>Add counter</button></div>
  <div class="stat-rows" id="stat-rows">${stats.map(statRow).join('')}</div></div></form>`;
}
function statRow(s = {}) { return `<div class="stat-row"><label>Label<input data-s="label" value="${esc(s.label)}"></label><label>Source<select data-s="source">${SOURCES.map(([v,t])=>`<option value="${v}" ${v===(s.source||'manual')?'selected':''}>${t}</option>`).join('')}</select></label><label>Prefix<input data-s="prefix" value="${esc(s.prefix)}"></label><label>Value<input data-s="value" value="${esc(s.value)}" placeholder="auto"></label><label>Suffix<input data-s="suffix" value="${esc(s.suffix)}"></label><span class="ops"><label class="check"><input type="checkbox" data-s="show" ${s.show!==false?'checked':''}>Show</label><button type="button" class="btn small" data-stat-up aria-label="Move up">↑</button><button type="button" class="btn small danger" data-stat-del aria-label="Remove">✕</button></span><input type="hidden" data-s="id" value="${esc(s.id||'')}"></div>`; }

function listView(col) {
  const s = SCHEMA[col]; const list = data[col] || [];
  const tools = col === 'products' ? `<div class="toolbar"><input type="search" id="filter" placeholder="Search software…"><select id="filter-industry"><option value="">All industries</option>${data.industries.map(i=>`<option value="${esc(i.id)}">${esc(i.label)}</option>`).join('')}</select></div>` : '';
  return `<div class="head"><div><h1>${s.title}</h1><p>${s.blurb}</p></div><div class="actions">${col === 'projects' ? '<button class="btn" type="button" data-preview-section="projects">Preview section</button>' : ''}<button class="btn primary" data-new="${col}">Add ${s.single}</button></div></div>${tools}<div class="rows" id="rows">${rows(col)}</div>`;
}
function rows(col, q = '', ind = '') {
  const s = SCHEMA[col]; const list = (data[col] || []).filter(d => (!ind || d.industry === ind) && (!q || JSON.stringify(d).toLowerCase().includes(q.toLowerCase())));
  if (!list.length) return `<div class="empty">Nothing here yet. Use “Add ${s.single}”.</div>`;
  return list.map(d => { const th = s.thumb?.(d); const pill = s.pill?.(d); return `<div class="row ${d.visible===false?'hidden-item':''}"><span class="thumb" ${th?`data-src="${esc(th)}"`:''}>${th?'':esc((s.label(d)||'?').slice(0,1))}</span><div><strong>${esc(s.label(d))}${pill?`<span class="pill ${esc(pill[0])}">${esc(pill[1])}</span>`:''}${d.visible===false?'<span class="pill off">Hidden</span>':''}</strong><small>${esc(s.sub?.(d)||'')}</small></div><div class="ops"><button class="btn small" data-move="${esc(d.id)}" data-dir="-1" aria-label="Move up">↑</button><button class="btn small" data-move="${esc(d.id)}" data-dir="1" aria-label="Move down">↓</button><button class="btn small" data-edit="${esc(d.id)}">Edit</button><button class="btn small danger" data-del="${esc(d.id)}">Delete</button></div></div>`; }).join('');
}

function openEditor(col, id) {
  const s = SCHEMA[col]; const d = id ? (data[col].find(x => x.id === id) || {}) : {visible:true, status:'demo', state:'done', industry:data.industries?.[0]?.id};
  editing = {col, id};
  const extra = col === 'projects' ? `<div class="full pp-wrap"><span class="hint">Card preview — this is how the card looks on the Portfolio page</span><div class="pp-row" id="pv-card"></div></div>` : '';
  $('#editor-form').innerHTML = `<header><h2>${id?'Edit':'New'} ${s.single}</h2><button type="button" class="btn small ghost" data-close aria-label="Close">✕</button></header><div class="body">${s.fields.map(f=>field(f, d[f[0]])).join('')}${extra}</div><footer><span class="hint">${id?'Last saved '+esc((d.updatedAt||'').replace('T',' ').slice(0,16))+' UTC':''}</span><span class="actions"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn primary" value="save">Save</button></span></footer>`;
  $('#editor').showModal(); paintThumbs($('#editor')); paintProjectPreview();
}

function readForm(root, fields) {
  const out = {};
  for (const [key,, type] of fields) {
    if (type === 'images') { out[key] = [...root.querySelectorAll(`[data-images="${key}"] .img-row`)].map(r => ({src:r.querySelector('[data-img=src]').value.trim(), caption:r.querySelector('[data-img=caption]').value.trim()})).filter(i => i.src); continue; }
    const el = root.querySelector(`[name="${key}"]`); if (!el) continue;
    if (type === 'bool') out[key] = el.checked;
    else if (type === 'lines') out[key] = el.value.split('\n').map(x => x.trim()).filter(Boolean);
    else if (type === 'links') out[key] = el.value.split('\n').map(x => x.split('|')).filter(p => p.length > 1).map(([l,...u]) => ({label:l.trim(), url:u.join('|').trim()})).filter(l => l.label && l.url);
    else out[key] = el.value.trim();
  }
  return out;
}

async function saveEditor() {
  const {col, id} = editing; const s = SCHEMA[col];
  const prev = id ? data[col].find(x => x.id === id) : {};
  const body = {...prev, ...readForm($('#editor-form'), s.fields)};
  delete body.updatedAt; delete body.position;
  try {
    if (id) await api(`/c/${col}/${encodeURIComponent(id)}`, {method:'PUT', body:JSON.stringify(body)});
    else await api(`/c/${col}`, {method:'POST', body:JSON.stringify(body)});
    $('#editor').close(); await reload(); go(col); toast('Saved. The site shows it now.');
  } catch (e) { toast(e.message, true); }
}

async function saveCompany(form) {
  const c = {...data.company, ...readForm(form, COMPANY_FIELDS)};
  c.stats = [...form.querySelectorAll('.stat-row')].map(r => { const o = {}; r.querySelectorAll('[data-s]').forEach(i => o[i.dataset.s] = i.type === 'checkbox' ? i.checked : i.value.trim()); if (!o.id) o.id = (o.label||'stat').toLowerCase().replace(/[^a-z0-9]+/g,'-'); return o; });
  try { await api('/company', {method:'PUT', body:JSON.stringify(c)}); await reload(); toast('Saved. The site shows it now.'); } catch (e) { toast(e.message, true); }
}

async function upload(file) {
  const fd = new FormData(); fd.append('file', file);
  const r = await api('/upload', {method:'POST', body:fd}); return r.url;
}
function pickFile() { return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/png,image/jpeg,image/webp,image/gif'; i.onchange = () => res(i.files[0]); i.click(); }); }

async function inquiriesView() {
  const v = $('#view'); v.innerHTML = '<div class="head"><div><h1>Inquiries</h1><p>Project briefs sent from the website forms.</p></div></div><div class="empty">Loading…</div>';
  const list = await api('/inquiries');
  v.innerHTML = `<div class="head"><div><h1>Inquiries</h1><p>Project briefs sent from the website forms.</p></div></div>` + (list.length ? `<table><thead><tr><th>When</th><th>From</th><th>Topic</th><th>Message</th><th>Status</th></tr></thead><tbody>${list.map(q=>`<tr><td>${esc(q.at.replace('T',' ').slice(0,16))}</td><td><strong>${esc(q.name)}</strong><br>${esc(q.contact)}</td><td>${esc(q.topic)}<br><span class="hint">${esc(q.source)}</span></td><td><pre>${esc(q.message)}</pre></td><td><select data-inq="${q.id}">${['new','contacted','won','closed'].map(s=>`<option ${s===q.status?'selected':''}>${s}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>` : '<div class="empty">No inquiries yet.</div>');
}

async function historyView() {
  const v = $('#view'); const list = await api('/revisions?limit=200');
  v.innerHTML = `<div class="head"><div><h1>Change history</h1><p>Every save is recorded. Restore puts an item back the way it was before that change.</p></div></div>` + (list.length ? `<table><thead><tr><th>When</th><th>Who</th><th>What</th><th></th></tr></thead><tbody>${list.map(r=>`<tr><td>${esc(r.at.replace('T',' ').slice(0,16))}</td><td>${esc(r.actor)}</td><td><strong>${esc(r.action)}</strong> ${esc(r.collection)} / ${esc(r.docId)}</td><td>${['update','delete','create'].includes(r.action)?`<button class="btn small" data-restore="${r.id}">${r.action==='create'?'Undo create':'Restore before'}</button>`:''}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No changes yet.</div>');
}

function settingsView() {
  return `<div class="head"><div><h1>Settings</h1><p>Password and backups.</p></div></div><div class="stack"><form class="card grid2" id="pw-form"><h2 class="full">Change password</h2><label>Current password<input type="password" name="current" autocomplete="current-password" required></label><label>New password (10+ characters)<input type="password" name="next" minlength="10" autocomplete="new-password" required></label><div class="full"><button class="btn primary" type="submit">Update password</button></div></form>
  <div class="card"><h2>Backup</h2><p class="hint">Download everything as one JSON file, or restore from a file you downloaded. Restoring replaces all site content.</p><div class="toolbar"><a class="btn" href="/admin/api/export">Download backup</a><button class="btn danger" type="button" data-import>Restore from file…</button></div></div></div>`;
}

document.addEventListener('click', async e => {
  const t = e.target.closest('button,a'); if (!t) return;
  if (t.dataset.go) { go(t.dataset.go); return; }
  if (t.dataset.previewSection) { previewSection(t.dataset.previewSection); return; }
  if (t.hasAttribute('data-close-preview')) { $('#preview').close(); return; }
  if (t.id === 'logout') { await api('/logout', {method:'POST'}).catch(()=>{}); showLogin(); return; }
  if (t.dataset.new) { openEditor(t.dataset.new); return; }
  if (t.dataset.edit) { openEditor(current, t.dataset.edit); return; }
  if (t.hasAttribute('data-close')) { $('#editor').close(); return; }
  if (t.dataset.del) { const d = data[current].find(x => x.id === t.dataset.del); if (!confirm(`Delete “${SCHEMA[current].label(d)}”? You can restore it from Change history.`)) return; try { await api(`/c/${current}/${encodeURIComponent(d.id)}`, {method:'DELETE'}); await reload(); go(current); toast('Deleted'); } catch (err) { toast(err.message, true); } return; }
  if (t.dataset.move) { const list = data[current].map(x => x.id); const i = list.indexOf(t.dataset.move), j = i + Number(t.dataset.dir); if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; try { await api(`/c/${current}/order`, {method:'POST', body:JSON.stringify(list)}); await reload(); $('#rows').innerHTML = rows(current, $('#filter')?.value||'', $('#filter-industry')?.value||''); paintThumbs(document); } catch (err) { toast(err.message, true); } return; }
  if (t.dataset.upload) { const f = await pickFile(); if (!f) return; try { const url = await upload(f); const inp = $(`#editor [name="${t.dataset.upload}"]`); inp.value = url; paintThumbs($('#editor')); paintProjectPreview(); toast('Uploaded'); } catch (err) { toast(err.message, true); } return; }
  if (t.dataset.addImage) { $(`[data-images="${t.dataset.addImage}"]`).insertAdjacentHTML('beforeend', imgRow()); return; }
  if (t.hasAttribute('data-img-del')) { t.closest('.img-row').remove(); return; }
  if (t.hasAttribute('data-img-up')) { const r = t.closest('.img-row'); r.previousElementSibling?.before(r); return; }
  if (t.hasAttribute('data-img-upload')) { const f = await pickFile(); if (!f) return; try { const r = t.closest('.img-row'); r.querySelector('[data-img=src]').value = await upload(f); paintThumbs($('#editor')); toast('Uploaded'); } catch (err) { toast(err.message, true); } return; }
  if (t.hasAttribute('data-add-stat')) { $('#stat-rows').insertAdjacentHTML('beforeend', statRow({source:'manual', show:true})); return; }
  if (t.hasAttribute('data-stat-del')) { t.closest('.stat-row').remove(); return; }
  if (t.hasAttribute('data-stat-up')) { const r = t.closest('.stat-row'); r.previousElementSibling?.before(r); return; }
  if (t.dataset.restore) { if (!confirm('Restore this item to how it was before that change?')) return; try { await api(`/revisions/${t.dataset.restore}/restore`, {method:'POST'}); await reload(); historyView(); toast('Restored'); } catch (err) { toast(err.message, true); } return; }
  if (t.hasAttribute('data-import')) { const i = document.createElement('input'); i.type = 'file'; i.accept = 'application/json'; i.onchange = async () => { const f = i.files[0]; if (!f || !confirm('Replace ALL site content with this backup?')) return; try { await api('/import', {method:'POST', body:await f.text(), headers:{'Content-Type':'application/json'}}); await reload(); toast('Backup restored'); } catch (err) { toast(err.message, true); } }; i.click(); return; }
});

document.addEventListener('input', e => {
  if (e.target.id === 'filter' || e.target.id === 'filter-industry') { $('#rows').innerHTML = rows(current, $('#filter').value, $('#filter-industry').value); paintThumbs(document); }
  if (e.target.closest('#editor') && (e.target.name || e.target.dataset.img === 'src')) paintThumbs($('#editor'));
  if (e.target.closest('#editor')) paintProjectPreview();
});
document.addEventListener('change', async e => {
  if (e.target.dataset.inq) { try { await api(`/inquiries/${e.target.dataset.inq}`, {method:'PUT', body:JSON.stringify({status:e.target.value})}); toast('Updated'); } catch (err) { toast(err.message, true); } }
  if (e.target.id === 'filter-industry') { $('#rows').innerHTML = rows(current, $('#filter').value, e.target.value); paintThumbs(document); }
});
document.addEventListener('submit', async e => {
  if (e.target.id === 'login-form') { e.preventDefault(); const f = new FormData(e.target); $('#login-error').textContent = ''; try { await api('/login', {method:'POST', body:JSON.stringify({username:f.get('username'), password:f.get('password')})}); e.target.reset(); boot(); } catch (err) { $('#login-error').textContent = err.message; } }
  if (e.target.id === 'editor-form') { e.preventDefault(); saveEditor(); }
  if (e.target.id === 'company-form') { e.preventDefault(); saveCompany(e.target); }
  if (e.target.id === 'pw-form') { e.preventDefault(); const f = new FormData(e.target); try { await api('/password', {method:'POST', body:JSON.stringify({current:f.get('current'), next:f.get('next')})}); e.target.reset(); toast('Password updated. Other sessions were signed out.'); } catch (err) { toast(err.message, true); } }
});
new MutationObserver(() => paintThumbs(document)).observe($('#view'), {childList:true});
$('#preview').addEventListener('click', e => { if (e.target.id === 'preview') e.target.close(); });
boot();
})();
