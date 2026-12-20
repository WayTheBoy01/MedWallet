import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/clinical_models.dart';

class OfflineCacheStore {
  static const _recordsKey = 'mw_offline_records';
  static const _queueKey = 'mw_pending_sync_queue';
  static const _versionKey = 'mw_sync_version';

  Future<List<ClinicalRecordItem>> getRecords() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_recordsKey);
    if (raw == null) return [];
    final list = jsonDecode(raw) as List;
    return list.map((e) => ClinicalRecordItem.fromJson(Map<String, dynamic>.from(e))).toList();
  }

  Future<void> saveRecords(List<ClinicalRecordItem> items, int latestVersion) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_recordsKey, jsonEncode(items.map((e) => e.toJson()).toList()));
    await prefs.setInt(_versionKey, latestVersion);
  }

  Future<int> getSyncVersion() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getInt(_versionKey) ?? 0;
  }

  Future<void> enqueueDraft(Map<String, dynamic> draft) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_queueKey);
    final queue = raw == null ? <dynamic>[] : List<dynamic>.from(jsonDecode(raw));
    queue.add(draft);
    await prefs.setString(_queueKey, jsonEncode(queue));
  }

  Future<int> pendingCount() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_queueKey);
    if (raw == null) return 0;
    return (jsonDecode(raw) as List).length;
  }
}
