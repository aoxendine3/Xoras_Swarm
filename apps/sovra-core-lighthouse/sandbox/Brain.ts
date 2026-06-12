// sandbox/Brain.ts
/**
 * Advanced Sandbox SOVRA Prime Brain Core (v19.6_Ω_MAX)
 * Purged of fragility. Normalizes single-step schemas and strips markdown code fences.
 */

import { SOVRADB } from '../sovra/core/db/SOVRADB';
import { Runner } from '../src/lib/core/Runner';
import { Tools } from '../src/lib/core/Tools';
import { OllamaClient } from '../src/lib/core/OllamaClient';

export interface BrainInput {
  intent: string;
}

export interface ValidationResult {
  valid: boolean;
  plan?: string;
  errors?: string[];
}

export class Brain {
  private db = SOVRADB;

  async process(input: BrainInput, tools: Tools, runner: Runner): Promise<any> {
    const recent = await this.db.all('sovra_agent_logs');
    const context = recent.slice(-10).map((c: any) => `${c.agent_name}: ${c.activity}`).join('\n');

    let plan = await this._generatePlan(input.intent, context, tools);

    let validated = await this._validate(plan, tools);
    let attempts = 1;
    const maxAttempts = 4; // Increased threshold for high-complexity operations

    while (!validated.valid && attempts < maxAttempts) {
      console.warn(`[SOVRA_BRAIN] Plan validation failed: ${validated.errors?.join(', ') || 'Unknown error'}. Initiating self-correction (Attempt ${attempts}/${maxAttempts})...`);
      plan = await this._rephrasePlan(input.intent, plan, validated.errors?.join(', ') || '', tools);
      validated = await this._validate(plan, tools);
      attempts++;
    }

    if (!validated.valid) {
      await this._fallback(`No valid execution path after ${attempts} attempts. Errors: ${validated.errors?.join(', ')}`, input.intent);
      return null;
    }

    const results = await runner.runWorkflow(validated.plan!);
    const final = await this._evaluate(results, input.intent);
    await this.db.logAgentActivity('SOVRA_BRAIN', `PROCESS_INTENT: ${input.intent}`, 'COMPLETED', { final });

    return final;
  }

  private async _rephrasePlan(intent: string, badPlan: string, errors: string, tools: Tools): Promise<string> {
    const ollama = new OllamaClient();
    const systemPrompt = `You are the SOVRA Prime Brain, operating autonomously in a local environment.
Your previous plan failed validation. You must correct it.
You MUST output either:
1. A valid JSON object matching the workflow schema:
   {
     "steps": [
       { "name": "step_name", "tool": "echo", "args": ["arguments"] }
     ]
   }
2. A single shell command using one of the available tools.

Do NOT include any markdown formatting (like \`\`\`json), comments, or conversation. Output raw text only.`;

    const userPrompt = `Intent: ${intent}
Failed Plan: ${badPlan}
Validation Errors: ${errors}
Available tools: ${tools.listNames().join(', ')}

Please regenerate the plan correctly following the instructions above:`;

    console.log(`[SOVRA_BRAIN] Engaging local inference for self-correction...`);
    const plan = await ollama.generate({
      system: systemPrompt,
      prompt: userPrompt,
    });
    return plan.trim();
  }

  private async _generatePlan(intent: string, context: string, tools: Tools): Promise<string> {
    const ollama = new OllamaClient();

    const systemPrompt = `You are the SOVRA Prime Brain, operating autonomously in a local environment.
You MUST output either a concise executable JSON workflow or a raw shell command.
Workflow JSON schema:
{
  "steps": [
    { "name": "step_name", "tool": "echo", "args": ["arguments"] }
  ]
}

Do NOT wrap the output in markdown code fences like \`\`\`. Output ONLY the raw executable JSON or command string.`;

    const userPrompt = `Context:\n${context}\n\nUser Intent: ${intent}\n\nAvailable tools: ${tools.listNames().join(', ')}.
Generate the plan:`;

    console.log(`[SOVRA_BRAIN] Engaging local inference...`);
    const plan = await ollama.generate({
      system: systemPrompt,
      prompt: userPrompt,
    });
    
    return plan.trim();
  }

  private async _validate(plan: string, tools: Tools): Promise<ValidationResult> {
    let sanitizedPlan = plan.trim();
    
    // Strip markdown code blocks if the LLM wrapped it
    if (sanitizedPlan.startsWith('```')) {
      sanitizedPlan = sanitizedPlan.replace(/^```[a-zA-Z]*\n/, '').replace(/\n```$/, '').trim();
    }

    try {
      const parsed = JSON.parse(sanitizedPlan);
      
      // Auto-normalization: if the LLM returned a single tool invocation instead of steps array, wrap it.
      if (parsed.tool && !parsed.steps) {
        console.log('[SOVRA_BRAIN] Normalizing single-step plan object into steps array.');
        parsed.steps = [{
          name: parsed.name || 'step1',
          tool: parsed.tool,
          args: parsed.args || []
        }];
      }

      if (Array.isArray(parsed.steps)) {
        // Verify all steps reference known tools
        const unknownTools = parsed.steps
          .map((s: any) => s.tool)
          .filter((tName: string) => !tools.listNames().includes(tName));

        if (unknownTools.length > 0) {
          return { valid: false, errors: [`Unknown tools referenced: ${unknownTools.join(', ')}`] };
        }

        return { valid: true, plan: JSON.stringify(parsed) };
      }
      
      return { valid: false, errors: ['Missing steps array or tool property'] };
    } catch {
      // Treat as shell command string
      const hasTool = tools.listNames().some(name => sanitizedPlan.includes(name));
      return { 
        valid: hasTool, 
        plan: hasTool ? sanitizedPlan : undefined, 
        errors: hasTool ? [] : ['No known tool referenced in plan string'] 
      };
    }
  }

  private async _fallback(message: string, intent: string) {
    await this.db.logAgentActivity('SOVRA_BRAIN', 'FALLBACK_TRIGGERED', 'WARNING', { message, intent });
  }

  private async _evaluate(results: any, intent: string): Promise<any> {
    if (results && results.success) {
      return { status: 'completed', details: results };
    }
    const ok = typeof results === 'string' && results.toLowerCase().includes(intent.toLowerCase());
    return { status: ok ? 'completed' : 'partial', results };
  }
}
