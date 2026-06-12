import 'package:flutter/material.dart';
import '../core/sovereign_core.dart';
import '../core/agent.dart';

class XorasHome extends StatefulWidget {
  const XorasHome({super.key});
  @override State<XorasHome> createState() => _XorasHomeState();
}

class _XorasHomeState extends State<XorasHome> {
  List<XorasAgent> agents = [];
  String status = "Xoras Suite Online • Offline Sync Active";
  List<String> feed = [];
  int tab = 0;

  @override
  void initState() {
    super.initState();
    _loadAgents();
    XorasVanguard.syncOffline();
  }

  Future<void> _loadAgents() async {
    agents = XorasVanguard.getAllAgents();
    setState(() {});
  }

  void executeAgent(XorasAgent agent) async {
    setState(() => status = "${agent.name} executing (Real Logic)...");
    await agent.execute("Owner command: CTZ priority", (log) {
      setState(() => feed.insert(0, log));
      if (feed.length > 20) feed.removeLast();
    });
    setState(() => agents = XorasVanguard.getAllAgents());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text("CTZ Nexus • Full Xoras Suite")),
      body: Column(
        children: [
          Container(color: Colors.amber.withOpacity(0.2), padding: const EdgeInsets.all(12), child: Text(status)),
          Expanded(
            child: IndexedStack(
              index: tab,
              children: [
                // Agents Grid (Real Logic)
                GridView.builder(
                  padding: const EdgeInsets.all(16),
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 2, childAspectRatio: 1.1),
                  itemCount: agents.length,
                  itemBuilder: (c, i) => _buildAgentCard(agents[i]),
                ),
                // Live Trace
                ListView.builder(itemCount: feed.length, itemBuilder: (c, i) => ListTile(title: Text(feed[i]))),
                // 36 Options Panel
                SingleChildScrollView(
                  padding: const EdgeInsets.all(16),
                  child: Column(children: [
                    const Text("36 Xoras Options", style: TextStyle(fontSize: 24, color: Colors.amber)),
                    ...agents.expand((agent) => [
                      ListTile(title: Text("${agent.name} - Mode 1"), trailing: Switch(value: true, onChanged: (_) {})),
                      ListTile(title: Text("${agent.name} - Mode 2"), trailing: Switch(value: false, onChanged: (_) {})),
                      ListTile(title: Text("${agent.name} - Mode 3"), trailing: Switch(value: true, onChanged: (_) {})),
                    ]),
                    const Divider(),
                    ElevatedButton(onPressed: () {}, child: const Text("Export Full Audit Log")),
                    ElevatedButton(onPressed: XorasVanguard.syncOffline, child: const Text("Force Offline Sync")),
                  ]),
                ),
              ],
            ),
          ),
        ],
      ),
      bottomNavigationBar: BottomNavigationBar(
        currentIndex: tab,
        onTap: (i) => setState(() => tab = i),
        items: const [
          BottomNavigationBarItem(icon: Icon(Icons.auto_awesome), label: "Agents"),
          BottomNavigationBarItem(icon: Icon(Icons.timeline), label: "Trace"),
          BottomNavigationBarItem(icon: Icon(Icons.settings), label: "36 Options"),
        ],
      ),
    );
  }

  Widget _buildAgentCard(XorasAgent agent) {
    return Card(
      color: Colors.grey[900],
      child: InkWell(
        onTap: () => executeAgent(agent),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
            Icon(Icons.auto_awesome, size: 48, color: agent.status == "Complete" ? Colors.green : Colors.amber),
            Text(agent.name, style: const TextStyle(fontWeight: FontWeight.bold)),
            Text(agent.status, style: const TextStyle(color: Colors.grey, fontSize: 12)),
          ]),
        ),
      ),
    );
  }
}
