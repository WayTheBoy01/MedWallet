from __future__ import annotations
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import time
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

DB_PATH = os.environ.get("MEDWALLET_DB", "medwallet.db")
JWT_SECRET = os.environ.get("MEDWALLET_SECRET", "dev-secret-change-in-prod")


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def iso_now() -> str:
    return utc_now().isoformat()


def sha256_hex(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000).hex()
    return f"{salt}${digest}"


def verify_password(password: str, stored: str) -> bool:
    salt, digest = stored.split("$", 1)
    candidate = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000).hex()
    return hmac.compare_digest(candidate, digest)


def create_token(user_id: str, role: str, ttl_seconds: int = 3600) -> str:
    payload = {"sub": user_id, "role": role, "exp": int(time.time()) + ttl_seconds}
    raw = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    sig = hmac.new(JWT_SECRET.encode("utf-8"), raw, hashlib.sha256).hexdigest()
    import base64
    return base64.urlsafe_b64encode(raw).decode() + "." + sig


def verify_token(token: str) -> dict[str, Any]:
    import base64
    body, sig = token.split(".", 1)
    raw = base64.urlsafe_b64decode(body.encode())
    expected = hmac.new(JWT_SECRET.encode("utf-8"), raw, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected):
        raise PermissionError("Invalid token signature")
    payload = json.loads(raw.decode("utf-8"))
    if payload["exp"] < int(time.time()):
        raise PermissionError("Token expired")
    return payload


class MedWalletStore:
    def __init__(self, db_path: str = DB_PATH):
        self.db_path = db_path
        self.conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self._init_schema()

    def _init_schema(self) -> None:
        migration_file = os.path.join(os.path.dirname(__file__), "../../../infra/migrations/001_init.sql")
        if os.path.exists(migration_file):
            with open(migration_file, "r", encoding="utf-8") as f:
                self.conn.executescript(f.read())
        self.conn.commit()

    def append_audit(self, actor_user_id: str | None, patient_id: str, grant_id: str | None, action: str, metadata: dict[str, Any]) -> dict[str, Any]:
        row = self.conn.execute("SELECT entry_hash FROM audit_logs ORDER BY id DESC LIMIT 1").fetchone()
        prev_hash = row["entry_hash"] if row else "GENESIS"
        created_at = iso_now()
        meta_str = json.dumps(metadata, sort_keys=True)
        entry_hash = sha256_hex(f"{prev_hash}|{actor_user_id}|{patient_id}|{grant_id}|{action}|{meta_str}|{created_at}")
        cur = self.conn.execute(
            """INSERT INTO audit_logs (actor_user_id, patient_id, grant_id, action, metadata_json, prev_hash, entry_hash, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (actor_user_id, patient_id, grant_id, action, meta_str, prev_hash, entry_hash, created_at),
        )
        self.conn.commit()
        return {"id": cur.lastrowid, "prev_hash": prev_hash, "entry_hash": entry_hash, "action": action}

    def verify_audit_chain(self) -> tuple[bool, int]:
        rows = self.conn.execute("SELECT * FROM audit_logs ORDER BY id ASC").fetchall()
        prev_hash = "GENESIS"
        for r in rows:
            expected = sha256_hex(
                f"{prev_hash}|{r['actor_user_id']}|{r['patient_id']}|{r['grant_id']}|{r['action']}|{r['metadata_json']}|{r['created_at']}"
            )
            if r["prev_hash"] != prev_hash or r["entry_hash"] != expected:
                return False, r["id"]
            prev_hash = r["entry_hash"]
        return True, len(rows)

    def register_user(self, email: str, password: str, role: str, specialty: str | None = None, crm_license: str | None = None) -> dict[str, Any]:
        user_id = str(uuid.uuid4())
        now = iso_now()
        self.conn.execute(
            "INSERT INTO users (id, role, email, password_hash, crm_license, specialty, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (user_id, role, email.lower().strip(), hash_password(password), crm_license, specialty, now),
        )
        patient_id = None
        if role == "patient":
            patient_id = str(uuid.uuid4())
            self.conn.execute(
                "INSERT INTO patients (id, user_id, blood_type, birth_year, created_at) VALUES (?, ?, ?, ?, ?)",
                (patient_id, user_id, None, None, now),
            )
        self.conn.commit()
        return {"user_id": user_id, "patient_id": patient_id, "role": role}

    def add_record(self, patient_id: str, record_type: str, specialty: str, payload: dict[str, Any], verified_by_doctor: bool = False, actor_user_id: str | None = None) -> dict[str, Any]:
        rec_id = str(uuid.uuid4())
        now = iso_now()
        row = self.conn.execute("SELECT COALESCE(MAX(sync_version), 0) AS v FROM clinical_records WHERE patient_id = ?", (patient_id,)).fetchone()
        version = int(row["v"]) + 1
        self.conn.execute(
            """INSERT INTO clinical_records (id, patient_id, record_type, specialty, occurred_at, payload_json, verified_by_doctor, sync_version, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (rec_id, patient_id, record_type, specialty, now, json.dumps(payload), 1 if verified_by_doctor else 0, version, now),
        )
        self.conn.commit()
        self.append_audit(actor_user_id, patient_id, None, "RECORD_CREATED", {"record_id": rec_id, "record_type": record_type, "specialty": specialty})
        return {"id": rec_id, "sync_version": version}

    def issue_consent(self, patient_id: str, allowed_scopes: list[str], specialty_context: str, ttl_hours: int = 24, max_reads: int = 10, pin: str = "123456") -> dict[str, Any]:
        grant_id = str(uuid.uuid4())
        qr_token = f"qr_{secrets.token_urlsafe(18)}"
        expires_at = (utc_now() + timedelta(hours=ttl_hours)).isoformat()
        self.conn.execute(
            """INSERT INTO consent_grants (id, patient_id, qr_token, pin_hash, allowed_scopes_json, specialty_context, expires_at, max_reads, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (grant_id, patient_id, qr_token, sha256_hex(pin), json.dumps(allowed_scopes), specialty_context, expires_at, max_reads, iso_now()),
        )
        self.conn.commit()
        self.append_audit(patient_id, patient_id, grant_id, "CONSENT_ISSUED", {"scopes": allowed_scopes, "specialty": specialty_context})
        return {"grant_id": grant_id, "qr_token": qr_token, "expires_at": expires_at}

    def revoke_consent(self, grant_id: str, patient_user_id: str) -> None:
        row = self.conn.execute("SELECT patient_id FROM consent_grants WHERE id = ?", (grant_id,)).fetchone()
        if not row:
            raise KeyError("Grant not found")
        self.conn.execute("UPDATE consent_grants SET revoked_at = ? WHERE id = ?", (iso_now(), grant_id))
        self.conn.commit()
        self.append_audit(patient_user_id, row["patient_id"], grant_id, "CONSENT_REVOKED", {})

    def redeem_and_briefing(self, qr_token: str, pin: str, doctor_user_id: str) -> dict[str, Any]:
        grant = self.conn.execute("SELECT * FROM consent_grants WHERE qr_token = ?", (qr_token,)).fetchone()
        if not grant:
            raise PermissionError("Invalid QR token")
        if grant["revoked_at"] is not None:
            self.append_audit(doctor_user_id, grant["patient_id"], grant["id"], "ACCESS_DENIED_REVOKED", {})
            raise PermissionError("Consent revoked")
        if datetime.fromisoformat(grant["expires_at"]) < utc_now():
            self.append_audit(doctor_user_id, grant["patient_id"], grant["id"], "ACCESS_DENIED_EXPIRED", {})
            raise PermissionError("Consent expired")
        if grant["reads_count"] >= grant["max_reads"]:
            self.append_audit(doctor_user_id, grant["patient_id"], grant["id"], "ACCESS_DENIED_MAX_READS", {})
            raise PermissionError("Max reads exceeded")
        if not hmac.compare_digest(grant["pin_hash"], sha256_hex(pin)):
            self.append_audit(doctor_user_id, grant["patient_id"], grant["id"], "ACCESS_DENIED_PIN", {})
            raise PermissionError("Invalid PIN")

        new_reads = grant["reads_count"] + 1
        self.conn.execute("UPDATE consent_grants SET reads_count = ? WHERE id = ?", (new_reads, grant["id"]))
        self.conn.commit()

        scopes = set(json.loads(grant["allowed_scopes_json"]))
        scope_to_type = {
            "allergies": "allergy",
            "medications": "medication",
            "labs": "lab_result",
            "encounters": "encounter",
            "imaging": "imaging",
            "notes": "note",
        }
        allowed_types = [scope_to_type[s] for s in scopes if s in scope_to_type]
        if not allowed_types:
            records = []
        else:
            placeholders = ",".join("?" for _ in allowed_types)
            records = self.conn.execute(
                f"SELECT * FROM clinical_records WHERE patient_id = ? AND record_type IN ({placeholders}) ORDER BY occurred_at DESC",
                (grant["patient_id"], *allowed_types),
            ).fetchall()

        allergies = []
        medications = []
        citations = []
        for r in records:
            payload = json.loads(r["payload_json"])
            citations.append({"record_id": r["id"], "type": r["record_type"], "specialty": r["specialty"], "date": r["occurred_at"]})
            if r["record_type"] == "allergy":
                allergies.append(payload.get("substance", "").lower())
            elif r["record_type"] == "medication":
                medications.append(payload.get("substance", "").lower())

        conflicts = []
        for allergy in set(allergies):
            if allergy and allergy in medications:
                conflicts.append({"type": "ALLERGY_MEDICATION_CONFLICT", "substance": allergy, "severity": "HIGH"})

        self.append_audit(doctor_user_id, grant["patient_id"], grant["id"], "BRIEFING_READ", {"reads_count": new_reads, "records_returned": len(records)})
        return {
            "grant_id": grant["id"],
            "specialty_context": grant["specialty_context"],
            "alerts": conflicts,
            "summary_60s": {
                "allergies": sorted(set(allergies)),
                "active_medications": sorted(set(medications)),
                "total_records_in_scope": len(records),
                "citations": citations,
            },
            "disclaimer": "Resumo assistivo; requer validacao clinica do medico.",
        }
