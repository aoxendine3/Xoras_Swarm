import 'package:hive_flutter/hive_flutter.dart';

part 'agent.g.dart';

@HiveType(typeId: 0)
class XorasAgent extends HiveObject {
  @HiveField(0)
  final String id;
  @HiveField(1)
  final String name;
  @HiveField(2)
  String status;
  @HiveField(3)
  DateTime lastExecuted;
  @HiveField(4)
  List<String> history;

  XorasAgent(this.id, this.name)
      : status = "Idle",
        lastExecuted = DateTime.now(),
        history = [];

  Future<void> execute(String command, Function(String) onLog) async {
    status = "Executing";
    await save();
    onLog("⚡ $name → $command");

    // Real simulated logic with realistic delays + chaining
    await Future.delayed(Duration(milliseconds: 400 + (id.hashCode % 600)));

    final result = "✅ $name completed: $command";
    status = "Complete";
    lastExecuted = DateTime.now();
    history.add(result);
    if (history.length > 50) history.removeAt(0);

    await save();
    onLog(result);

    // Autonomous chaining
    if (name.contains("Concierge") || name.contains("Scout")) {
      onLog("🔄 Auto-chaining Deal Maker & Xoras Scout");
    }
  }
}
