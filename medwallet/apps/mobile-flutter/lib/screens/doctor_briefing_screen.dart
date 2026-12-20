import 'package:flutter/material.dart';
import '../services/api_service.dart';

class DoctorBriefingScreen extends StatefulWidget {
  final MedWalletApiService api;
  final bool demoMode;
  const DoctorBriefingScreen({super.key, required this.api, this.demoMode = false});

  @override
  State<DoctorBriefingScreen> createState() => _DoctorBriefingScreenState();
}

class _DoctorBriefingScreenState extends State<DoctorBriefingScreen> {
  final _qrCtrl = TextEditingController();
  final _pinCtrl = TextEditingController(text: '998877');
  Map<String, dynamic>? _briefing;
  String? _error;

  Future<void> _redeem() async {
    setState(() {
      _error = null;
      _briefing = null;
    });
    try {
      if (widget.demoMode) {
        setState(() {
          _briefing = {
            'specialty_context': 'Cardiologia',
            'alerts': [
              {'type': 'ALLERGY_MEDICATION_CONFLICT', 'substance': 'penicilina', 'severity': 'HIGH'}
            ],
            'summary_60s': {
              'allergies': ['penicilina'],
              'active_medications': ['penicilina', 'losartana'],
              'total_records_in_scope': 3,
            },
            'disclaimer': 'Resumo assistivo; requer validação clínica do médico.',
          };
        });
        return;
      }
      final res = await widget.api.redeemBriefing(_qrCtrl.text.trim(), _pinCtrl.text.trim());
      setState(() => _briefing = res);
    } catch (e) {
      setState(() => _error = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    final alerts = (_briefing?['alerts'] as List?) ?? [];
    final summary = (_briefing?['summary_60s'] as Map?) ?? {};
    return Scaffold(
      appBar: AppBar(title: const Text('Consulta Médica • Briefing 60s')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(controller: _qrCtrl, decoration: const InputDecoration(labelText: 'Token do QR Code', border: OutlineInputBorder())),
          const SizedBox(height: 10),
          TextField(controller: _pinCtrl, decoration: const InputDecoration(labelText: 'PIN do Paciente', border: OutlineInputBorder())),
          const SizedBox(height: 12),
          FilledButton.icon(onPressed: _redeem, icon: const Icon(Icons.search), label: const Text('Extrair Histórico & Briefing')),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Card(color: Colors.red.shade900, child: Padding(padding: const EdgeInsets.all(12), child: Text(_error!))),
          ],
          if (_briefing != null) ...[
            const SizedBox(height: 16),
            ...alerts.map((a) => Card(
                  color: Colors.red.shade900,
                  child: ListTile(
                    leading: const Icon(Icons.warning_amber_rounded, color: Colors.amber),
                    title: Text('${a['type']} • ${a['substance']}'),
                    subtitle: Text('Severidade: ${a['severity']}'),
                  ),
                )),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Especialidade: ${_briefing!['specialty_context']}', style: const TextStyle(fontWeight: FontWeight.bold)),
                    const SizedBox(height: 6),
                    Text('Alergias: ${(summary['allergies'] as List? ?? []).join(', ')}'),
                    Text('Medicação ativa: ${(summary['active_medications'] as List? ?? []).join(', ')}'),
                    Text('Registos no escopo: ${summary['total_records_in_scope'] ?? 0}'),
                    const Divider(),
                    Text('${_briefing!['disclaimer']}', style: const TextStyle(fontStyle: FontStyle.italic)),
                  ],
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
