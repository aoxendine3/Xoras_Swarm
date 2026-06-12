import 'package:flutter/material.dart';
import 'package:hive_flutter/hive_flutter.dart';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'agent.dart';
import '../ui/sovereign_home.dart';

class XorasVanguard {
  static late Box<XorasAgent> agentBox;

  static Future<void> init() async {
    await Hive.initFlutter();
    Hive.registerAdapter(XorasAgentAdapter());
    agentBox = await Hive.openBox<XorasAgent>('sovereign_agents');
  }

  static List<XorasAgent> getAllAgents() {
    if (agentBox.isEmpty) {
      _seedAgents();
    }
    return agentBox.values.toList();
  }

  static void _seedAgents() {
    final names = [
      "Concierge Oracle", "Deal Maker", "CTZ Networker", "Legacy Guardian",
      "Tax Fortress", "Health Twin", "Event Architect", "Aviation Coordinator",
      "Xoras Scout", "Velocity Oracle", "Knowledge Vault", "Self-Heal Monitor"
    ];
    for (var name in names) {
      final agent = XorasAgent(DateTime.now().millisecondsSinceEpoch.toString(), name);
      agentBox.put(agent.id, agent);
    }
  }

  static Future<void> syncOffline() async {
    final connectivity = await Connectivity().checkConnectivity();
    if (connectivity.contains(ConnectivityResult.none)) return;
    // Simulate cloud sync (in production: encrypted API call)
  }
}
