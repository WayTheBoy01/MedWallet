class ClinicalRecordItem {
  final String id;
  final String recordType;
  final String specialty;
  final String occurredAt;
  final Map<String, dynamic> payload;
  final bool verifiedByDoctor;
  final int syncVersion;

  ClinicalRecordItem({
    required this.id,
    required this.recordType,
    required this.specialty,
    required this.occurredAt,
    required this.payload,
    required this.verifiedByDoctor,
    required this.syncVersion,
  });

  factory ClinicalRecordItem.fromJson(Map<String, dynamic> j) {
    return ClinicalRecordItem(
      id: j['id']?.toString() ?? '',
      recordType: j['record_type']?.toString() ?? 'note',
      specialty: j['specialty']?.toString() ?? 'Geral',
      occurredAt: j['occurred_at']?.toString() ?? '',
      payload: Map<String, dynamic>.from(j['payload'] ?? {}),
      verifiedByDoctor: j['verified_by_doctor'] == true || j['verified_by_doctor'] == 1,
      syncVersion: (j['sync_version'] is int) ? j['sync_version'] : int.tryParse('${j['sync_version']}') ?? 1,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'record_type': recordType,
        'specialty': specialty,
        'occurred_at': occurredAt,
        'payload': payload,
        'verified_by_doctor': verifiedByDoctor,
        'sync_version': syncVersion,
      };
}

class ConsentGrantModel {
  final String grantId;
  final String qrToken;
  final String expiresAt;
  final List<String> scopes;
  final String specialtyContext;
  bool revoked;

  ConsentGrantModel({
    required this.grantId,
    required this.qrToken,
    required this.expiresAt,
    required this.scopes,
    required this.specialtyContext,
    this.revoked = false,
  });
}

class BriefingAlert {
  final String type;
  final String substance;
  final String severity;

  BriefingAlert({required this.type, required this.substance, required this.severity});

  factory BriefingAlert.fromJson(Map<String, dynamic> j) => BriefingAlert(
        type: j['type']?.toString() ?? 'ALERT',
        substance: j['substance']?.toString() ?? '',
        severity: j['severity']?.toString() ?? 'HIGH',
      );
}
