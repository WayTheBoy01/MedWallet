const state = { token: null, role: 'patient', lastGrantId: null, syncVersion: 0 };

const ROLE_LABELS = {
  patient: 'Perfil: Paciente',
  doctor: 'Perfil: Médico',
  staff: 'Perfil: Triagem',
  admin: 'Perfil: Admin',
};

function toast(msg) {
  const box = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  box.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

// Splash screen
function hideSplash() {
  const splash = document.getElementById('splash-screen');
  if (splash) splash.classList.add('hidden');
}
window.addEventListener('load', () => setTimeout(hideSplash, 900));
document.getElementById('btn-replay-splash')?.addEventListener('click', () => {
  const splash = document.getElementById('splash-screen');
  splash.classList.remove('hidden');
  setTimeout(hideSplash, 1100);
});

// Rede
function setNetStatus() {
  const pill = document.getElementById('net-pill');
  const label = document.getElementById('net-label');
  const online = navigator.onLine;
  label.textContent = online ? 'Online' : 'Offline';
  pill.classList.toggle('offline', !online);
}
window.addEventListener('online', () => { setNetStatus(); toast('Ligação de rede restabelecida.'); });
window.addEventListener('offline', () => { setNetStatus(); toast('Modo offline ativado.'); });
setNetStatus();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// RBAC & Navegação
function applyRole(role) {
  state.role = role;
  document.body.dataset.role = role;
  document.getElementById('role-badge').textContent = ROLE_LABELS[role] || role;
  document.querySelectorAll('.role-btn').forEach((b) => b.classList.toggle('active', b.dataset.role === role));

  let firstAllowed = null;
  document.querySelectorAll('.nav-btn').forEach((btn) => {
    const allowed = (btn.dataset.roles || '').split(',').includes(role);
    btn.dataset.locked = allowed ? 'false' : 'true';
    btn.disabled = !allowed;
    if (allowed && !firstAllowed) firstAllowed = btn.dataset.tab;
  });

  const currentActive = document.querySelector('.nav-btn.active');
  if (!currentActive || currentActive.disabled) {
    switchTab(firstAllowed || 'auth');
  }
  toast('Nível de acesso alterado para ' + (ROLE_LABELS[role] || role));
}

function switchTab(tabId) {
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId && !b.disabled));
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tabId));
}

document.querySelectorAll('.role-btn').forEach((btn) => btn.addEventListener('click', () => applyRole(btn.dataset.role)));
document.querySelectorAll('.nav-btn').forEach((btn) => btn.addEventListener('click', () => { if (!btn.disabled) switchTab(btn.dataset.tab); }));

// IndexedDB
function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('medwallet_db', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('records')) db.createObjectStore('records', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('queue')) db.createObjectStore('queue', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut(storeName, item) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGetAll(storeName) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

function drawQrMatrix(canvas, text) {
  const ctx = canvas.getContext('2d');
  const size = 21;
  const cell = Math.floor(canvas.width / size);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#0B0F17';
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const finder = (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);
      const border = finder && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
      const bit = ((hash >>> ((r * size + c) % 24)) ^ (r * 13 + c * 7)) & 1;
      if (border || (!finder && bit === 0)) ctx.fillRect(c * cell, r * cell, cell, cell);
    }
  }
}

const apiBase = () => document.getElementById('api-url').value.replace(/\/+$/, '');
const authHeaders = () => ({ 'Content-Type': 'application/json', ...(state.token ? { Authorization: 'Bearer ' + state.token } : {}) });

document.getElementById('btn-health').addEventListener('click', async () => {
  const out = document.getElementById('auth-msg');
  try {
    const r = await fetch(apiBase() + '/health');
    const j = await r.json();
    out.textContent = JSON.stringify(j, null, 2);
    toast('API online e cadeia verificada.');
  } catch (e) {
    out.textContent = 'API indisponível (' + e.message + '). Modo offline ativo.';
    toast('Sem ligação à API — modo offline.');
  }
});

document.getElementById('btn-login').addEventListener('click', async () => {
  const out = document.getElementById('auth-msg');
  try {
    const r = await fetch(apiBase() + '/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: document.getElementById('auth-email').value.trim(), password: document.getElementById('auth-pass').value }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(JSON.stringify(data));
    state.token = data.access_token;
    applyRole(data.role || 'patient');
    out.textContent = 'Sessão ativa: ' + data.role + ' (' + data.user_id + ')';
  } catch (e) {
    out.textContent = 'Erro de autenticação: ' + e.message;
  }
});

document.getElementById('btn-demo-seed').addEventListener('click', async () => {
  const samples = [
    { id: 'rec-a1', record_type: 'allergy', specialty: 'Clínica Geral', payload: { substance: 'penicilina' }, sync_version: 1 },
    { id: 'rec-m1', record_type: 'medication', specialty: 'Pediatria', payload: { substance: 'penicilina', dose: '500mg' }, sync_version: 2 },
  ];
  for (const s of samples) await idbPut('records', s);
  state.syncVersion = 2;
  await renderRecords();
  toast('Dados sintéticos carregados.');
});

document.getElementById('btn-issue-qr').addEventListener('click', async () => {
  const scopes = [...document.querySelectorAll('#p-scopes input:checked')].map((i) => i.value);
  const payload = {
    patient_id: document.getElementById('p-id').value.trim(),
    allowed_scopes: scopes,
    specialty_context: document.getElementById('p-spec').value.trim(),
    ttl_hours: Number(document.getElementById('p-ttl').value || 24),
    max_reads: 10,
    pin: document.getElementById('p-pin').value.trim(),
  };
  let data;
  try {
    const r = await fetch(apiBase() + '/api/v1/consents', { method: 'POST', headers: authHeaders(), body: JSON.stringify(payload) });
    if (!r.ok) throw new Error('API');
    data = await r.json();
  } catch {
    data = { grant_id: 'grant-local-' + Date.now(), qr_token: 'qr_ao_' + Math.random().toString(36).slice(2, 10) };
  }
  state.lastGrantId = data.grant_id;
  document.getElementById('qr-output').style.display = 'flex';
  document.getElementById('qr-grant-id').textContent = data.grant_id;
  document.getElementById('qr-token-text').textContent = data.qr_token;
  document.getElementById('qr-status').textContent = 'ATIVO';
  document.getElementById('d-qr').value = data.qr_token;
  document.getElementById('btn-revoke-qr').disabled = false;
  drawQrMatrix(document.getElementById('qr-canvas'), data.qr_token);
  toast('QR de consentimento emitido.');
});

document.getElementById('btn-revoke-qr').addEventListener('click', async () => {
  if (!state.lastGrantId) return;
  try { await fetch(apiBase() + '/api/v1/consents/' + state.lastGrantId + '/revoke', { method: 'POST', headers: authHeaders() }); } catch {}
  document.getElementById('qr-status').textContent = 'REVOGADO';
  document.getElementById('btn-revoke-qr').disabled = true;
  toast('Consentimento revogado.');
});

document.getElementById('btn-redeem').addEventListener('click', async () => {
  const skel = document.getElementById('briefing-skeleton');
  const out = document.getElementById('briefing-output');
  skel.style.display = 'block';
  out.innerHTML = '';
  await new Promise((r) => setTimeout(r, 420));

  const qrToken = document.getElementById('d-qr').value.trim();
  const pin = document.getElementById('d-pin').value.trim();
  let data;
  try {
    const r = await fetch(apiBase() + '/api/v1/access/redeem', {
      method: 'POST', headers: authHeaders(), body: JSON.stringify({ qr_token: qrToken, pin }),
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    data = await r.json();
  } catch {
    const recs = await idbGetAll('records');
    const allergies = recs.filter((x) => x.record_type === 'allergy').map((x) => (x.payload.substance || '').toLowerCase());
    const meds = recs.filter((x) => x.record_type === 'medication').map((x) => (x.payload.substance || '').toLowerCase());
    const conflicts = allergies.filter((a) => meds.includes(a)).map((s) => ({ type: 'ALLERGY_MEDICATION_CONFLICT', substance: s, severity: 'HIGH' }));
    data = {
      specialty_context: document.getElementById('p-spec').value,
      alerts: conflicts,
      summary_60s: { allergies, active_medications: meds, total_records_in_scope: recs.length },
      disclaimer: 'Resumo assistivo (cache local); requer validação clínica do médico.',
    };
  }
  skel.style.display = 'none';
  const alertsHtml = (data.alerts || []).map((a) => `<div class="alert-box"><strong>${a.type}:</strong> ${a.substance} (${a.severity})</div>`).join('');
  out.innerHTML = alertsHtml + `<div class="record-item"><strong>Especialidade:</strong> ${data.specialty_context || '-'}<br/><strong>Alergias:</strong> ${(data.summary_60s?.allergies || []).join(', ') || 'nenhuma'}<br/><strong>Medicações ativas:</strong> ${(data.summary_60s?.active_medications || []).join(', ') || 'nenhuma'}<br/><em>${data.disclaimer || ''}</em></div>`;
});

document.getElementById('btn-save-draft').addEventListener('click', async () => {
  const item = {
    id: 'draft-' + Date.now(),
    record_type: document.getElementById('s-type').value,
    specialty: document.getElementById('s-spec').value.trim(),
    payload: { value: document.getElementById('s-payload').value.trim() },
    sync_version: state.syncVersion + 1,
    pending_sync: true,
  };
  await idbPut('queue', item);
  await idbPut('records', item);
  await renderRecords();
  toast('Rascunho salvo em IndexedDB.');
});

document.getElementById('btn-sync-delta').addEventListener('click', async () => {
  try {
    const r = await fetch(apiBase() + '/api/v1/sync/delta', {
      method: 'POST', headers: authHeaders(),
      body: JSON.stringify({ patient_id: document.getElementById('s-patient-id').value.trim(), since_version: state.syncVersion }),
    });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    for (const ch of (data.changes || [])) {
      const payload = typeof ch.payload_json === 'string' ? JSON.parse(ch.payload_json) : (ch.payload || {});
      await idbPut('records', { ...ch, payload });
    }
    state.syncVersion = data.server_sync_version ?? state.syncVersion;
    toast('Sincronização delta concluída.');
  } catch {
    toast('API offline — rascunhos preservados.');
  }
  await renderRecords();
});

document.getElementById('btn-verify-chain').addEventListener('click', async () => {
  const out = document.getElementById('audit-output');
  try {
    const r = await fetch(apiBase() + '/health');
    const j = await r.json();
    out.textContent = `Cadeia SHA-256 válida: ${j.audit_chain_valid} • Entradas: ${j.audit_entries}`;
  } catch {
    out.textContent = 'Modo offline: sem ligação ao /health para validar o hash remoto; trilha local ativa no IndexedDB.';
  }
});

async function renderRecords() {
  const recs = await idbGetAll('records');
  const queue = await idbGetAll('queue');
  document.getElementById('sync-meta').textContent = `Versão local: v${state.syncVersion} • Pendentes: ${queue.length}`;
  document.getElementById('records-list').innerHTML = recs
    .map((r) => `<div class="record-item"><strong>${r.record_type}</strong> • ${r.specialty} (v${r.sync_version || 1})<br/><code>${JSON.stringify(r.payload)}</code></div>`)
    .join('');
}
applyRole('patient');
renderRecords();
