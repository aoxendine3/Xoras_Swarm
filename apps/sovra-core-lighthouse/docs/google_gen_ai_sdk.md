# Google Gen AI SDK for TypeScript and JavaScript (@google/genai)

This reference document details the initialization, features, and code patterns for DeepMind's unified `@google/genai` client SDK, supporting Gemini 2.0+ models.

---

## 1. Installation & Prerequisites
*   **Requirements:** Node.js version 20 or later.
*   **Installation:**
    ```bash
    npm install @google/genai
    ```

---

## 2. Initialization & Client Modes

The SDK supports both the **Gemini Developer API** (Google AI Studio) and the **Gemini Enterprise Agent Platform** (Vertex AI / GCP).

### Developer API Initialization (AI Studio)
Initialize the client using a standard API Key:
```typescript
import { GoogleGenAI } from '@google/genai';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
```

*(Optional environment variable: `export GOOGLE_API_KEY='your-api-key'` allows using `new GoogleGenAI()` directly).*

### Enterprise Agent Platform Initialization (Vertex AI)
For Google Cloud/Vertex projects, configure location and project options:
```typescript
import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({
    enterprise: true,
    project: 'your_project_id',
    location: 'us-central1'
});
```

*(Optional environment variables: Set `GOOGLE_GENAI_USE_ENTERPRISE=true`, `GOOGLE_CLOUD_PROJECT`, and `GOOGLE_CLOUD_LOCATION`).*

### Selecting API Versions (Stable vs. Beta)
By default, the SDK uses the `beta` endpoints. To enforce the stable `v1` endpoint:
```typescript
const ai = new GoogleGenAI({
    enterprise: true,
    project: 'your_project',
    location: 'your_location',
    apiVersion: 'v1'
});
```

---

## 3. Basic Generation Features

### Core Generation (Non-Streaming)
```typescript
async function generateText() {
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: 'Why is the sky blue?',
  });
  console.log(response.text);
}
```

### Content Streaming
```typescript
async function generateStream() {
  const response = await ai.models.generateContentStream({
    model: 'gemini-2.5-flash',
    contents: 'Write a 100-word poem.',
  });
  for await (const chunk of response) {
    console.log(chunk.text);
  }
}
```

### Structuring `contents` Parameter
*   **`Content` / `Content[]`:** Singular Content wrappers role `user` or `model` structures.
*   **`Part` / `string`:** Automatically wrapped into Content with `role: 'user'`.
*   *Note:* When returning explicit `FunctionCall` and `FunctionResponse` parts, you must define the full `Content[]` structure with roles specified.

---

## 4. Function Calling (Manual Flow)

Provide declarations directly under `config.tools`:
```typescript
import { GoogleGenAI, FunctionCallingConfigMode, FunctionDeclaration } from '@google/genai';

const controlLightDeclaration: FunctionDeclaration = {
  name: 'controlLight',
  parametersJsonSchema: {
    type: 'object',
    properties: {
      brightness: { type: 'number' },
      colorTemperature: { type: 'string' }
    },
    required: ['brightness', 'colorTemperature'],
  },
};

const response = await ai.models.generateContent({
  model: 'gemini-2.5-flash',
  contents: 'Dim the lights so the room feels cozy.',
  config: {
    toolConfig: {
      functionCallingConfig: {
        mode: FunctionCallingConfigMode.ANY,
        allowedFunctionNames: ['controlLight'],
      }
    },
    tools: [{ functionDeclarations: [controlLightDeclaration] }]
  }
});

console.log(response.functionCalls); // Process parameters to call local function
```

---

## 5. Interactions API (Stateful Conversation & Agents)

The Interactions API handles unified state tracking and long-running agent workflows.

### Stateful Multi-Turn Conversations
Pass `previous_interaction_id` to continue context server-side:
```typescript
// Turn 1
const interaction1 = await ai.interactions.create({
    model: 'gemini-2.5-flash',
    input: 'Hi, my name is Amir.',
});

// Turn 2
const interaction2 = await ai.interactions.create({
    model: 'gemini-2.5-flash',
    input: 'What is my name?',
    previous_interaction_id: interaction1.id,
});
console.log(interaction2.outputs);
```

### Deep Research Agent polling
Execute background agent tasks (e.g., using `deep-research-pro-preview-12-2025`):
```typescript
const initialInteraction = await ai.interactions.create({
  input: 'Research the history of the Google TPUs with a focus on 2025 and 2026.',
  agent: 'deep-research-pro-preview-12-2025',
  background: true,
});

while (true) {
  const interaction = await ai.interactions.get(initialInteraction.id);
  console.log(`Status: ${interaction.status}`);

  if (interaction.status === 'completed') {
    console.log('Final Report:', interaction.outputs);
    break;
  } else if (['failed', 'cancelled'].includes(interaction.status)) {
    break;
  }
  await new Promise(r => setTimeout(r, 10000));
}
```

### Grounding and Code Execution Tools
```typescript
// Google Search Grounding
const webSearch = await ai.interactions.create({
  model: 'gemini-2.5-flash',
  input: 'Who won the last Super Bowl?',
  tools: [{ type: 'google_search' }],
});

// Native Code Execution (Python sandbox tool)
const codeExec = await ai.interactions.create({
  model: 'gemini-2.5-flash',
  input: 'Calculate the 50th Fibonacci number.',
  tools: [{ type: 'code_execution' }],
});
```

---

## 6. Model Context Protocol (MCP) Connection (Experimental)

Pass an MCP client instance dynamically using `mcpToTool()`:
```typescript
import { GoogleGenAI, mcpToTool } from '@google/genai';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const serverParams = new StdioClientTransport({
  command: "npx",
  args: ["-y", "@philschmid/weather-mcp"]
});

const client = new Client({ name: "mcp-client", version: "1.0.0" });
await client.connect(serverParams);

const ai = new GoogleGenAI({});
const response = await ai.models.generateContent({
  model: "gemini-2.5-flash",
  contents: `What is the weather in London?`,
  config: {
    tools: [mcpToTool(client)], // Auto-executes the tool call matches
  },
});

console.log(response.text);
await client.close();
```
