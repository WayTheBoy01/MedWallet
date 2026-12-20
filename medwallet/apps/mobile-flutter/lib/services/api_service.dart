import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../models/clinical_models.dart';

class MedWalletApiService {
  final String baseUrl;
  String? _token;
  String? _role;
  String? _userId;

  MedWalletApiService({this.baseUrl = 'http://10.0.2.2:8000'});

  String? get role => _role;
  String? get userId => _userId;
  bool get isAuthenticated => _token != null;

  Future<void> loadSession() async {
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString('mw_token');
    _role = prefs.getString('mw_role');
    _userId = prefs.getString('mw_user_id');
  }

  Future<void> login(String email, String password) async {
    final res = await http.post(
      Uri.parse('$baseUrl/api/v1/auth/login'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'email': email, 'password': password}),
    );
    if (res.statusCode != 200) {
      throw Exception('Falha no login (${res.statusCode}): ${res.body}');
    }
    final data = jsonDecode(res.body) as Map<String, dynamic>;
    _token = data['access_token'] as String;
    _role = data['role'] as String;
    _userId = data['user_id'] as String;

    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('mw_token', _token!);
    await prefs.setString('mw_role', _role!);
    await prefs.setString('mw_user_id', _userId!);
  }

  Map<String, String> _headers() => {
        'Content-Type': 'application/json',
        if (_token != null) 'Authorization': 'Bearer $_token',
      };

  Future<ConsentGrantModel> issueConsent({
    required String patientId,
    required List<String> scopes,
    required String specialtyContext,
    required String pin,
    int ttlHours = 24,
    int maxReads = 10,
  }) async {
    final res = await http.post(
      Uri.parse('$baseUrl/api/v1/consents'),
      headers: _headers(),
      body: jsonEncode({
        'patient_id': patientId,
        'allowed_scopes': scopes,
        'specialty_context': specialtyContext,
        'ttl_hours': ttlHours,
        'max_reads': maxReads,
        'pin': pin,
      }),
    );
    if (res.statusCode != 200) throw Exception('Erro ao emitir QR: ${res.body}');
    final d = jsonDecode(res.body) as Map<String, dynamic>;
    return ConsentGrantModel(
      grantId: d['grant_id'] as String,
      qrToken: d['qr_token'] as String,
      expiresAt: d['expires_at'] as String,
      scopes: scopes,
      specialtyContext: specialtyContext,
    );
  }

  Future<void> revokeConsent(String grantId) async {
    final res = await http.post(Uri.parse('$baseUrl/api/v1/consents/$grantId/revoke'), headers: _headers());
    if (res.statusCode != 200) throw Exception('Erro ao revogar: ${res.body}');
  }

  Future<Map<String, dynamic>> redeemBriefing(String qrToken, String pin) async {
    final res = await http.post(
      Uri.parse('$baseUrl/api/v1/access/redeem'),
      headers: _headers(),
      body: jsonEncode({'qr_token': qrToken, 'pin': pin}),
    );
    if (res.statusCode != 200) throw Exception('Acesso negado (${res.statusCode}): ${res.body}');
    return jsonDecode(res.body) as Map<String, dynamic>;
  }

  Future<List<ClinicalRecordItem>> syncDelta(String patientId, int sinceVersion) async {
    final res = await http.post(
      Uri.parse('$baseUrl/api/v1/sync/delta'),
      headers: _headers(),
      body: jsonEncode({'patient_id': patientId, 'since_version': sinceVersion}),
    );
    if (res.statusCode != 200) throw Exception('Falha sync delta: ${res.body}');
    final d = jsonDecode(res.body) as Map<String, dynamic>;
    final changes = (d['changes'] as List? ?? []);
    return changes.map((e) {
      final map = Map<String, dynamic>.from(e as Map);
      if (map['payload'] == null && map['payload_json'] is String) {
        map['payload'] = jsonDecode(map['payload_json']);
      }
      return ClinicalRecordItem.fromJson(map);
    }).toList();
  }
}
