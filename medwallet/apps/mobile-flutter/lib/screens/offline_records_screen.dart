import 'package:flutter/material.dart';
import '../models/clinical_models.dart';
import '../services/api_service.dart';
import '../services/offline_store.dart';

class OfflineRecordsScreen extends StatefulWidget {
  final MedWalletApiService api;
  final bool demoMode;
  const OfflineRecordsScreen({super.key, required this.api, this.demoMode = false});

  @override
  State<OfflineRecordsScreen> createState() => _OfflineRecordsScreenState();
}

class _OfflineRecordsScreenState extends State<OfflineRecordsScreen> {
  final _store = OfflineCacheStore();
  final _patientIdCtrl = TextEditingController(text: 'patient-demo-001');
  final _noteCtrl = TextEditingController();
  List<ClinicalRecordItem> _records = [];
  int _pending = 0;
  int _version = 0;
  String? _status;

  @override
  void initState() {
    super.initState();
    _reloadLocal();
  }

  Future<void> _reloadLocal() async {
    final recs = await _store.getRecords();
    final p = await _store.pendingCount();
    final v = await _store.getSyncVersion();
    if (mounted) {
      setState(() {
        _records = recs;
        _pending = p;
        _version = v;
      });
    }
  }

  Future<void> _saveOfflineDraft() async {
    if (_noteCtrl.text.trim().isEmpty) return;
    await _store.enqueueDraft({
      'patient_id': _patientIdCtrl.text.trim(),
      'record_type': 'note',
      'specialty': 'Triagem Offline',
      'payload': {'note': _noteCtrl.text.trim()},
    });
    _noteCtrl.clear();
    await _reloadLocal();
    setState(() => _status = 'Rascunho salvo em cache offline.');
  }

  Future<void> _syncNow() async {
    try {
      if (widget.demoMode) {
        final demo = [
          ClinicalRecordItem(
            id: 'rec-1',
            recordType: 'allergy',
            specialty: 'Clínica Geral',
            occurredAt: '2026-12-01',
            payload: {'substance': 'penicilina'},
            verifiedByDoctor: true,
            syncVersion: _version + 1,
          ),
        ];
        await _store.saveRecords(demo, _version + 1);
        await _reloadLocal();
        setState(() => _status = 'Sincronização demo concluída.');
        return;
      }
      final items = await widget.api.syncDelta(_patientIdCtrl.text.trim(), _version);
      final merged = [..._records, ...items];
      final newVer = items.isNotEmpty ? items.last.syncVersion : _version;
      await _store.saveRecords(merged, newVer);
      await _reloadLocal();
      setState(() => _status = 'Sincronizados ${items.length} novos registos.');
    } catch (e) {
      setState(() => _status = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Modo Offline-First • Delta Sync')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            child: ListTile(
              title: Text('Versão local: v$_version • Pendentes: $_pending'),
              trailing: FilledButton.icon(onPressed: _syncNow, icon: const Icon(Icons.cloud_sync), label: const Text('Sync')),
            ),
          ),
          const SizedBox(height: 10),
          TextField(controller: _patientIdCtrl, decoration: const InputDecoration(labelText: 'ID do Paciente', border: OutlineInputBorder())),
          const SizedBox(height: 10),
          TextField(controller: _noteCtrl, decoration: const InputDecoration(labelText: 'Nota clínica offline (rascunho)', border: OutlineInputBorder())),
          const SizedBox(height: 10),
          OutlinedButton.icon(onPressed: _saveOfflineDraft, icon: const Icon(Icons.save), label: const Text('Guardar Rascunho Offline')),
          if (_status != null) ...[
            const SizedBox(height: 8),
            Text(_status!),
          ],
          const SizedBox(height: 14),
          ..._records.map((r) => Card(
                child: ListTile(
                  title: Text('${r.recordType} • ${r.specialty}'),
                  subtitle: Text('${r.payload}'),
                  trailing: Text('v${r.syncVersion}'),
                ),
              )),
        ],
      ),
    );
  }
}
