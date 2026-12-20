import 'package:flutter/material.dart';
import '../services/api_service.dart';
import 'patient_wallet_screen.dart';
import 'doctor_briefing_screen.dart';
import 'offline_records_screen.dart';

class HomeShell extends StatefulWidget {
  final MedWalletApiService api;
  final bool demoMode;
  const HomeShell({super.key, required this.api, this.demoMode = false});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _idx = 0;

  @override
  Widget build(BuildContext context) {
    final screens = [
      PatientWalletScreen(api: widget.api, demoMode: widget.demoMode),
      DoctorBriefingScreen(api: widget.api, demoMode: widget.demoMode),
      OfflineRecordsScreen(api: widget.api, demoMode: widget.demoMode),
    ];

    return Scaffold(
      body: screens[_idx],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _idx,
        onDestinationSelected: (i) => setState(() => _idx = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.qr_code_2), label: 'Carteira QR'),
          NavigationDestination(icon: Icon(Icons.medical_information), label: 'Médico 60s'),
          NavigationDestination(icon: Icon(Icons.sync), label: 'Offline Sync'),
        ],
      ),
    );
  }
}
