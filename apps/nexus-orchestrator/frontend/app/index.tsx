import { MaterialCommunityIcons } from "@expo/vector-icons";
import Constants from "expo-constants";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

type Agent = {
  id: string;
  name: string;
  role: string;
  model_id: string;
  system_prompt: string;
  tools: string[];
  status: "ready" | "running" | "paused";
  speed_score: number;
  success_rate: number;
};

type ModelConfig = {
  id: string;
  name: string;
  provider: string;
  endpoint_url?: string;
  context_window: number;
  latency_ms: number;
  privacy: "local" | "private" | "cloud";
};

type TaskStep = {
  id: string;
  agent_name: string;
  role: string;
  model: string;
  status: string;
  elapsed_ms: number;
  tokens: number;
  summary: string;
  log: string;
  memory_trace?: Record<string, number>;
};

type TaskRun = {
  id: string;
  title: string;
  intent: string;
  mode: "parallel" | "sequential" | "debate";
  status: "queued" | "running" | "complete" | "paused" | "cancelled";
  progress: number;
  agent_ids: string[];
  steps: TaskStep[];
  result?: string;
  created_at: string;
};

const API_URL = Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || process.env.EXPO_PUBLIC_BACKEND_URL || "";

const MODES: TaskRun["mode"][] = ["parallel", "sequential", "debate"];

const GRID_IMAGE =
  "data:image/svg+xml;base64,PHN2ZyB3aWR0aD0nODAwJyBoZWlnaHQ9JzQwMCcgdmlld0JveD0nMCAwIDgwMCA0MDAnIGZpbGw9J25vbmUnIHhtbG5zPSdodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2Zyc+PHJlY3Qgd2lkdGg9JzgwMCcgaGVpZ2h0PSc0MDAnIGZpbGw9JyMwOTBBMEEnLz48ZyBvcGFjaXR5PScwLjIyJz48cGF0aCBkPSdNMCA1MEg4MDBNMCAxMDBIODAwTTAgMTUwSDgwME0wIDIwMEg4MDBNMCAyNTBIODAwTTAgMzAwSDgwME0wIDM1MEg4MDAnIHN0cm9rZT0nI0NDRkYwMCcgc3Ryb2tlLXdpZHRoPScxJy8+PHBhdGggZD0nTTUwIDBWNDAwTTEwMCAwVjQwME0xNTAgMFY0MDBNMjAwIDBWNDAwTTI1MCAwVjQwME0zMDAgMFY0MDBNMzUwIDBWNDAwTTQwMCAwVjQwME00NTAgMFY0MDBNNTAwIDBWNDAwTTU1MCAwVjQwME02MDAgMFY0MDBNNjUwIDBWNDAwTTcwMCAwVjQwME03NTAgMFY0MDAnIHN0cm9rZT0nI0NDRkYwMCcgc3Ryb2tlLXdpZHRoPScxJy8+PC9nPjxjaXJjbGUgY3g9JzYyMCcgY3k9JzEyMCcgcj0nODAnIGZpbGw9JyNDQ0ZGMDAiIG9wYWNpdHk9JzAuMDgnLz48cGF0aCBkPSdNMTIwIDI4MEMyMjAgMTEwIDM3MCAzMzAgNTAwIDE0MFMyNzAgMzYwIDY4MCAyNjAnIHN0cm9rZT0nI0NDRkYwMCcgc3Ryb2tlLXdpZHRoPScyJyBvcGFjaXR5PScwLjM1Jy8+PC9zdmc+";

const getApiUrl = (path: string) => `${API_URL.replace(/\/$/, "")}/api${path}`;

export default function Index() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const fade = useRef(new Animated.Value(0)).current;
  const [agents, setAgents] = useState<Agent[]>([]);
  const [models, setModels] = useState<ModelConfig[]>([]);
  const [runs, setRuns] = useState<TaskRun[]>([]);
  const [selectedAgents, setSelectedAgents] = useState<string[]>([]);
  const [selectedMode, setSelectedMode] = useState<TaskRun["mode"]>("parallel");
  const [intent, setIntent] = useState("Build a local multi-agent sprint plan and verify risks.");
  const [title, setTitle] = useState("Local orchestration sprint");
  const [composerOpen, setComposerOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [playingAudio, setPlayingAudio] = useState(false);
  const [expandedSteps, setExpandedSteps] = useState<Record<string, boolean>>({});
  const audioRef = useRef<any>(null);

  const toggleStepExpansion = (stepId: string) => {
    setExpandedSteps((prev) => ({
      ...prev,
      [stepId]: !prev[stepId],
    }));
  };

  const playVoice = (text: string) => {
    if (!text) return;
    try {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      setPlayingAudio(true);
      const url = `${getApiUrl("/assistant/tts")}?text=${encodeURIComponent(text)}&voice_id=IKne3meq5aSn9XLyUdCD`;
      const audio = new Audio(url);
      audioRef.current = audio;
      audio.play();
      audio.onended = () => {
        setPlayingAudio(false);
      };
      audio.onerror = () => {
        setPlayingAudio(false);
        setError("Failed to stream audio from ElevenLabs");
      };
    } catch (err) {
      setPlayingAudio(false);
      setError("Audio playback not supported in this environment");
    }
  };

  const stopVoice = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    setPlayingAudio(false);
  };

  const activeRun = runs[0];
  const avgLatency = useMemo(() => {
    if (!models.length) return 0;
    return Math.round(models.reduce((sum, model) => sum + model.latency_ms, 0) / models.length);
  }, [models]);

  const loadWorkspace = useCallback(async () => {
    try {
      setError("");
      const [agentRes, modelRes, runRes] = await Promise.all([
        fetch(getApiUrl("/agents")),
        fetch(getApiUrl("/models")),
        fetch(getApiUrl("/runs")),
      ]);
      if (!agentRes.ok || !modelRes.ok || !runRes.ok) {
        throw new Error("Workspace sync failed");
      }
      const [agentData, modelData, runData] = await Promise.all([
        agentRes.json(),
        modelRes.json(),
        runRes.json(),
      ]);
      setAgents(agentData);
      setModels(modelData);
      setRuns(runData);
      setSelectedAgents((current) => current.length ? current : agentData.slice(0, 3).map((agent: Agent) => agent.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load command center");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 620, useNativeDriver: true }).start();
    loadWorkspace();
  }, [fade, loadWorkspace]);

  const createRun = async () => {
    if (!intent.trim() || running) return;
    Keyboard.dismiss();
    setRunning(true);
    setError("");
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const response = await fetch(getApiUrl("/runs"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, intent, mode: selectedMode, agent_ids: selectedAgents }),
      });
      if (!response.ok) throw new Error("Run launch failed");
      const nextRun = await response.json();
      setRuns((current) => [nextRun, ...current.filter((run) => run.id !== nextRun.id)]);
      setComposerOpen(false);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not launch run");
    } finally {
      setRunning(false);
    }
  };

  const toggleAgent = (id: string) => {
    setSelectedAgents((current) =>
      current.includes(id) ? current.filter((agentId) => agentId !== id) : [...current, id],
    );
  };

  const compact = width < 390;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardAvoid}
      >
        <View style={styles.header} testID="workspace-sticky-header">
          <View>
            <Text style={styles.eyebrow}>LOCAL-FIRST COMMAND CENTER</Text>
            <Text style={[styles.title, compact && styles.titleCompact]}>Nexus Orchestrator</Text>
          </View>
          <View style={styles.statusPill} testID="system-status-pill">
            <View style={styles.liveDot} />
            <Text style={styles.statusText}>{agents.length || 3} agents</Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.centerState} testID="workspace-loading-state">
            <ActivityIndicator color="#CCFF00" size="large" />
            <Text style={styles.centerText}>Syncing local mesh...</Text>
          </View>
        ) : error ? (
          <View style={styles.centerState} testID="workspace-error-state">
            <MaterialCommunityIcons name="alert-decagram-outline" size={44} color="#FF3333" />
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.secondaryButton} onPress={loadWorkspace} testID="workspace-retry-button">
              <Text style={styles.secondaryButtonText}>Retry sync</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <Animated.ScrollView
            style={[styles.content, { opacity: fade }]}
            contentContainerStyle={[styles.contentInner, { paddingBottom: insets.bottom + 112 }]}
            showsVerticalScrollIndicator={false}
            testID="workspace-scroll-view"
          >
            <LinearGradient colors={["#15180E", "#090A0A"]} style={styles.heroCard} testID="workspace-hero-card">
              <Animated.Image source={{ uri: GRID_IMAGE }} style={styles.heroImage} />
              <View style={styles.heroScrim} />
              <View style={styles.heroContent}>
                <View style={styles.heroTopRow}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                    <MaterialCommunityIcons name="atom-variant" size={26} color="#CCFF00" />
                    <Text style={styles.heroTag}>PRIVATE MESH</Text>
                  </View>
                  {activeRun?.result ? (
                    <TouchableOpacity
                      onPress={() => playingAudio ? stopVoice() : playVoice(activeRun.result || "")}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 6,
                        backgroundColor: "#263300",
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: "#CCFF00"
                      }}
                      testID="voice-feedback-button"
                    >
                      <MaterialCommunityIcons 
                        name={playingAudio ? "stop" : "volume-high"} 
                        size={16} 
                        color="#CCFF00" 
                      />
                      <Text style={{ color: "#CCFF00", fontSize: 12, fontWeight: "700" }}>
                        {playingAudio ? "Mute" : "Speak (Maxx)"}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
                <Text style={styles.heroTitle}>{activeRun ? activeRun.title : "No active run yet"}</Text>
                <Text style={styles.heroCopy}>
                  {activeRun?.result || "Launch a task and your planner, executor, and verifier will orchestrate locally."}
                </Text>
              </View>
            </LinearGradient>

            <View style={styles.metricsRow} testID="workspace-metrics-row">
              <Metric label="Latency" value={`${avgLatency || 0}ms`} />
              <Metric label="Runs" value={`${runs.length}`} />
              <Metric label="Models" value={`${models.length}`} />
            </View>

            <SectionTitle title="Agent roster" action={`${selectedAgents.length} selected`} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.agentRail} testID="agent-roster-list">
              {agents.map((agent) => {
                const selected = selectedAgents.includes(agent.id);
                return (
                  <Pressable
                    key={agent.id}
                    onPress={() => toggleAgent(agent.id)}
                    style={[styles.agentCard, selected && styles.agentCardSelected]}
                    testID={`agent-card-${agent.id}`}
                  >
                    <View style={styles.agentIconWrap}>
                      <MaterialCommunityIcons name="hexagon-multiple-outline" size={24} color="#CCFF00" />
                    </View>
                    <Text style={styles.agentRole}>{agent.role}</Text>
                    <Text style={styles.agentName}>{agent.name}</Text>
                    <Text style={styles.agentPrompt} numberOfLines={2}>{agent.system_prompt}</Text>
                    <View style={styles.agentStatsRow}>
                      <Text style={styles.agentStat}>{agent.speed_score}% speed</Text>
                      <Text style={styles.agentStat}>{agent.success_rate}% ok</Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>

            <SectionTitle title="Execution timeline" action={activeRun ? activeRun.mode : "idle"} />
            {activeRun ? (
              <View style={styles.timeline} testID="execution-timeline-list">
                {activeRun.steps.map((step, index) => (
                  <View style={styles.timelineItem} key={step.id} testID={`timeline-step-${index}`}>
                    <View style={styles.timelineMarker}>
                      <Text style={styles.timelineIndex}>{index + 1}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.timelineCard}
                      onPress={() => toggleStepExpansion(step.id)}
                      activeOpacity={0.88}
                      testID={`timeline-step-card-${index}`}
                    >
                      <View style={styles.timelineTopRow}>
                        <Text style={styles.stepAgent}>{step.agent_name}</Text>
                        <Text style={styles.stepStatus}>{step.status.toUpperCase()}</Text>
                      </View>
                      <Text style={styles.stepSummary}>{step.summary}</Text>
                      <Text style={styles.stepLog}>{step.log}</Text>
                      <View style={styles.stepMetaRow}>
                        <Text style={styles.stepMeta}>{step.model}</Text>
                        <Text style={styles.stepMeta}>{step.elapsed_ms}ms</Text>
                        <Text style={styles.stepMeta}>{step.tokens} tok</Text>
                      </View>

                      {expandedSteps[step.id] && step.memory_trace && Object.keys(step.memory_trace).length > 0 && (
                        <View style={styles.traceContainer}>
                          <Text style={styles.traceTitle}>Cognitive Activation Trace</Text>
                          
                          {/* Triggers (Direct Mentions with score >= 0.99) */}
                          {Object.entries(step.memory_trace).filter(([_, score]) => score >= 0.99).length > 0 && (
                            <View style={styles.traceSection}>
                              <Text style={styles.traceSubTitle}>TRIGGERS (Direct Mentions)</Text>
                              <View style={styles.pillContainer}>
                                {Object.entries(step.memory_trace)
                                  .filter(([_, score]) => score >= 0.99)
                                  .map(([node]) => (
                                    <View key={node} style={styles.triggerPill}>
                                      <Text style={styles.triggerPillText}>{node}</Text>
                                    </View>
                                  ))}
                              </View>
                            </View>
                          )}
                          
                          {/* Associations (Spreading Activation with score < 0.99) */}
                          {Object.entries(step.memory_trace).filter(([_, score]) => score < 0.99).length > 0 && (
                            <View style={styles.traceSection}>
                              <Text style={styles.traceSubTitle}>ASSOCIATIONS (Spreading Activation)</Text>
                              {Object.entries(step.memory_trace)
                                .filter(([_, score]) => score < 0.99)
                                .sort((a, b) => b[1] - a[1])
                                .map(([node, score]) => (
                                  <View key={node} style={styles.associationRow}>
                                    <Text style={styles.associationArrow}>↳</Text>
                                    <Text style={styles.associationNode}>{node}</Text>
                                    <Text style={styles.associationScore}>{(score * 100).toFixed(0)}% boost</Text>
                                  </View>
                                ))}
                            </View>
                          )}
                        </View>
                      )}

                      {expandedSteps[step.id] && (!step.memory_trace || Object.keys(step.memory_trace).length === 0) && (
                        <View style={styles.traceContainer}>
                          <Text style={styles.traceTitle}>Cognitive Activation Trace</Text>
                          <Text style={styles.traceEmptyText}>No active memory associations.</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.emptyState} testID="execution-empty-state">
                <MaterialCommunityIcons name="timeline-clock-outline" size={40} color="#CCFF00" />
                <Text style={styles.emptyTitle}>No active tasks</Text>
                <Text style={styles.emptyText}>Compose a mission to activate your local agent mesh.</Text>
              </View>
            )}

            <SectionTitle title="Model choices" action="configurable" />
            <View style={styles.modelList} testID="model-choice-list">
              {models.map((model) => (
                <View style={styles.modelRow} key={model.id} testID={`model-row-${model.id}`}>
                  <View>
                    <Text style={styles.modelName}>{model.name}</Text>
                    <Text style={styles.modelProvider}>{model.provider}</Text>
                  </View>
                  <View style={styles.privacyBadge}>
                    <Text style={styles.privacyText}>{model.privacy}</Text>
                  </View>
                </View>
              ))}
            </View>
          </Animated.ScrollView>
        )}

        <View style={[styles.controlStrip, { paddingBottom: insets.bottom + 14 }]} testID="workspace-control-strip">
          <TouchableOpacity
            style={styles.controlGhost}
            onPress={loadWorkspace}
            activeOpacity={0.75}
            testID="refresh-workspace-button"
          >
            <MaterialCommunityIcons name="refresh" size={20} color="#F3F4F6" />
            <Text style={styles.controlGhostText}>Sync</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => setComposerOpen(true)}
            activeOpacity={0.82}
            testID="open-task-composer-button"
          >
            <MaterialCommunityIcons name="plus" size={22} color="#090A0A" />
            <Text style={styles.primaryButtonText}>New Task</Text>
          </TouchableOpacity>
        </View>

        <Modal visible={composerOpen} animationType="slide" transparent onRequestClose={() => setComposerOpen(false)}>
          <Pressable style={styles.modalBackdrop} onPress={() => setComposerOpen(false)} testID="composer-backdrop" />
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.sheetWrap}>
            <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]} testID="task-composer-sheet">
              <View style={styles.sheetHandle} />
              <Text style={styles.sheetTitle}>Compose task</Text>
              <Text style={styles.inputLabel}>Title</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Mission title"
                placeholderTextColor="#6B7280"
                style={styles.input}
                testID="task-title-input"
              />
              <Text style={styles.inputLabel}>Intent</Text>
              <TextInput
                value={intent}
                onChangeText={setIntent}
                placeholder="Describe what the agents should solve..."
                placeholderTextColor="#6B7280"
                style={styles.textArea}
                multiline
                textAlignVertical="top"
                testID="task-intent-input"
              />
              <Text style={styles.inputLabel}>Orchestration mode</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.modeRow} testID="mode-chip-row">
                {MODES.map((mode) => (
                  <TouchableOpacity
                    key={mode}
                    onPress={() => setSelectedMode(mode)}
                    style={[styles.modeChip, selectedMode === mode && styles.modeChipActive]}
                    testID={`mode-chip-${mode}`}
                  >
                    <Text style={[styles.modeText, selectedMode === mode && styles.modeTextActive]}>{mode}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <TouchableOpacity
                style={[styles.launchButton, (!intent.trim() || running) && styles.launchButtonDisabled]}
                onPress={createRun}
                disabled={!intent.trim() || running}
                testID="launch-task-button"
              >
                {running ? <ActivityIndicator color="#090A0A" /> : <Text style={styles.launchButtonText}>Launch orchestration</Text>}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metricCard} testID={`metric-${label.toLowerCase()}`}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function SectionTitle({ title, action }: { title: string; action: string }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.sectionAction}>{action}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#090A0A" },
  keyboardAvoid: { flex: 1 },
  header: {
    alignItems: "center",
    backgroundColor: "#090A0A",
    borderBottomColor: "#1F2227",
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingBottom: 14,
    paddingTop: 8,
  },
  eyebrow: { color: "#CCFF00", fontSize: 12, fontWeight: "800", letterSpacing: 1.4 },
  title: { color: "#F3F4F6", fontSize: 31, fontWeight: "900", letterSpacing: -0.7, marginTop: 2 },
  titleCompact: { fontSize: 26 },
  statusPill: {
    alignItems: "center",
    backgroundColor: "#111315",
    borderColor: "#263300",
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 13,
  },
  liveDot: { backgroundColor: "#00FF66", borderRadius: 5, height: 10, width: 10 },
  statusText: { color: "#D1D5DB", fontSize: 13, fontWeight: "700" },
  content: { flex: 1 },
  contentInner: { paddingHorizontal: 20, paddingTop: 18 },
  centerState: { alignItems: "center", flex: 1, gap: 16, justifyContent: "center", paddingHorizontal: 32 },
  centerText: { color: "#9CA3AF", fontSize: 16 },
  errorText: { color: "#FF3333", fontSize: 16, textAlign: "center" },
  heroCard: { borderColor: "#272A30", borderRadius: 24, borderWidth: 1, minHeight: 230, overflow: "hidden" },
  heroImage: { ...StyleSheet.absoluteFill, opacity: 0.42 },
  heroScrim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(9,10,10,0.55)" },
  heroContent: { flex: 1, justifyContent: "flex-end", padding: 20 },
  heroTopRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginBottom: 34 },
  heroTag: { color: "#CCFF00", fontSize: 12, fontWeight: "900", letterSpacing: 1.2 },
  heroTitle: { color: "#F3F4F6", fontSize: 26, fontWeight: "900", lineHeight: 30 },
  heroCopy: { color: "#D1D5DB", fontSize: 15, lineHeight: 22, marginTop: 10 },
  metricsRow: { flexDirection: "row", gap: 10, marginTop: 14 },
  metricCard: { backgroundColor: "#111315", borderColor: "#272A30", borderRadius: 18, borderWidth: 1, flex: 1, padding: 14 },
  metricValue: { color: "#CCFF00", fontSize: 22, fontWeight: "900" },
  metricLabel: { color: "#9CA3AF", fontSize: 12, fontWeight: "700", marginTop: 4 },
  sectionHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between", marginBottom: 12, marginTop: 26 },
  sectionTitle: { color: "#F3F4F6", fontSize: 21, fontWeight: "900" },
  sectionAction: { color: "#CCFF00", fontSize: 12, fontWeight: "800", textTransform: "uppercase" },
  agentRail: { gap: 12, paddingRight: 20 },
  agentCard: {
    backgroundColor: "#111315",
    borderColor: "#272A30",
    borderRadius: 20,
    borderWidth: 1,
    flexShrink: 0,
    minHeight: 184,
    padding: 15,
    width: 178,
  },
  agentCardSelected: { borderColor: "#CCFF00", backgroundColor: "#15190D" },
  agentIconWrap: { alignItems: "center", backgroundColor: "#263300", borderRadius: 14, height: 44, justifyContent: "center", width: 44 },
  agentRole: { color: "#CCFF00", fontSize: 12, fontWeight: "900", marginTop: 14, textTransform: "uppercase" },
  agentName: { color: "#F3F4F6", fontSize: 17, fontWeight: "900", marginTop: 4 },
  agentPrompt: { color: "#9CA3AF", fontSize: 13, lineHeight: 18, marginTop: 8 },
  agentStatsRow: { flexDirection: "row", gap: 8, marginTop: "auto" },
  agentStat: { color: "#D1D5DB", fontSize: 11, fontWeight: "800" },
  timeline: { gap: 14 },
  timelineItem: { flexDirection: "row", gap: 12 },
  timelineMarker: { alignItems: "center", backgroundColor: "#263300", borderRadius: 999, height: 34, justifyContent: "center", width: 34 },
  timelineIndex: { color: "#CCFF00", fontSize: 13, fontWeight: "900" },
  timelineCard: { backgroundColor: "#111315", borderColor: "#272A30", borderRadius: 18, borderWidth: 1, flex: 1, padding: 14 },
  timelineTopRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  stepAgent: { color: "#F3F4F6", fontSize: 16, fontWeight: "900" },
  stepStatus: { color: "#00FF66", fontSize: 11, fontWeight: "900" },
  stepSummary: { color: "#D1D5DB", fontSize: 14, lineHeight: 20, marginTop: 8 },
  stepLog: { color: "#9CA3AF", fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }), fontSize: 12, lineHeight: 18, marginTop: 10 },
  stepMetaRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  stepMeta: { backgroundColor: "#1C1F22", borderRadius: 999, color: "#D1D5DB", fontSize: 11, fontWeight: "800", paddingHorizontal: 9, paddingVertical: 6 },
  emptyState: { alignItems: "center", backgroundColor: "#111315", borderColor: "#272A30", borderRadius: 20, borderWidth: 1, padding: 24 },
  emptyTitle: { color: "#F3F4F6", fontSize: 18, fontWeight: "900", marginTop: 12 },
  emptyText: { color: "#9CA3AF", fontSize: 14, lineHeight: 20, marginTop: 6, textAlign: "center" },
  modelList: { gap: 10 },
  modelRow: { alignItems: "center", backgroundColor: "#111315", borderColor: "#272A30", borderRadius: 16, borderWidth: 1, flexDirection: "row", justifyContent: "space-between", padding: 14 },
  modelName: { color: "#F3F4F6", fontSize: 15, fontWeight: "900" },
  modelProvider: { color: "#9CA3AF", fontSize: 12, marginTop: 4, maxWidth: 220 },
  privacyBadge: { backgroundColor: "#263300", borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  privacyText: { color: "#CCFF00", fontSize: 11, fontWeight: "900", textTransform: "uppercase" },
  controlStrip: { alignItems: "center", backgroundColor: "#090A0A", borderTopColor: "#1F2227", borderTopWidth: 1, flexDirection: "row", gap: 12, paddingHorizontal: 20, paddingTop: 14 },
  controlGhost: { alignItems: "center", backgroundColor: "#111315", borderColor: "#272A30", borderRadius: 999, borderWidth: 1, flexDirection: "row", gap: 8, minHeight: 52, paddingHorizontal: 18 },
  controlGhostText: { color: "#F3F4F6", fontSize: 14, fontWeight: "800" },
  primaryButton: { alignItems: "center", backgroundColor: "#CCFF00", borderRadius: 999, flex: 1, flexDirection: "row", gap: 8, justifyContent: "center", minHeight: 52 },
  primaryButtonText: { color: "#090A0A", fontSize: 16, fontWeight: "900" },
  secondaryButton: { borderColor: "#CCFF00", borderRadius: 999, borderWidth: 1, minHeight: 46, justifyContent: "center", paddingHorizontal: 20 },
  secondaryButtonText: { color: "#CCFF00", fontSize: 14, fontWeight: "900" },
  modalBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.62)" },
  sheetWrap: { flex: 1, justifyContent: "flex-end" },
  sheet: { backgroundColor: "#111315", borderTopLeftRadius: 28, borderTopRightRadius: 28, minHeight: "58%", paddingHorizontal: 20, paddingTop: 12 },
  sheetHandle: { alignSelf: "center", backgroundColor: "#4B5563", borderRadius: 999, height: 4, marginBottom: 18, width: 44 },
  sheetTitle: { color: "#F3F4F6", fontSize: 25, fontWeight: "900", marginBottom: 16 },
  inputLabel: { color: "#CCFF00", fontSize: 12, fontWeight: "900", letterSpacing: 1, marginBottom: 8, marginTop: 12, textTransform: "uppercase" },
  input: { backgroundColor: "#090A0A", borderColor: "#272A30", borderRadius: 15, borderWidth: 1, color: "#F3F4F6", fontSize: 15, minHeight: 50, paddingHorizontal: 14 },
  textArea: { backgroundColor: "#090A0A", borderColor: "#272A30", borderRadius: 15, borderWidth: 1, color: "#F3F4F6", fontSize: 15, minHeight: 108, padding: 14 },
  modeRow: { gap: 10, minHeight: 56, paddingVertical: 8 },
  modeChip: { alignItems: "center", borderColor: "#272A30", borderRadius: 999, borderWidth: 1, flexShrink: 0, height: 36, justifyContent: "center", paddingHorizontal: 16 },
  modeChipActive: { backgroundColor: "#CCFF00", borderColor: "#CCFF00" },
  modeText: { color: "#D1D5DB", fontSize: 13, fontWeight: "800", textTransform: "capitalize" },
  modeTextActive: { color: "#090A0A" },
  launchButton: { alignItems: "center", backgroundColor: "#CCFF00", borderRadius: 999, justifyContent: "center", marginTop: 18, minHeight: 54 },
  launchButtonDisabled: { opacity: 0.55 },
  launchButtonText: { color: "#090A0A", fontSize: 16, fontWeight: "900" },
  traceContainer: {
    backgroundColor: "#090A0A",
    borderColor: "#272A30",
    borderRadius: 12,
    borderWidth: 1,
    borderLeftColor: "#CCFF00",
    borderLeftWidth: 3,
    marginTop: 12,
    padding: 12,
  },
  traceTitle: {
    color: "#CCFF00",
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1.2,
    marginBottom: 6,
    textTransform: "uppercase",
  },
  traceSection: {
    marginTop: 10,
  },
  traceSubTitle: {
    color: "#9CA3AF",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginBottom: 6,
    textTransform: "uppercase",
  },
  pillContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  triggerPill: {
    backgroundColor: "#263300",
    borderColor: "#CCFF00",
    borderRadius: 6,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  triggerPillText: {
    color: "#CCFF00",
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
    fontSize: 11,
    fontWeight: "700",
  },
  associationRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    paddingVertical: 3,
  },
  associationArrow: {
    color: "#CCFF00",
    fontSize: 12,
    fontWeight: "900",
  },
  associationNode: {
    color: "#D1D5DB",
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" }),
    fontSize: 12,
    flex: 1,
  },
  associationScore: {
    color: "#9CA3AF",
    fontSize: 11,
    fontWeight: "700",
  },
  traceEmptyText: {
    color: "#6B7280",
    fontSize: 12,
    fontStyle: "italic",
    marginTop: 4,
  },
});
