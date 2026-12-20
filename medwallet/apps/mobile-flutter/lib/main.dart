import 'package:flutter/material.dart';
import 'services/api_service.dart';
import 'screens/login_screen.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final api = MedWalletApiService();
  await api.loadSession();
  runApp(MedWalletApp(api: api));
}

class MedWalletApp extends StatelessWidget {
  final MedWalletApiService api;
  const MedWalletApp({super.key, required this.api});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'MedWallet',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF0EA5E9), brightness: Brightness.dark),
        useMaterial3: true,
      ),
      home: LoginScreen(api: api),
    );
  }
}
