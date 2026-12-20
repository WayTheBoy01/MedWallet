import tempfile
import os
from services.api.app.core import MedWalletStore


def test_consent_lifecycle_and_conflict_detection():
    with tempfile.TemporaryDirectory() as tmp:
        db_file = os.path.join(tmp, "test.db")
        store = MedWalletStore(db_file)

        p = store.register_user("paciente@example.com", "SenhaSegura123", "patient")
        d = store.register_user("medico@example.com", "SenhaMed123", "doctor", specialty="Cardiologia", crm_license="CRM-AO-001")
        pid = p["patient_id"]

        store.add_record(pid, "allergy", "Clinica Geral", {"substance": "penicilina"}, verified_by_doctor=True, actor_user_id=d["user_id"])
        store.add_record(pid, "medication", "Pediatria", {"substance": "penicilina", "dose": "500mg"}, verified_by_doctor=True, actor_user_id=d["user_id"])

        grant = store.issue_consent(pid, ["allergies", "medications"], "Cardiologia", ttl_hours=2, max_reads=2, pin="998877")
        briefing = store.redeem_and_briefing(grant["qr_token"], "998877", d["user_id"])
        assert len(briefing["alerts"]) == 1
        assert briefing["alerts"][0]["type"] == "ALLERGY_MEDICATION_CONFLICT"

        store.revoke_consent(grant["grant_id"], p["user_id"])
        try:
            store.redeem_and_briefing(grant["qr_token"], "998877", d["user_id"])
            assert False, "Expected revoked consent to fail"
        except PermissionError:
            pass

        ok, count = store.verify_audit_chain()
        assert ok and count >= 5


if __name__ == "__main__":
    test_consent_lifecycle_and_conflict_detection()
    print("OK: All security and clinical rule tests passed.")
