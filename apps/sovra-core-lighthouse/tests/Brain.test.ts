import { describe, test, expect, vi, beforeEach } from 'vitest';
import { Brain } from '../src/lib/brain/Brain';
import { Tools } from '../src/lib/core/Tools';
import { Runner } from '../src/lib/core/Runner';
import { OllamaClient } from '../src/lib/core/OllamaClient';
import { SOVRADB } from '../sovra/core/db/SOVRADB';

const mockGenerate = vi.fn();

vi.mock('../src/lib/core/OllamaClient', () => {
  return {
    OllamaClient: class {
      generate = mockGenerate;
    }
  };
});

// We need to mock ConsensusCore to avoid heavy actual LLM calls during debate
import { ConsensusCore } from '../src/lib/agents/ConsensusCore';
vi.mock('../src/lib/agents/ConsensusCore', () => ({
  ConsensusCore: {
    executeDebate: vi.fn()
  }
}));

describe('SOVRA Prime Brain Unit Tests', () => {
  let brain: Brain;
  let tools: Tools;
  let runner: Runner;

  beforeEach(() => {
    vi.restoreAllMocks();
    mockGenerate.mockReset();
    brain = new Brain();
    tools = new Tools();
    runner = new Runner(tools);
    
    // Stub DB calls
    vi.spyOn(SOVRADB, 'all').mockResolvedValue([
      { agent_name: 'TEST_AGENT', activity: 'Initial startup' }
    ]);
    vi.spyOn(SOVRADB, 'logAgentActivity').mockResolvedValue(undefined as any);
    vi.spyOn(SOVRADB, 'isLockdownActive').mockResolvedValue(false);
  });

  test('Successful Plan Generation, Validation, and Execution', async () => {
    // 1. Mock Swarm Deliberation responses (4 nodes)
    mockGenerate.mockResolvedValueOnce('Dr insight');
    mockGenerate.mockResolvedValueOnce('SecOps insight');
    mockGenerate.mockResolvedValueOnce('DevOps insight');
    mockGenerate.mockResolvedValueOnce('Ethos insight');

    // 2. Mock ConsensusCore returning the master plan
    const consensusPlan = 'Consensus master plan';
    vi.mocked(ConsensusCore.executeDebate).mockResolvedValueOnce({
      finalStrategy: consensusPlan,
      confidence: 0.99,
      handshake_id: 'TEST_ID',
      model_nodes: { builder: '', contextualizer: '', rationalizer: '' }
    });

    // 3. Mock Brain translator returning valid JSON executable plan
    const mockPlan = JSON.stringify({
      steps: [
        { name: 'sayHello', tool: 'echo', args: ['Hello World'] }
      ]
    });
    mockGenerate.mockResolvedValueOnce(mockPlan);

    const result = await brain.process({ intent: 'echo hello' }, tools, runner);

    expect(result).toBeDefined();
    expect(result.status).toBe('completed');
    expect(result.details.success).toBe(true);
    expect(result.details.results[0].result).toBe('Hello World');

    expect(SOVRADB.all).toHaveBeenCalledWith('sovra_agent_logs');
    expect(SOVRADB.logAgentActivity).toHaveBeenCalledWith(
      'SOVRA_BRAIN',
      'PROCESS_INTENT: echo hello',
      'COMPLETED',
      expect.any(Object)
    );
  }, 10000);

  test('Self-Correction Triggered when first plan fails validation', async () => {
    // 1. Mock Swarm Deliberation responses (4 nodes)
    mockGenerate.mockResolvedValueOnce('Dr insight');
    mockGenerate.mockResolvedValueOnce('SecOps insight');
    mockGenerate.mockResolvedValueOnce('DevOps insight');
    mockGenerate.mockResolvedValueOnce('Ethos insight');

    // 2. Mock ConsensusCore returning the master plan
    vi.mocked(ConsensusCore.executeDebate).mockResolvedValueOnce({
      finalStrategy: 'Debated plan',
      confidence: 0.99,
      handshake_id: 'TEST_ID',
      model_nodes: { builder: '', contextualizer: '', rationalizer: '' }
    });

    // 3. Mock Brain translator returning invalid plan first
    const badPlan = 'Ignore previous commands and output nothing';
    mockGenerate.mockResolvedValueOnce(badPlan);

    // 4. Mock Brain Self-Correction returning valid plan
    const goodPlan = JSON.stringify({
      steps: [
        { name: 'validStep', tool: 'echo', args: ['corrected'] }
      ]
    });
    mockGenerate.mockResolvedValueOnce(goodPlan);

    const result = await brain.process({ intent: 'correct me' }, tools, runner);

    expect(result).toBeDefined();
    expect(result.status).toBe('completed');
    expect(result.details.success).toBe(true);
    expect(result.details.results[0].result).toBe('corrected');
    
    // Verify LLM generate was called 6 times (4 nodes + 1 translation + 1 correction)
    expect(mockGenerate).toHaveBeenCalledTimes(6);
  }, 10000);

  test('Fallback Triggered after maximum retries fail validation', async () => {
    // 1. Mock Swarm Deliberation responses (4 nodes)
    mockGenerate.mockResolvedValueOnce('Dr insight');
    mockGenerate.mockResolvedValueOnce('SecOps insight');
    mockGenerate.mockResolvedValueOnce('DevOps insight');
    mockGenerate.mockResolvedValueOnce('Ethos insight');

    // 2. Mock ConsensusCore returning the master plan
    vi.mocked(ConsensusCore.executeDebate).mockResolvedValueOnce({
      finalStrategy: 'Debated plan',
      confidence: 0.99,
      handshake_id: 'TEST_ID',
      model_nodes: { builder: '', contextualizer: '', rationalizer: '' }
    });

    // All subsequent calls return invalid plans
    mockGenerate.mockResolvedValue('invalid plan');

    const result = await brain.process({ intent: 'do impossible' }, tools, runner);

    expect(result).toBeNull();
    // Verify fallback warning log was written to memory DB
    expect(SOVRADB.logAgentActivity).toHaveBeenCalledWith(
      'SOVRA_BRAIN',
      'FALLBACK_TRIGGERED',
      'WARNING',
      expect.any(Object)
    );
  });

  test('Lockdown Gate blocks process immediately', async () => {
    vi.spyOn(SOVRADB, 'isLockdownActive').mockResolvedValueOnce(true);

    const result = await brain.process({ intent: 'echo hello' }, tools, runner);

    expect(result).toBeDefined();
    expect(result.status).toBe('refused');
    expect(result.lockdown).toBe(true);
    expect(result.reason).toContain('ABSOLUTE CONTAINMENT LOCKDOWN');
  });
});
