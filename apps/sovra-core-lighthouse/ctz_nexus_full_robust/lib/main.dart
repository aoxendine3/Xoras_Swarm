import 'package:flutter/material.dart';
import 'core/sovereign_core.dart';

void main() {
  runApp(const CTZNexusFullSuite());
}

class CTZNexusFullSuite extends StatelessWidget {
  const CTZNexusFullSuite({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'CTZ Nexus • Xoras Owner',
    theme: ThemeData.dark().copyWith(primaryColor: Colors.amber, scaffoldBackgroundColor: Colors.black87),
    home: const XorasGate(),
    debugShowCheckedModeBanner: false,
  );
}
