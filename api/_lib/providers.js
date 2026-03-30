// AI Provider Registry - Comprehensive provider configuration
// Supports free tiers, multiple models, and flexible routing

export const AI_PROVIDERS = {
  // ── ANTHROPIC ─────────────────────────────────────────────────
  anthropic: {
    key: 'anthropic',
    name: 'Anthropic (Claude)',
    baseUrl: 'https://api.anthropic.com/v1/messages',
    supportsTools: true,
    supportsStreaming: true,
    freeTier: false,
    pricing: { input: 3.0, output: 15.0 }, // $/M tokens (Claude 3.5 Sonnet)
    models: [
      { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet', context: 200000, pricing: { input: 3.0, output: 15.0 } },
      { id: 'claude-3-5-haiku-20241022', name: 'Claude 3.5 Haiku', context: 200000, pricing: { input: 0.8, output: 4.0 } },
      { id: 'claude-3-opus-20240229', name: 'Claude 3 Opus', context: 200000, pricing: { input: 15.0, output: 75.0 } },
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
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    supportsTools: true,
    supportsStreaming: true,
    freeTier: false,
    pricing: { input: 2.5, output: 10.0 }, // GPT-4o mini is cheaper
    models: [
      { id: 'gpt-4o', name: 'GPT-4o', context: 128000, pricing: { input: 2.5, output: 10.0 } },
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini', context: 128000, pricing: { input: 0.15, output: 0.6 } },
      { id: 'o3-mini', name: 'o3 Mini', context: 200000, pricing: { input: 1.1, output: 4.4 } },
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
    baseUrl: 'https://api.deepseek.com/v1/chat/completions',
    supportsTools: false,
    supportsStreaming: true,
    freeTier: false,
    pricing: { input: 0.14, output: 0.28 }, // Extremely cheap!
    models: [
      { id: 'deepseek-chat', name: 'DeepSeek V3', context: 64000, pricing: { input: 0.14, output: 0.28 } },
      { id: 'deepseek-reasoner', name: 'DeepSeek R1', context: 64000, pricing: { input: 0.55, output: 2.19 } },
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
    baseUrl: 'https://api.moonshot.cn/v1/chat/completions',
    supportsTools: false,
    supportsStreaming: true,
    freeTier: true, // Has free tier
    pricing: { input: 0.0, output: 0.0 }, // Free tier available
    models: [
      { id: 'moonshot-v1-8k', name: 'Kimi 8K', context: 8192, pricing: { input: 0.0, output: 0.0 }, free: true },
      { id: 'moonshot-v1-32k', name: 'Kimi 32K', context: 32768, pricing: { input: 0.0, output: 0.0 }, free: true },
      { id: 'moonshot-v1-128k', name: 'Kimi 128K', context: 128000, pricing: { input: 0.6, output: 0.6 } },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    }),
    formatRequest: (systemPrompt, messages, settings) => ({
      model: settings.model || 'moonshot-v1-8k',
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

  // ── MISTRAL ───────────────────────────────────────────────────
  mistral: {
    key: 'mistral',
    name: 'Mistral AI',
    baseUrl: 'https://api.mistral.ai/v1/chat/completions',
    supportsTools: true,
    supportsStreaming: true,
    freeTier: true, // Free tier available
    pricing: { input: 0.0, output: 0.0 }, // Free tier
    models: [
      { id: 'mistral-tiny', name: 'Mistral Tiny', context: 32000, pricing: { input: 0.0, output: 0.0 }, free: true },
      { id: 'mistral-small-latest', name: 'Mistral Small', context: 32000, pricing: { input: 0.2, output: 0.6 } },
      { id: 'mistral-medium-latest', name: 'Mistral Medium', context: 32000, pricing: { input: 0.6, output: 1.8 } },
      { id: 'mistral-large-latest', name: 'Mistral Large', context: 32000, pricing: { input: 2.0, output: 6.0 } },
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
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    supportsTools: true,
    supportsStreaming: true,
    freeTier: true, // Many free models
    pricing: { input: 0.0, output: 0.0 }, // Varies by model
    models: [
      { id: 'meta-llama/llama-3.2-3b-instruct:free', name: 'Llama 3.2 3B (Free)', context: 128000, pricing: { input: 0, output: 0 }, free: true },
      { id: 'nvidia/llama-3.1-nemotron-70b-instruct:free', name: 'Nemotron 70B (Free)', context: 128000, pricing: { input: 0, output: 0 }, free: true },
      { id: 'google/gemini-2.0-flash-exp:free', name: 'Gemini 2.0 Flash (Free)', context: 1000000, pricing: { input: 0, output: 0 }, free: true },
      { id: 'anthropic/claude-3.5-sonnet', name: 'Claude 3.5 Sonnet (OR)', context: 200000, pricing: { input: 3.0, output: 15.0 } },
      { id: 'openai/gpt-4o-mini', name: 'GPT-4o Mini (OR)', context: 128000, pricing: { input: 0.15, output: 0.6 } },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'HTTP-Referer': 'https://the-brain-2.vercel.app',
      'X-Title': 'Spine AI',
    }),
    formatRequest: (systemPrompt, messages, settings, tools) => ({
      model: settings.model || 'meta-llama/llama-3.2-3b-instruct:free',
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

  // ── KILOCODE ──────────────────────────────────────────────────
  kilocode: {
    key: 'kilocode',
    name: 'Kilocode',
    baseUrl: 'https://api.kilocode.com/v1/chat/completions',
    supportsTools: true,
    supportsStreaming: true,
    freeTier: false,
    pricing: { input: 0.5, output: 2.0 },
    models: [
      { id: 'kilocode-mini', name: 'Kilocode Mini', context: 128000, pricing: { input: 0.1, output: 0.4 } },
      { id: 'kilocode-standard', name: 'Kilocode Standard', context: 128000, pricing: { input: 0.5, output: 2.0 } },
      { id: 'kilocode-premium', name: 'Kilocode Premium', context: 128000, pricing: { input: 2.0, output: 8.0 } },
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
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/models',
    supportsTools: true,
    supportsStreaming: true,
    freeTier: true, // Generous free tier
    pricing: { input: 0.0, output: 0.0 }, // Free tier
    models: [
      { id: 'gemini-2.0-flash-exp', name: 'Gemini 2.0 Flash', context: 1000000, pricing: { input: 0, output: 0 }, free: true },
      { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash', context: 1000000, pricing: { input: 0.075, output: 0.3 } },
      { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro', context: 2000000, pricing: { input: 1.25, output: 5.0 } },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    }),
    formatRequest: (systemPrompt, messages, settings, tools) => {
      // Gemini uses a different message format
      const geminiMessages = messages.map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));
      
      return {
        model: settings.model || 'gemini-2.0-flash-exp',
        contents: geminiMessages,
        generationConfig: {
          maxOutputTokens: settings.max_tokens || 4096,
          temperature: settings.temperature ?? 0.7,
        },
      };
    },
    parseResponse: (data) => ({
      content: data.candidates?.[0]?.content?.parts?.[0]?.text || '',
      usage: {
        input_tokens: data.usageMetadata?.promptTokenCount || 0,
        output_tokens: data.usageMetadata?.candidatesTokenCount || 0,
      },
      model: data.model,
    }),
  },

  // ── GROQ ──────────────────────────────────────────────────────
  groq: {
    key: 'groq',
    name: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    supportsTools: false,
    supportsStreaming: true,
    freeTier: true, // Very fast, cheap
    pricing: { input: 0.0, output: 0.0 }, // Very cheap
    models: [
      { id: 'llama-3.1-8b-instant', name: 'Llama 3.1 8B (Instant)', context: 128000, pricing: { input: 0.05, output: 0.08 } },
      { id: 'llama-3.3-70b-versatile', name: 'Llama 3.3 70B', context: 128000, pricing: { input: 0.59, output: 0.79 } },
      { id: 'mixtral-8x7b-32768', name: 'Mixtral 8x7B', context: 32768, pricing: { input: 0.24, output: 0.24 } },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    }),
    formatRequest: (systemPrompt, messages, settings) => ({
      model: settings.model || 'llama-3.1-8b-instant',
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

  // ── TOGETHER AI ───────────────────────────────────────────────
  together: {
    key: 'together',
    name: 'Together AI',
    baseUrl: 'https://api.together.xyz/v1/chat/completions',
    supportsTools: false,
    supportsStreaming: true,
    freeTier: false,
    pricing: { input: 0.18, output: 0.18 },
    models: [
      { id: 'meta-llama/Llama-3.2-3B-Instruct-Turbo', name: 'Llama 3.2 3B', context: 128000, pricing: { input: 0.06, output: 0.06 } },
      { id: 'meta-llama/Meta-Llama-3.1-70B-Instruct-Turbo', name: 'Llama 3.1 70B', context: 128000, pricing: { input: 0.54, output: 0.54 } },
      { id: 'Qwen/Qwen2.5-72B-Instruct-Turbo', name: 'Qwen 2.5 72B', context: 128000, pricing: { input: 0.58, output: 0.78 } },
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
  return Object.values(AI_PROVIDERS).map(p => ({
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
    .filter(p => !requireTools || p.supportsTools)
    .sort((a, b) => a.pricing.input - b.pricing.input);
  
  return providers[0] || AI_PROVIDERS.deepseek;
}

// Get free tier providers
export function getFreeTierProviders() {
  return Object.values(AI_PROVIDERS)
    .filter(p => p.freeTier)
    .map(p => ({
      key: p.key,
      name: p.name,
      models: p.models.filter(m => m.free || m.pricing.input === 0),
    }));
}

export default AI_PROVIDERS;
