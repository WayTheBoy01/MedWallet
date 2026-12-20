import 'package:flutter/material.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../models/clinical_models.dart';
import '../services/api_service.dart';

class PatientWalletScreen extends StatefulWidget {
  final MedWalletApiService api;
  final bool demoMode;
  const PatientWalletScreen({super.key, required this.api, this.demoMode = false});

  @override
  State<PatientWalletScreen> createState() => _PatientWalletScreenState();
}

class _PatientWalletScreenState extends State<PatientWalletScreen> {
  final _patientIdCtrl = TextEditingController(text: 'patient-demo-001');
  final _specialtyCtrl = TextEditingController(text: 'Cardiologia');
  final _pinCtrl = TextEditingController(text: '998877');
  final Set<String> _scopes = {'allergies', 'medications', 'labs'};
  ConsentGrantModel? _activeGrant;
  String? _status;

  Future<void> _generateQr() async {
    try {
      if (widget.demoMode) {
        setState(() {
          _activeGrant = ConsentGrantModel(
            grantId: 'grant-demo-01',
            qrToken: 'qr_demo_${DateTime.now().millisecondsSinceEpoch}',
            expiresAt: '24h',
            scopes: _scopes.toList(),
            specialtyContext: _specialtyCtrl.text.trim(),
          );
          _status = 'QR local gerado (modo demonstração).';
        });
        return;
      }
      final g = await widget.api.issueConsent(
        patientId: _patientIdCtrl.text.trim(),
        scopes: _scopes.toList(),
        specialtyContext: _specialtyCtrl.text.trim(),
        pin: _pinCtrl.text.trim(),
      );
      setState(() {
        _activeGrant = g;
        _status = 'Consentimento ativo até ${g.expiresAt}';
      });
    } catch (e) {
      setState(() => _status = e.toString());
    }
  }

  Future<void> _revoke() async {
    if (_activeGrant == null) return;
    try {
      if (!widget.demoMode) {
        await widget.api.revokeConsent(_activeGrant!.grantId);
      }
      setState(() {
        _activeGrant!.revoked = true;
        _status = 'Acesso revogado imediatamente.';
      });
    } catch (e) {
      setState(() => _status = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    const allScopes = ['allergies', 'medications', 'labs', 'encounters', 'imaging'];
    return Scaffold(
      appBar: AppBar(title: const Text('Carteira do Paciente • QR Zero-Trust')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(controller: _patientIdCtrl, decoration: const InputDecoration(labelText: 'ID do Paciente', border: OutlineInputBorder())),
          const SizedBox(height: 10),
          TextField(controller: _specialtyCtrl, decoration: const InputDecoration(labelText: 'Especialidade destino', border: OutlineInputBorder())),
          const SizedBox(height: 10),
          TextField(controller: _pinCtrl, decoration: const InputDecoration(labelText: 'PIN de confirmação (6 dígitos)', border: OutlineInputBorder())),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            children: allScopes.map((s) {
              final selected = _scopes.contains(s);
              return FilterChip(
                label: Text(s),
                selected: selected,
                onSelected: (v) => setState(() => v ? _scopes.add(s) : _scopes.remove(s)),
              );
            }).toList(),
          ),
          const SizedBox(height: 14),
          FilledButton.icon(onPressed: _generateQr, icon: const Icon(Icons.qr_code), label: const Text('Emitir QR de Consentimento')),
          if (_status != null) ...[
            const SizedBox(height: 10),
            Text(_status!),
          ],
          if (_activeGrant != null) ...[
            const SizedBox(height: 16),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  children: [
                    QrImageView(data: _activeGrant!.qrToken, size: 190, backgroundColor: Colors.white),
                    const SizedBox(height: 8),
                    SelectableText(_activeGrant!.qrToken, style: const TextStyle(fontSize: 12)),
                    const SizedBox(height: 8),
                    Text(_activeGrant!.revoked ? 'STATUS: REVOGADO' : 'STATUS: ATIVO'),
                    const SizedBox(height: 8),
                    OutlinedButton.icon(
                      onPressed: _activeGrant!.revoked ? null : _revoke,
                      icon: const Icon(Icons.block),
                      label: const Text('Revogar Acesso Agora'),
                    ),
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
