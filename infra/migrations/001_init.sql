CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('patient','doctor','staff','admin')),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  crm_license TEXT,
  specialty TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS patients (
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE NOT NULL REFERENCES users(id),
  blood_type TEXT,
  birth_year INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS clinical_records (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id),
  record_type TEXT NOT NULL CHECK (record_type IN ('encounter','allergy','medication','lab_result','imaging','note')),
  specialty TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  verified_by_doctor INTEGER NOT NULL DEFAULT 0,
  sync_version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS consent_grants (
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id),
  qr_token TEXT UNIQUE NOT NULL,
  pin_hash TEXT NOT NULL,
  allowed_scopes_json TEXT NOT NULL,
  specialty_context TEXT,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  reads_count INTEGER NOT NULL DEFAULT 0,
  max_reads INTEGER NOT NULL DEFAULT 20,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_user_id TEXT,
  patient_id TEXT NOT NULL,
  grant_id TEXT,
  action TEXT NOT NULL,
  metadata_json TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);
