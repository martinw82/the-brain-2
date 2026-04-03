// AI Provider Registry - Comprehensive provider configuration
// Supports free tiers, multiple models, and flexible routing

export const AI_PROVIDERS = {
  // ── ANTHROPIC ─────────────────────────────────────────────────
  anthropic: {
    key: 'anthropic',
    name: 'Anthropic (Claude)',
    apiStyle: 'anthropic',
    baseUrl: 'https://api.anthropic.com/v1/messages',
    supportsTools: true,
    supportsStreaming: true,
    freeTier: false,
    pricing: { input: 3.0, output: 15.0 }, // $/M tokens (Claude 3.5 Sonnet)
    models: [
      {
        id: 'claude-3-5-sonnet-20241022',
        name: 'Claude 3.5 Sonnet',
        context: 200000,
        pricing: { input: 3.0, output: 15.0 },
      },
      {
        id: 'claude-3-5-haiku-20241022',
        name: 'Claude 3.5 Haiku',
        context: 200000,
        pricing: { input: 0.8, output: 4.0 },
      },
      {
        id: 'claude-3-opus-20240229',
        name: 'Claude 3 Opus',
        context: 200000,
        pricing: { input: 15.0, output: 75.0 },
      },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    }),
    formatRequest: (systemPrompt, messages, settings, tools) => ({
      model: settings.model || 'claude-3-5-sonnet-20241022',
      max_tokens: settings.max_tokens || 4096,
      temperature: settings.temperature ?? 0.7,
      system: systemPrompt,
      messages,
      tools: tools?.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.parameters,
      })),
    }),
    parseResponse: (data) => {
      const content = data.content || [];
      const textContent = content.find((c) => c.type === 'text');
      const toolUse = content.filter((c) => c.type === 'tool_use');
      return {
        content: textContent?.text || '',
        toolUse,
        usage: {
          input_tokens: data.usage?.input_tokens || 0,
          output_tokens: data.usage?.output_tokens || 0,
        },
        model: data.model,
        stopReason: data.stop_reason,
      };
    },
  },

  // ── OPENAI ────────────────────────────────────────────────────
  openai: {
    key: 'openai',
    name: 'OpenAI (GPT)',
    apiStyle: 'openai',
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    supportsTools: true,
    supportsStreaming: true,
    freeTier: false,
    pricing: { input: 2.5, output: 10.0 }, // GPT-4o mini is cheaper
    models: [
      {
        id: 'gpt-4o',
        name: 'GPT-4o',
        context: 128000,
        pricing: { input: 2.5, output: 10.0 },
      },
      {
        id: 'gpt-4o-mini',
        name: 'GPT-4o Mini',
        context: 128000,
        pricing: { input: 0.15, output: 0.6 },
      },
      {
        id: 'o3-mini',
        name: 'o3 Mini',
        context: 200000,
        pricing: { input: 1.1, output: 4.4 },
      },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    }),
    formatRequest: (systemPrompt, messages, settings, tools) => ({
      model: settings.model || 'gpt-4o-mini',
      max_tokens: settings.max_tokens || 4096,
      temperature: settings.temperature ?? 0.7,
      messages: [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        ...messages,
      ],
      tools: tools?.map((t) => ({
        type: 'function',
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        },
      })),
    }),
    parseResponse: (data) => {
      const message = data.choices?.[0]?.message;
      return {
        content: message?.content || '',
        toolCalls: message?.tool_calls || [],
        usage: {
          input_tokens: data.usage?.prompt_tokens || 0,
          output_tokens: data.usage?.completion_tokens || 0,
        },
        model: data.model,
        stopReason: data.choices?.[0]?.finish_reason,
      };
    },
  },

  // ── DEEPSEEK ──────────────────────────────────────────────────
  deepseek: {
    key: 'deepseek',
    name: 'DeepSeek',
    apiStyle: 'openai',
    baseUrl: 'https://api.deepseek.com/v1/chat/completions',
    supportsTools: false,
    supportsStreaming: true,
    freeTier: false,
    pricing: { input: 0.14, output: 0.28 }, // Extremely cheap!
    models: [
      {
        id: 'deepseek-chat',
        name: 'DeepSeek V3',
        context: 64000,
        pricing: { input: 0.14, output: 0.28 },
      },
      {
        id: 'deepseek-reasoner',
        name: 'DeepSeek R1',
        context: 64000,
        pricing: { input: 0.55, output: 2.19 },
      },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    }),
    formatRequest: (systemPrompt, messages, settings) => ({
      model: settings.model || 'deepseek-chat',
      max_tokens: settings.max_tokens || 4096,
      temperature: settings.temperature ?? 0.7,
      messages: [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        ...messages,
      ],
    }),
    parseResponse: (data) => ({
      content: data.choices?.[0]?.message?.content || '',
      toolCalls: data.choices?.[0]?.message?.tool_calls || [],
      usage: {
        input_tokens: data.usage?.prompt_tokens || 0,
        output_tokens: data.usage?.completion_tokens || 0,
      },
      model: data.model,
    }),
  },

  // ── MOONSHOT (KIMI) ───────────────────────────────────────────
  moonshot: {
    key: 'moonshot',
    name: 'Moonshot AI (Kimi)',
    apiStyle: 'openai',
    baseUrl: 'https://api.moonshot.ai/v1/chat/completions',
    supportsTools: true,
    supportsStreaming: true,
    freeTier: true,
    pricing: { input: 0.0, output: 0.0 },
    models: [
      {
        id: 'moonshot-v1-8k',
        name: 'Kimi 8K (Free)',
        context: 8192,
        pricing: { input: 0.0, output: 0.0 },
        free: true,
      },
      {
        id: 'moonshot-v1-32k',
        name: 'Kimi 32K (Free)',
        context: 32768,
        pricing: { input: 0.0, output: 0.0 },
        free: true,
      },
      {
        id: 'kimi-k2.5',
        name: 'Kimi K2.5 (Latest)',
        context: 128000,
        pricing: { input: 0.5, output: 2.0 },
      },
      {
        id: 'kimi-k2',
        name: 'Kimi K2',
        context: 128000,
        pricing: { input: 0.3, output: 1.2 },
      },
      {
        id: 'moonshot-v1-128k',
        name: 'Kimi 128K (Legacy)',
        context: 128000,
        pricing: { input: 0.6, output: 0.6 },
      },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    }),
    formatRequest: (systemPrompt, messages, settings, tools) => ({
      model: settings.model || 'moonshot-v1-8k',
      max_tokens: settings.max_tokens || 4096,
      temperature: settings.temperature ?? 0.7,
      messages: [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        ...messages,
      ],
      tools: tools?.map((t) => ({
        type: 'function',
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        },
      })),
    }),
    parseResponse: (data) => ({
      content: data.choices?.[0]?.message?.content || '',
      usage: {
        input_tokens: data.usage?.prompt_tokens || 0,
        output_tokens: data.usage?.completion_tokens || 0,
      },
      model: data.model,
    }),
  },

  // ── MISTRAL ───────────────────────────────────────────────────
  mistral: {
    key: 'mistral',
    name: 'Mistral AI',
    apiStyle: 'openai',
    baseUrl: 'https://api.mistral.ai/v1/chat/completions',
    supportsTools: true,
    supportsStreaming: true,
    freeTier: true, // Free tier available
    pricing: { input: 0.0, output: 0.0 }, // Free tier
    models: [
      {
        id: 'mistral-tiny',
        name: 'Mistral Tiny',
        context: 32000,
        pricing: { input: 0.0, output: 0.0 },
        free: true,
      },
      {
        id: 'mistral-small-latest',
        name: 'Mistral Small',
        context: 32000,
        pricing: { input: 0.2, output: 0.6 },
      },
      {
        id: 'mistral-medium-latest',
        name: 'Mistral Medium',
        context: 32000,
        pricing: { input: 0.6, output: 1.8 },
      },
      {
        id: 'mistral-large-latest',
        name: 'Mistral Large',
        context: 32000,
        pricing: { input: 2.0, output: 6.0 },
      },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    }),
    formatRequest: (systemPrompt, messages, settings, tools) => ({
      model: settings.model || 'mistral-tiny',
      max_tokens: settings.max_tokens || 4096,
      temperature: settings.temperature ?? 0.7,
      messages: [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        ...messages,
      ],
      tools: tools?.map((t) => ({
        type: 'function',
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        },
      })),
    }),
    parseResponse: (data) => ({
      content: data.choices?.[0]?.message?.content || '',
      toolCalls: data.choices?.[0]?.message?.tool_calls || [],
      usage: {
        input_tokens: data.usage?.prompt_tokens || 0,
        output_tokens: data.usage?.completion_tokens || 0,
      },
      model: data.model,
    }),
  },

  // ── OPENROUTER ────────────────────────────────────────────────
  openrouter: {
    key: 'openrouter',
    name: 'OpenRouter',
    apiStyle: 'openai',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    supportsTools: true,
    supportsStreaming: true,
    freeTier: true, // Many free models
    pricing: { input: 0.0, output: 0.0 }, // Varies by model
    models: [
      {
        id: 'meta-llama/llama-3.3-70b-instruct:free',
        name: 'Llama 3.3 70B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'deepseek/deepseek-v3-base:free',
        name: 'DeepSeek V3 (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'qwen/qwen3-32b:free',
        name: 'Qwen3 32B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'anthropic/claude-3.5-sonnet',
        name: 'Claude 3.5 Sonnet (OR)',
        context: 200000,
        pricing: { input: 3.0, output: 15.0 },
      },
      {
        id: 'openai/gpt-4o-mini',
        name: 'GPT-4o Mini (OR)',
        context: 128000,
        pricing: { input: 0.15, output: 0.6 },
      },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'HTTP-Referer': 'https://the-brain-2.vercel.app',
      'X-Title': 'Spine AI',
    }),
    formatRequest: (systemPrompt, messages, settings, tools) => ({
      model: settings.model || 'meta-llama/llama-3.3-70b-instruct:free',
      max_tokens: settings.max_tokens || 4096,
      temperature: settings.temperature ?? 0.7,
      messages: [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        ...messages,
      ],
      tools: tools?.map((t) => ({
        type: 'function',
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        },
      })),
    }),
    parseResponse: (data) => ({
      content: data.choices?.[0]?.message?.content || '',
      toolCalls: data.choices?.[0]?.message?.tool_calls || [],
      usage: {
        input_tokens: data.usage?.prompt_tokens || 0,
        output_tokens: data.usage?.completion_tokens || 0,
      },
      model: data.model,
    }),
  },

  // ── KILOCODE (AI GATEWAY) ─────────────────────────────────────
  kilocode: {
    key: 'kilocode',
    name: 'Kilo AI Gateway',
    apiStyle: 'openai',
    baseUrl: 'https://api.kilo.ai/api/gateway/chat/completions',
    supportsTools: true,
    supportsStreaming: true,
    freeTier: true,
    pricing: { input: 0.0, output: 0.0 },
    models: [
      // Auto routing models
      {
        id: 'kilo-auto/frontier',
        name: 'Kilo Auto (Frontier)',
        context: 200000,
        pricing: { input: 3.0, output: 15.0 },
      },
      {
        id: 'kilo-auto/balanced',
        name: 'Kilo Auto (Balanced)',
        context: 128000,
        pricing: { input: 0.5, output: 2.0 },
      },
      {
        id: 'kilo-auto/free',
        name: 'Kilo Auto (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      // Popular direct models via gateway
      {
        id: 'anthropic/claude-opus-4.6',
        name: 'Claude Opus 4.6 (via Kilo)',
        context: 200000,
        pricing: { input: 15, output: 75 },
      },
      {
        id: 'anthropic/claude-sonnet-4.6',
        name: 'Claude Sonnet 4.6 (via Kilo)',
        context: 200000,
        pricing: { input: 3, output: 15 },
      },
      {
        id: 'anthropic/claude-haiku-4.5',
        name: 'Claude Haiku 4.5 (via Kilo)',
        context: 200000,
        pricing: { input: 0.8, output: 4 },
      },
      {
        id: 'openai/gpt-5.2',
        name: 'GPT-5.2 (via Kilo)',
        context: 128000,
        pricing: { input: 2.5, output: 10 },
      },
      {
        id: 'google/gemini-3-pro-preview',
        name: 'Gemini 3 Pro (via Kilo)',
        context: 1000000,
        pricing: { input: 1.25, output: 5 },
      },
      {
        id: 'moonshotai/kimi-k2.5',
        name: 'Kimi K2.5 (via Kilo)',
        context: 128000,
        pricing: { input: 0.5, output: 2 },
      },
      // Free models via gateway
      {
        id: 'minimax/minimax-m2.1:free',
        name: 'MiniMax M2.1 (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'z-ai/glm-5:free',
        name: 'GLM-5 (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'arcee-ai/trinity-large-preview:free',
        name: 'Arcee Trinity (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    }),
    formatRequest: (systemPrompt, messages, settings, tools) => ({
      model: settings.model || 'kilocode-mini',
      max_tokens: settings.max_tokens || 4096,
      temperature: settings.temperature ?? 0.7,
      messages: [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        ...messages,
      ],
      tools: tools?.map((t) => ({
        type: 'function',
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        },
      })),
    }),
    parseResponse: (data) => ({
      content: data.choices?.[0]?.message?.content || '',
      toolCalls: data.choices?.[0]?.message?.tool_calls || [],
      usage: {
        input_tokens: data.usage?.prompt_tokens || 0,
        output_tokens: data.usage?.completion_tokens || 0,
      },
      model: data.model,
    }),
  },

  // ── GOOGLE (GEMINI) ───────────────────────────────────────────
  google: {
    key: 'google',
    name: 'Google (Gemini)',
    apiStyle: 'google',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
    supportsTools: true,
    supportsStreaming: true,
    freeTier: true,
    pricing: { input: 0.0, output: 0.0 },
    models: [
      {
        id: 'gemini-2.5-flash',
        name: 'Gemini 2.5 Flash',
        context: 1000000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'gemini-2.5-flash-lite',
        name: 'Gemini 2.5 Flash Lite',
        context: 1000000,
        pricing: { input: 0, output: 0 },
        free: true,
      },
      {
        id: 'gemini-1.5-flash',
        name: 'Gemini 1.5 Flash',
        context: 1000000,
        pricing: { input: 0.075, output: 0.3 },
      },
      {
        id: 'gemini-1.5-pro',
        name: 'Gemini 1.5 Pro',
        context: 2000000,
        pricing: { input: 1.25, output: 5.0 },
      },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
    }),
    buildUrl: (baseUrl, model, apiKey) =>
      `${baseUrl}/${model}:generateContent?key=${apiKey}`,
    formatRequest: (systemPrompt, messages, settings, tools) => {
      const contents = messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));
      const body = {
        contents,
        generationConfig: {
          maxOutputTokens: settings.max_tokens || 4096,
          temperature: settings.temperature ?? 0.7,
        },
      };
      if (systemPrompt) {
        body.systemInstruction = { parts: [{ text: systemPrompt }] };
      }
      if (tools?.length) {
        body.tools = [
          {
            functionDeclarations: tools.map((t) => ({
              name: t.name,
              description: t.description,
              parameters: t.parameters,
            })),
          },
        ];
      }
      return body;
    },
    parseResponse: (data) => ({
      content: data.candidates?.[0]?.content?.parts?.[0]?.text || '',
      toolCalls: (data.candidates?.[0]?.content?.parts || [])
        .filter((p) => p.functionCall)
        .map((p) => ({
          function: {
            name: p.functionCall.name,
            arguments: JSON.stringify(p.functionCall.args),
          },
        })),
      usage: {
        input_tokens: data.usageMetadata?.promptTokenCount || 0,
        output_tokens: data.usageMetadata?.candidatesTokenCount || 0,
      },
      model: data.modelVersion || '',
    }),
  },

  // ── GROQ ──────────────────────────────────────────────────────
  groq: {
    key: 'groq',
    name: 'Groq',
    apiStyle: 'openai',
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    supportsTools: true,
    supportsStreaming: true,
    freeTier: true,
    pricing: { input: 0.0, output: 0.0 },
    models: [
      {
        id: 'llama-3.3-70b-versatile',
        name: 'Llama 3.3 70B',
        context: 128000,
        pricing: { input: 0.59, output: 0.79 },
      },
      {
        id: 'llama-3.1-8b-instant',
        name: 'Llama 3.1 8B (Instant)',
        context: 128000,
        pricing: { input: 0.05, output: 0.08 },
      },
      {
        id: 'llama-3.2-3b-preview',
        name: 'Llama 3.2 3B',
        context: 128000,
        pricing: { input: 0.04, output: 0.04 },
      },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    }),
    formatRequest: (systemPrompt, messages, settings, tools) => ({
      model: settings.model || 'llama-3.3-70b-versatile',
      max_tokens: settings.max_tokens || 4096,
      temperature: settings.temperature ?? 0.7,
      messages: [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        ...messages,
      ],
      tools: tools?.map((t) => ({
        type: 'function',
        function: {
          name: t.name,
          description: t.description,
          parameters: t.parameters,
        },
      })),
    }),
    parseResponse: (data) => ({
      content: data.choices?.[0]?.message?.content || '',
      toolCalls: data.choices?.[0]?.message?.tool_calls || [],
      usage: {
        input_tokens: data.usage?.prompt_tokens || 0,
        output_tokens: data.usage?.completion_tokens || 0,
      },
      model: data.model,
    }),
  },

  // ── TOGETHER AI ───────────────────────────────────────────────
  together: {
    key: 'together',
    name: 'Together AI',
    apiStyle: 'openai',
    baseUrl: 'https://api.together.xyz/v1/chat/completions',
    supportsTools: false,
    supportsStreaming: true,
    freeTier: false,
    pricing: { input: 0.18, output: 0.18 },
    models: [
      {
        id: 'meta-llama/Llama-3.2-3B-Instruct-Turbo',
        name: 'Llama 3.2 3B',
        context: 128000,
        pricing: { input: 0.06, output: 0.06 },
      },
      {
        id: 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo',
        name: 'Llama 3.1 70B',
        context: 128000,
        pricing: { input: 0.54, output: 0.54 },
      },
      {
        id: 'Qwen/Qwen2.5-72B-Instruct-Turbo',
        name: 'Qwen 2.5 72B',
        context: 128000,
        pricing: { input: 0.58, output: 0.78 },
      },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    }),
    formatRequest: (systemPrompt, messages, settings) => ({
      model: settings.model || 'meta-llama/Llama-3.2-3B-Instruct-Turbo',
      max_tokens: settings.max_tokens || 4096,
      temperature: settings.temperature ?? 0.7,
      messages: [
        ...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
        ...messages,
      ],
    }),
    parseResponse: (data) => ({
      content: data.choices?.[0]?.message?.content || '',
      usage: {
        input_tokens: data.usage?.prompt_tokens || 0,
        output_tokens: data.usage?.completion_tokens || 0,
      },
      model: data.model,
    }),
  },
};

// Get provider by key
export function getProvider(key) {
  return AI_PROVIDERS[key] || null;
}

// Get all providers (for UI)
export function getAllProviders() {
  return Object.values(AI_PROVIDERS).map((p) => ({
    key: p.key,
    name: p.name,
    freeTier: p.freeTier,
    pricing: p.pricing,
    models: p.models,
    supportsTools: p.supportsTools,
    supportsStreaming: p.supportsStreaming,
  }));
}

// Get cheapest provider for a task
export function getCheapestProvider(requireTools = false) {
  const providers = Object.values(AI_PROVIDERS)
    .filter((p) => !requireTools || p.supportsTools)
    .sort((a, b) => a.pricing.input - b.pricing.input);

  return providers[0] || AI_PROVIDERS.deepseek;
}

// Get free tier providers
export function getFreeTierProviders() {
  return Object.values(AI_PROVIDERS)
    .filter((p) => p.freeTier)
    .map((p) => ({
      key: p.key,
      name: p.name,
      models: p.models.filter((m) => m.free || m.pricing.input === 0),
    }));
}

export default AI_PROVIDERS;
