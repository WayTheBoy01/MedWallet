const state = { token: null, role: 'patient', lastGrantId: null, syncVersion: 0 };

const ROLE_LABELS = {
  patient: 'Paciente',
  doctor: 'Médico',
  staff: 'Triagem',
  admin: 'Admin',
};

function notify(message, icon = 'fa-circle-info') {
  const root = document.getElementById('toast-root');
  const el = document.createElement('div');
  el.className = 'toast';
  el.innerHTML = `<i class="fa-solid ${icon}"></i><span>${message}</span>`;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function hideSplash() {
  const s = document.getElementById('splash-screen');
  if (s) s.classList.add('hidden');
}
window.addEventListener('load', () => setTimeout(hideSplash, 1100));
document.getElementById('btn-replay-splash')?.addEventListener('click', () => {
  const s = document.getElementById('splash-screen');
  s.classList.remove('hidden');
  setTimeout(hideSplash, 1350);
});

function setNetStatus() {
  const pill = document.getElementById('net-pill');
  const label = document.getElementById('net-label');
  const online = navigator.onLine;
  label.textContent = online ? 'Ligado' : 'Sem rede';
  pill.classList.toggle('offline', !online);
}
window.addEventListener('online', () => { setNetStatus(); notify('Ligação restabelecida.', 'fa-wifi'); });
window.addEventListener('offline', () => { setNetStatus(); notify('A trabalhar em modo local.', 'fa-cloud-slash'); });
setNetStatus();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

function applyRole(role) {
  state.role = role;
  document.body.dataset.role = role;
  document.getElementById('role-label').textContent = ROLE_LABELS[role] || role;
  document.querySelectorAll('.seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.role === role));

  let firstAllowed = null;
  document.querySelectorAll('.nav-item').forEach((btn) => {
    const allowed = (btn.dataset.roles || '').split(',').includes(role);
    btn.disabled = !allowed;
    if (allowed && !firstAllowed) firstAllowed = btn.dataset.tab;
  });

  const active = document.querySelector('.nav-item.active');
  if (!active || active.disabled) switchTab(firstAllowed || 'auth');
}

function switchTab(tabId) {
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabId && !b.disabled));
  document.querySelectorAll('.panel').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + tabId));
}

document.querySelectorAll('.seg-btn').forEach((b) => b.addEventListener('click', () => { applyRole(b.dataset.role); notify('Perfil: ' + ROLE_LABELS[b.dataset.role]); }));
document.querySelectorAll('.nav-item').forEach((b) => b.addEventListener('click', () => { if (!b.disabled) switchTab(b.dataset.tab); }));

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
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#1D1D1F';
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
    out.textContent = JSON.stringify(await r.json(), null, 2);
    notify('Serviço disponível.', 'fa-circle-check');
  } catch (e) {
    out.textContent = 'Sem ligação ao servidor (' + e.message + '). Os dados locais continuam acessíveis.';
    notify('Modo local ativo.', 'fa-database');
  }
});

document.getElementById('btn-login').addEventListener('click', async () => {
  const out = document.getElementById('auth-msg');
  try {
    const r = await fetch(apiBase() + '/api/v1/auth/login', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: document.getElementById('auth-email').value.trim(), password: document.getElementById('auth-pass').value }),
    });
    const data = await r.json();
    if (!r.ok) throw new Error(JSON.stringify(data));
    state.token = data.access_token;
    applyRole(data.role || 'patient');
    out.textContent = 'Sessão iniciada como ' + data.role + '.';
    notify('Sessão iniciada.', 'fa-check');
  } catch (e) {
    out.textContent = 'Não foi possível iniciar sessão: ' + e.message;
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
  notify('Exemplo clínico carregado.', 'fa-heart-pulse');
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
  document.getElementById('qr-status').textContent = 'Ativo';
  document.getElementById('d-qr').value = data.qr_token;
  document.getElementById('btn-revoke-qr').disabled = false;
  drawQrMatrix(document.getElementById('qr-canvas'), data.qr_token);
  notify('Código de acesso criado.', 'fa-qrcode');
});

document.getElementById('btn-revoke-qr').addEventListener('click', async () => {
  if (!state.lastGrantId) return;
  try { await fetch(apiBase() + '/api/v1/consents/' + state.lastGrantId + '/revoke', { method: 'POST', headers: authHeaders() }); } catch {}
  document.getElementById('qr-status').textContent = 'Encerrado';
  document.getElementById('btn-revoke-qr').disabled = true;
  notify('Acesso encerrado.', 'fa-shield-halved');
});

document.getElementById('btn-redeem').addEventListener('click', async () => {
  const skel = document.getElementById('briefing-skeleton');
  const out = document.getElementById('briefing-output');
  skel.style.display = 'block';
  out.innerHTML = '';
  await new Promise((r) => setTimeout(r, 450));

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
    const conflicts = allergies.filter((a) => meds.includes(a)).map((s) => ({ type: 'Atenção clínica: alergia e medicação coincidem', substance: s, severity: 'Elevada' }));
    data = {
      specialty_context: document.getElementById('p-spec').value,
      alerts: conflicts,
      summary_60s: { allergies, active_medications: meds, total_records_in_scope: recs.length },
      disclaimer: 'Apoio à consulta; a decisão clínica cabe sempre ao médico.',
    };
  }
  skel.style.display = 'none';
  const alertsHtml = (data.alerts || []).map((a) => `<div class="alert-clinical"><i class="fa-solid fa-triangle-exclamation"></i> <strong>${a.type}:</strong> ${a.substance} (${a.severity})</div>`).join('');
  out.innerHTML = alertsHtml + `<div class="record-row"><strong>Especialidade:</strong> ${data.specialty_context || '-'}<br/><strong>Alergias registadas:</strong> ${(data.summary_60s?.allergies || []).join(', ') || 'nenhuma'}<br/><strong>Medicação ativa:</strong> ${(data.summary_60s?.active_medications || []).join(', ') || 'nenhuma'}<br/><span class="note-text">${data.disclaimer || ''}</span></div>`;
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
  notify('Rascunho guardado no dispositivo.', 'fa-bookmark');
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
    notify('Sincronização concluída.', 'fa-rotate');
  } catch {
    notify('Sem ligação; rascunhos preservados.', 'fa-cloud-slash');
  }
  await renderRecords();
});

document.getElementById('btn-verify-chain').addEventListener('click', async () => {
  const out = document.getElementById('audit-output');
  try {
    const r = await fetch(apiBase() + '/health');
    const j = await r.json();
    out.textContent = `Integridade da cadeia: ${j.audit_chain_valid ? 'confirmada' : 'alerta'} • Registos auditados: ${j.audit_entries}`;
  } catch {
    out.textContent = 'Sem ligação ao servidor para confirmar o encadeamento remoto.';
  }
});

async function renderRecords() {
  const recs = await idbGetAll('records');
  const queue = await idbGetAll('queue');
  document.getElementById('sync-meta').textContent = `Versão local: v${state.syncVersion} • Pendentes de envio: ${queue.length}`;
  document.getElementById('records-list').innerHTML = recs
    .map((r) => `<div class="record-row"><strong>${r.record_type}</strong> · ${r.specialty} · v${r.sync_version || 1}<br/><span class="note-text">${JSON.stringify(r.payload)}</span></div>`)
    .join('');
}
applyRole('patient');
renderRecords();
