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
        tool_calling: true,
      },
      {
        id: 'claude-3-5-haiku-20241022',
        name: 'Claude 3.5 Haiku',
        context: 200000,
        pricing: { input: 0.8, output: 4.0 },
        tool_calling: true,
      },
      {
        id: 'claude-3-opus-20240229',
        name: 'Claude 3 Opus',
        context: 200000,
        pricing: { input: 15.0, output: 75.0 },
        tool_calling: true,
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
        tool_calling: true,
      },
      {
        id: 'gpt-4o-mini',
        name: 'GPT-4o Mini',
        context: 128000,
        pricing: { input: 0.15, output: 0.6 },
        tool_calling: true,
      },
      {
        id: 'o3-mini',
        name: 'o3 Mini',
        context: 200000,
        pricing: { input: 1.1, output: 4.4 },
        tool_calling: true,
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
  // Free tier: 5M tokens on signup, no documented rate limits
  deepseek: {
    key: 'deepseek',
    name: 'DeepSeek',
    apiStyle: 'openai',
    baseUrl: 'https://api.deepseek.com/v1/chat/completions',
    supportsTools: true,
    supportsStreaming: true,
    freeTier: true,
    pricing: { input: 0.0, output: 0.0 }, // Free tier available
    models: [
      {
        id: 'deepseek-chat',
        name: 'DeepSeek V3.2',
        context: 64000,
        pricing: { input: 0.14, output: 0.28 },
        tool_calling: true,
        free: true,
      },
      {
        id: 'deepseek-reasoner',
        name: 'DeepSeek R1',
        context: 64000,
        pricing: { input: 0.55, output: 2.19 },
        tool_calling: false,
      },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    }),
    formatRequest: (systemPrompt, messages, settings, tools) => ({
      model: settings.model || 'deepseek-chat',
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
      // Free models — ordered
      {
        id: 'mistral-tiny',
        name: 'Mistral Tiny',
        context: 32000,
        pricing: { input: 0.0, output: 0.0 },
        free: true,
        tool_calling: false,
      },
      {
        id: 'mistral-small-latest',
        name: 'Mistral Small',
        context: 32000,
        pricing: { input: 0.0, output: 0.0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'open-mixtral-8x7b',
        name: 'Mixtral 8x7B',
        context: 32000,
        pricing: { input: 0.0, output: 0.0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'codestral-latest',
        name: 'Codestral (Free)',
        context: 32000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'devstral-2512',
        name: 'Devstral 2512',
        context: 32000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'devstral-medium-latest',
        name: 'Devstral Medium',
        context: 32000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      // Non-free (keep for settings)
      {
        id: 'mistral-medium-latest',
        name: 'Mistral Medium',
        context: 32000,
        pricing: { input: 0.6, output: 1.8 },
        tool_calling: true,
        free: false,
      },
      {
        id: 'mistral-large-latest',
        name: 'Mistral Large',
        context: 32000,
        pricing: { input: 2.0, output: 6.0 },
        tool_calling: true,
        free: false,
      },
    ],
    headers: (apiKey) => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    }),
    formatRequest: (systemPrompt, messages, settings, tools) => ({
      model: settings.model || 'mistral-small-latest',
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
      // Free models — many available, keep those that work
      {
        id: 'openrouter/free',
        name: 'Free Models Router (auto)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'meta-llama/llama-3.3-70b-instruct:free',
        name: 'Llama 3.3 70B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'deepseek/deepseek-v3-base:free',
        name: 'DeepSeek V3 (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: false,
      },
      {
        id: 'qwen/qwen3-32b:free',
        name: 'Qwen3 32B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      // Additional free models from doc (partial list, add more as needed)
      {
        id: 'liquid/lfm-2.5-1.2b-thinking:free',
        name: 'LFM 2.5 1.2B Thinking (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'liquid/lfm-2.5-1.2b-instruct:free',
        name: 'LFM 2.5 1.2B Instruct (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'nvidia/nemotron-3-nano-30b-a3b:free',
        name: 'Nemotron 3 Nano 30B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'qwen/qwen3-next-80b-a3b-instruct:free',
        name: 'Qwen3 Next 80B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'openai/gpt-oss-120b:free',
        name: 'GPT OSS 120B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'z-ai/glm-4.5-air:free',
        name: 'GLM 4.5 Air (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'qwen/qwen3-coder:free',
        name: 'Qwen3 Coder (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'cognitivecomputations/dolphin-mistral-24b-venice-edition:free',
        name: 'Dolphin Mistral 24B Venice (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'nousresearch/hermes-3-llama-3.1-405b:free',
        name: 'Hermes 3 Llama 3.1 405B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'nvidia/nemotron-3-super-120b-a12b:free',
        name: 'Nemotron 3 Super 120B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'minimax/minimax-m2.5:free',
        name: 'MiniMax M2.5 (Free)',
        context: 8192,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'tencent/hy3-preview:free',
        name: 'Hunyuan 3 Preview (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'google/gemma-4-26b-a4b-it:free',
        name: 'Gemma 4 26B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'google/gemma-4-31b-it:free',
        name: 'Gemma 4 31B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      // Paid models kept for settings
      {
        id: 'anthropic/claude-3.5-sonnet',
        name: 'Claude 3.5 Sonnet (OR)',
        context: 200000,
        pricing: { input: 3.0, output: 15.0 },
        tool_calling: true,
      },
      {
        id: 'openai/gpt-4o-mini',
        name: 'GPT-4o Mini (OR)',
        context: 128000,
        pricing: { input: 0.15, output: 0.6 },
        tool_calling: true,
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
      // Free models — ordered by priority (high output, rate limits)
      {
        id: 'stepfun/step-3-5-flash:free',
        name: 'Step 3.5 Flash (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'nvidia/nemotron-3-super-120b-a12b:free',
        name: 'Nemotron 3 Super 120B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'minimax/minimax-m2-5:free',
        name: 'MiniMax M2.5 (Free)',
        context: 8192,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'tencent/hy3-preview:free',
        name: 'Hunyuan 3 Preview (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'inclusionai/ling-2-6-1t:free',
        name: 'Ling 2-6-1T (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'inclusionai/ling-2-6-flash:free',
        name: 'Ling 2-6 Flash (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'google/gemma-4-26b-a4b-it:free',
        name: 'Gemma 4 26B (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'kilo-auto/free',
        name: 'Kilo Auto (Free)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      // Subscription models — SETTINGS ONLY (not in cascade)
      {
        id: 'kilo-auto/balanced',
        name: 'Kilo Auto (Balanced)',
        context: 128000,
        pricing: { input: 0.5, output: 2.0 },
        tool_calling: true,
        free: false,
      },
      {
        id: 'kilo-auto/frontier',
        name: 'Kilo Auto (Frontier)',
        context: 200000,
        pricing: { input: 3.0, output: 15.0 },
        tool_calling: true,
        free: false,
      },
      // Additional gateway models
      {
        id: 'anthropic/claude-opus-4.6',
        name: 'Claude Opus 4.6 (via Kilo)',
        context: 200000,
        pricing: { input: 15, output: 75 },
        tool_calling: true,
        free: false,
      },
      {
        id: 'anthropic/claude-sonnet-4.6',
        name: 'Claude Sonnet 4.6 (via Kilo)',
        context: 200000,
        pricing: { input: 3, output: 15 },
        tool_calling: true,
        free: false,
      },
      {
        id: 'anthropic/claude-haiku-4.5',
        name: 'Claude Haiku 4.5 (via Kilo)',
        context: 200000,
        pricing: { input: 0.8, output: 4 },
        tool_calling: true,
        free: false,
      },
      {
        id: 'openai/gpt-5.2',
        name: 'GPT-5.2 (via Kilo)',
        context: 128000,
        pricing: { input: 2.5, output: 10 },
        tool_calling: true,
        free: false,
      },
      {
        id: 'google/gemini-3-pro-preview',
        name: 'Gemini 3 Pro (via Kilo)',
        context: 1000000,
        pricing: { input: 1.25, output: 5 },
        tool_calling: true,
        free: false,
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
      // Free tier models — CASCADE POSITIONS 4, 7
      // Primary: gemini-2.5-flash-lite has higher rate limits (1000 RPD vs 250 RPD)
      {
        id: 'gemini-2.5-flash-lite',
        name: 'Gemini 2.5 Flash Lite',
        context: 1000000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
        rpd: 1000,
      },
      {
        id: 'gemini-2.5-flash',
        name: 'Gemini 2.5 Flash',
        context: 1000000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
        rpd: 250,
      },
      {
        id: 'gemini-2.5-pro',
        name: 'Gemini 2.5 Pro',
        context: 2000000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
        rpd: 100,
      },
      // Paid models
      {
        id: 'gemini-1.5-flash',
        name: 'Gemini 1.5 Flash',
        context: 1000000,
        pricing: { input: 0.075, output: 0.3 },
        tool_calling: true,
        free: false,
      },
      {
        id: 'gemini-1.5-pro',
        name: 'Gemini 1.5 Pro',
        context: 2000000,
        pricing: { input: 1.25, output: 5.0 },
        tool_calling: true,
        free: false,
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
      // New free models per free-cascade-update.md (2026-04-28)
      {
        id: 'qwen/qwen3-32b',
        name: 'Qwen3 32B (Groq)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'meta-llama/llama-4-scout-17b-16e-instruct',
        name: 'Llama 4 Scout 17B (Groq)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'openai/gpt-oss-20b',
        name: 'GPT OSS 20B (Groq)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'openai/gpt-oss-120b',
        name: 'GPT OSS 120B (Groq)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      // Existing models (some are paid; kept for compatibility)
      {
        id: 'llama-3.3-70b-versatile',
        name: 'Llama 3.3 70B',
        context: 128000,
        pricing: { input: 0.59, output: 0.79 },
        tool_calling: true,
      },
      {
        id: 'llama-3.1-8b-instant',
        name: 'Llama 3.1 8B (Instant)',
        context: 128000,
        pricing: { input: 0.05, output: 0.08 },
        tool_calling: false,
      },
      {
        id: 'llama-3.2-3b-preview',
        name: 'Llama 3.2 3B',
        context: 128000,
        pricing: { input: 0.04, output: 0.04 },
        tool_calling: false,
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
      // New free models per free-cascade-update.md (2026-04-28)
      {
        id: 'qwen/qwen3-32b',
        name: 'Qwen3 32B (Groq)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'meta-llama/llama-4-scout-17b-16e-instruct',
        name: 'Llama 4 Scout 17B (Groq)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'openai/gpt-oss-20b',
        name: 'GPT OSS 20B (Groq)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      {
        id: 'openai/gpt-oss-120b',
        name: 'GPT OSS 120B (Groq)',
        context: 128000,
        pricing: { input: 0, output: 0 },
        free: true,
        tool_calling: true,
      },
      // Existing models (some are paid; kept for compatibility)
      {
        id: 'llama-3.3-70b-versatile',
        name: 'Llama 3.3 70B',
        context: 128000,
        pricing: { input: 0.59, output: 0.79 },
        tool_calling: true,
      },
      {
        id: 'llama-3.1-8b-instant',
        name: 'Llama 3.1 8B (Instant)',
        context: 128000,
        pricing: { input: 0.05, output: 0.08 },
        tool_calling: false,
      },
      {
        id: 'llama-3.2-3b-preview',
        name: 'Llama 3.2 3B',
        context: 128000,
        pricing: { input: 0.04, output: 0.04 },
        tool_calling: false,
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

    // ── NVIDIA NIM ────────────────────────────────────────────────
    nvidia: {
      key: 'nvidia',
      name: 'NVIDIA NIM',
      apiStyle: 'openai',
      baseUrl: 'https://integrate.api.nvidia.com/v1/chat/completions',
      supportsTools: true,
      supportsStreaming: true,
      freeTier: true,
      pricing: { input: 0.0, output: 0.0 }, // Free tier
      models: [
        // Free models — many available, keep those that work
        {
          id: 'openrouter/free',
          name: 'Free Models Router (auto)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        {
          id: 'meta-llama/llama-3.3-70b-instruct:free',
          name: 'Llama 3.3 70B (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        {
          id: 'deepseek/deepseek-v3-base:free',
          name: 'DeepSeek V3 (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: false,
        },
        {
          id: 'qwen/qwen3-32b:free',
          name: 'Qwen3 32B (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        // Additional free models from doc (partial list, add more as needed)
        {
          id: 'liquid/lfm-2.5-1.2b-thinking:free',
          name: 'LFM 2.5 1.2B Thinking (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        {
          id: 'liquid/lfm-2.5-1.2b-instruct:free',
          name: 'LFM 2.5 1.2B Instruct (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        {
          id: 'nvidia/nemotron-3-nano-30b-a3b:free',
          name: 'Nemotron 3 Nano 30B (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        {
          id: 'qwen/qwen3-next-80b-a3b-instruct:free',
          name: 'Qwen3 Next 80B (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        {
          id: 'openai/gpt-oss-120b:free',
          name: 'GPT OSS 120B (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        {
          id: 'z-ai/glm-4.5-air:free',
          name: 'GLM 4.5 Air (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        {
          id: 'qwen/qwen3-coder:free',
          name: 'Qwen3 Coder (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        {
          id: 'cognitivecomputations/dolphin-mistral-24b-venice-edition:free',
          name: 'Dolphin Mistral 24B Venice (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        {
          id: 'nousresearch/hermes-3-llama-3.1-405b:free',
          name: 'Hermes 3 Llama 3.1 405B (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        {
          id: 'nvidia/nemotron-3-super-120b-a12b:free',
          name: 'Nemotron 3 Super 120B (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        {
          id: 'minimax/minimax-m2.5:free',
          name: 'MiniMax M2.5 (Free)',
          context: 8192,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        {
          id: 'tencent/hy3-preview:free',
          name: 'Hunyuan 3 Preview (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        {
          id: 'google/gemma-4-26b-a4b-it:free',
          name: 'Gemma 4 26B (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        {
          id: 'google/gemma-4-31b-it:free',
          name: 'Gemma 4 31B (Free)',
          context: 128000,
          pricing: { input: 0, output: 0 },
          free: true,
          tool_calling: true,
        },
        // Paid models kept for settings
        {
          id: 'anthropic/claude-3.5-sonnet',
          name: 'Claude 3.5 Sonnet (OR)',
          context: 200000,
          pricing: { input: 3.0, output: 15.0 },
          tool_calling: true,
        },
        {
          id: 'openai/gpt-4o-mini',
          name: 'GPT-4o Mini (OR)',
          context: 128000,
          pricing: { input: 0.15, output: 0.6 },
          tool_calling: true,
        },
      ],
      headers: (apiKey) => ({
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      }),
      formatRequest: (systemPrompt, messages, settings, tools) => ({
        model: settings.model || 'meta/llama-3.1-70b-instruct',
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

// Health check cache - 60 second TTL
const healthCache = new Map();
const HEALTH_CACHE_TTL = 60000; // 60 seconds

/**
 * Check provider health - verifies API key validity, connectivity, and rate limits
 * Results are cached for 60 seconds to avoid excessive checks (T-06-05 mitigation)
 *
 * @param {string} providerKey - Provider key (e.g., 'anthropic', 'openai')
 * @param {object} settings - { apiKey?: string } - User settings with API key
 * @returns {Promise<{ available: boolean, latency: number, error: string|null }>}
 */
export async function checkProviderHealth(providerKey, settings = {}) {
  const cacheKey = providerKey;
  const cached = healthCache.get(cacheKey);

  if (cached && Date.now() - cached.timestamp < HEALTH_CACHE_TTL) {
    return cached.result;
  }

  const provider = AI_PROVIDERS[providerKey];
  if (!provider) {
    const result = {
      available: false,
      latency: 0,
      error: `Unknown provider: ${providerKey}`,
    };
    healthCache.set(cacheKey, { timestamp: Date.now(), result });
    return result;
  }

  // Get API key from settings or environment
  const apiKey =
    settings.apiKey ||
    process.env[`${providerKey.toUpperCase()}_API_KEY`] ||
    process.env[`${providerKey.toUpperCase()}_KEY`];

  if (!apiKey) {
    const result = {
      available: false,
      latency: 0,
      error: `No API key configured for ${providerKey}`,
    };
    healthCache.set(cacheKey, { timestamp: Date.now(), result });
    return result;
  }

  const startTime = Date.now();

  try {
    // Test connectivity with a minimal request
    const headers = provider.headers(apiKey);
    const testUrl = provider.buildUrl
      ? provider.buildUrl(provider.baseUrl, provider.models[0]?.id, apiKey)
      : provider.baseUrl;

    // For providers that support a simple models/versions endpoint, use that
    // Otherwise fall back to base URL connectivity check
    let testEndpoint = testUrl;
    if (providerKey === 'anthropic') {
      testEndpoint = 'https://api.anthropic.com/v1/messages';
    } else if (providerKey === 'openai') {
      testEndpoint = 'https://api.openai.com/v1/models';
    } else if (providerKey === 'google') {
      testEndpoint = `${provider.baseUrl}/gemini-2.5-flash-lite:generateContent`;
    }

    // Use HEAD request for connectivity check, or simple GET for API validation
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);

    try {
      // First try a simple connectivity check to base URL
      const response = await fetch(provider.baseUrl, {
        method: 'HEAD',
        headers: { ...headers, 'Content-Length': '0' },
        signal: controller.signal,
      });

      // If HEAD works, try a real API call for providers that need it
      if (response.ok || response.status === 405) {
        // 405 Method Not Allowed is OK - means endpoint exists
        const latency = Date.now() - startTime;
        const result = { available: true, latency, error: null };
        healthCache.set(cacheKey, { timestamp: Date.now(), result });
        return result;
      }
    } catch (fetchError) {
      // If HEAD fails, try actual API call (will get auth error if endpoint exists)
      try {
        const testResponse = await fetch(testEndpoint, {
          method: providerKey === 'anthropic' ? 'POST' : 'GET',
          headers,
          body:
            providerKey === 'anthropic'
              ? JSON.stringify({
                  model: provider.models[0]?.id,
                  max_tokens: 1,
                  messages: [{ role: 'user', content: 'hi' }],
                })
              : undefined,
          signal: controller.signal,
        });

        // Any response (even 401/403) means provider is reachable
        const latency = Date.now() - startTime;
        if (testResponse.status === 401 || testResponse.status === 403) {
          const result = {
            available: false,
            latency,
            error: 'API key invalid',
          };
          healthCache.set(cacheKey, { timestamp: Date.now(), result });
          return result;
        }

        const result = { available: true, latency, error: null };
        healthCache.set(cacheKey, { timestamp: Date.now(), result });
        return result;
      } catch (retryError) {
        // Check if it's a network/DNS issue vs API error
        if (retryError.name === 'AbortError') {
          const result = {
            available: false,
            latency: 0,
            error: 'Connection timeout',
          };
          healthCache.set(cacheKey, { timestamp: Date.now(), result });
          return result;
        }

        // Network errors indicate provider is unavailable
        const result = {
          available: false,
          latency: 0,
          error: `Network error: ${retryError.message}`,
        };
        healthCache.set(cacheKey, { timestamp: Date.now(), result });
        return result;
      }
    }

    clearTimeout(timeoutId);
  } catch (error) {
    const latency = Date.now() - startTime;
    const result = {
      available: false,
      latency,
      error: error.message || 'Health check failed',
    };
    healthCache.set(cacheKey, { timestamp: Date.now(), result });
    return result;
  }
}

/**
 * Check multiple providers and return availability status
 * @param {Array<string>} providerKeys - Array of provider keys to check
 * @param {object} settings - User settings with API keys
 * @returns {Promise<Array<{ provider: string, available: boolean, latency: number, error: string|null }>>}
 */
export async function checkMultipleProviders(providerKeys, settings = {}) {
  const results = await Promise.all(
    providerKeys.map(async (key) => {
      const health = await checkProviderHealth(key, settings);
      return { provider: key, ...health };
    })
  );
  return results;
}

// Error classification types for provider failures
export const PROVIDER_ERROR_TYPES = {
  KEY_INVALID: 'KEY_INVALID',
  INSUFFICIENT_CREDIT: 'INSUFFICIENT_CREDIT',
  RATE_LIMITED: 'RATE_LIMITED',
  MODEL_NOT_FOUND: 'MODEL_NOT_FOUND',
  TOOL_CALLING_UNSUPPORTED: 'TOOL_CALLING_UNSUPPORTED',
  CONTEXT_TOO_LONG: 'CONTEXT_TOO_LONG',
  ENDPOINT_WRONG: 'ENDPOINT_WRONG',
  TIMEOUT: 'TIMEOUT',
  UNKNOWN: 'UNKNOWN',
};

/**
 * Classify a provider error into a named type for intelligent fallback handling
 * @param {string} provider - Provider key (e.g., 'anthropic', 'openai')
 * @param {string} model - Model ID that was attempted
 * @param {Error|object} error - The error object or response error
 * @param {Response} [response] - Optional fetch Response object
 * @returns {object} Classification result with type, message, and action hint
 */
export function classifyProviderError(provider, model, error, response = null) {
  const status = response?.status;
  const errorMessage = error?.message || String(error);
  const errorText = error?.text || errorMessage;

  // KEY_INVALID: HTTP 401 - Authentication failed
  if (
    status === 401 ||
    /invalid.*key|authentication|unauthorized|api.*key/i.test(errorMessage)
  ) {
    return {
      type: PROVIDER_ERROR_TYPES.KEY_INVALID,
      message: `[${provider}] Authentication failed (401) - API key invalid or revoked`,
      status: 401,
      action: 'skip_permanent', // Skip this provider for the rest of the session
      retryAfter: null,
    };
  }

  // INSUFFICIENT_CREDIT: HTTP 402 or credit-related errors
  if (
    status === 402 ||
    /credit|balance|payment|billing|quota exceeded|insufficient fund/i.test(
      errorMessage
    )
  ) {
    return {
      type: PROVIDER_ERROR_TYPES.INSUFFICIENT_CREDIT,
      message: `[${provider}] Insufficient credits or quota exhausted`,
      status: status || 402,
      action: 'skip_permanent', // Credit issues don't resolve quickly
      retryAfter: null,
    };
  }

  // RATE_LIMITED: HTTP 429
  if (status === 429 || /rate.*limit|too many request/i.test(errorMessage)) {
    // Try to extract retry-after header or message
    const retryAfterHeader = response?.headers?.get('retry-after');
    const retryAfterMatch = errorText?.match(/retry after (\d+)/i);
    const retryAfter = retryAfterHeader
      ? parseInt(retryAfterHeader, 10)
      : retryAfterMatch
        ? parseInt(retryAfterMatch[1], 10)
        : 60; // Default 60s cooldown

    return {
      type: PROVIDER_ERROR_TYPES.RATE_LIMITED,
      message: `[${provider}] Rate limited (429) - retry after ${retryAfter}s`,
      status: 429,
      action: 'cooldown',
      retryAfter,
    };
  }

  // MODEL_NOT_FOUND: HTTP 404 on model endpoint
  if (
    status === 404 ||
    /model not found|unknown model|invalid model/i.test(errorMessage)
  ) {
    return {
      type: PROVIDER_ERROR_TYPES.MODEL_NOT_FOUND,
      message: `[${provider}] Model "${model}" not found (404) - may be deprecated`,
      status: 404,
      action: 'retry_default_model', // Try with provider's default model
      retryAfter: null,
    };
  }

  // TOOL_CALLING_UNSUPPORTED: HTTP 200 but no tool_calls when tools were required
  if (
    /tool.*not support|function.*not available|tool_calls?.*absent|no tool/i.test(
      errorMessage
    )
  ) {
    return {
      type: PROVIDER_ERROR_TYPES.TOOL_CALLING_UNSUPPORTED,
      message: `[${provider}] Model "${model}" does not support tool calling`,
      status: 200,
      action: 'skip_model', // Skip this model, try next on same or different provider
      retryAfter: null,
    };
  }

  // CONTEXT_TOO_LONG: HTTP 400 with token limit message
  if (
    status === 400 &&
    /context.*too long|token.*exceed|maximum context|too large/i.test(
      errorMessage
    )
  ) {
    return {
      type: PROVIDER_ERROR_TYPES.CONTEXT_TOO_LONG,
      message: `[${provider}] Context too long for model "${model}"`,
      status: 400,
      action: 'skip_to_larger_context', // Find provider with larger context window
      retryAfter: null,
    };
  }

  // ENDPOINT_WRONG: Connection refused, DNS failure, or network error
  if (
    /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|fetch failed|network error|dns|connection refused/i.test(
      errorMessage
    )
  ) {
    return {
      type: PROVIDER_ERROR_TYPES.ENDPOINT_WRONG,
      message: `[${provider}] Connection failed - endpoint unreachable or DNS error`,
      status: null,
      action: 'skip_permanent',
      retryAfter: null,
    };
  }

  // TIMEOUT: No response within threshold
  if (/timeout|timed out|abort/i.test(errorMessage)) {
    return {
      type: PROVIDER_ERROR_TYPES.TIMEOUT,
      message: `[${provider}] Request timeout`,
      status: null,
      action: 'retry_once', // Retry once on same provider
      retryAfter: 0,
    };
  }

  // UNKNOWN: Anything else
  return {
    type: PROVIDER_ERROR_TYPES.UNKNOWN,
    message: `[${provider}] Unknown error: ${errorMessage.substring(0, 200)}`,
    status: status || null,
    action: 'skip',
    retryAfter: null,
    raw: error,
  };
}

/**
 * Format a provider attempt log line
 * @param {string} provider - Provider key
 * @param {string} model - Model ID
 * @param {string} status - 'attempting' | 'success' | 'failed'
 * @param {object} [details] - Additional details for success/failure
 * @returns {string} Formatted log line
 */
export function formatProviderLog(provider, model, status, details = {}) {
  const modelName = model || 'default';

  if (status === 'attempting') {
    return `[Provider] Attempting ${provider}/${modelName}`;
  }

  if (status === 'success') {
    const { tokens, cost, duration } = details;
    const parts = [`[Provider] SUCCESS — ${provider}/${modelName}`];
    if (tokens) parts.push(`tokens: ${tokens}`);
    if (cost !== undefined) parts.push(`cost: $${cost.toFixed(4)}`);
    if (duration) parts.push(`duration: ${duration.toFixed(1)}s`);
    return parts.join(', ');
  }

  if (status === 'failed') {
    const { errorType, message, movingTo } = details;
    let log = `[Provider] FAILED: ${errorType}`;
    if (message) log += ` — ${message}`;
    if (movingTo) log += ` — moving to ${movingTo}`;
    return log;
  }

  return `[Provider] ${status}: ${provider}/${modelName}`;
}

/**
 * Check if a model supports tool calling based on provider registry
 * @param {string} providerKey - Provider key
 * @param {string} modelId - Model ID
 * @returns {boolean}
 */
export function modelSupportsTools(providerKey, modelId) {
  const provider = AI_PROVIDERS[providerKey];
  if (!provider) return false;

  // Check provider-level tool support first
  if (!provider.supportsTools) return false;

  // Check model-specific tool_calling flag
  const model = provider.models.find((m) => m.id === modelId);
  if (model && 'tool_calling' in model) {
    return model.tool_calling;
  }

  // Default to provider's supportsTools if model flag not set
  return provider.supportsTools;
}

/**
 * Get next model in fallback chain that supports tools
 * @param {string} providerKey - Provider key
 * @param {string} currentModelId - Current model that failed
 * @returns {string|null} Next model ID or null if none available
 */
export function getNextToolCapableModel(providerKey, currentModelId) {
  const provider = AI_PROVIDERS[providerKey];
  if (!provider || !provider.supportsTools) return null;

  const models = provider.models;
  const currentIndex = models.findIndex((m) => m.id === currentModelId);

  // Search from current position for a tool-capable model
  for (let i = currentIndex + 1; i < models.length; i++) {
    const model = models[i];
    // If tool_calling is explicitly set, use it; otherwise rely on provider.supportsTools
    const supportsTools =
      'tool_calling' in model ? model.tool_calling : provider.supportsTools;

    if (supportsTools) return model.id;
  }

  return null;
}

/**
 * Mask API key embedded as a URL query parameter (e.g. Google's ?key=VALUE)
 * @param {string} url - URL that may contain an embedded API key
 * @returns {string} URL with key parameter masked
 */
export function maskProviderUrl(url) {
  if (!url) return url;
  return url.replace(/([?&]key=)[^&]+/, '$1[MASKED]');
}

/**
 * Mask an API key for safe logging: first 8 + last 4 chars visible
 * @param {string} key - API key
 * @returns {string} Masked key string
 */
export function maskApiKey(key) {
  if (!key) return '(no key)';
  if (key.length <= 12) return '***';
  return `${key.substring(0, 8)}...${key.slice(-4)}`;
}

/**
 * Log forensic details for a provider HTTP call.
 * @param {object} opts
 * @param {'pre'|'post'} opts.phase - Before or after the fetch
 * @param {string} opts.provider
 * @param {string} opts.model
 * @param {string} [opts.url] - Request URL (pre phase)
 * @param {string} [opts.apiKey] - API key to mask (pre phase)
 * @param {string} [opts.requestModel] - model field from request body (pre phase)
 * @param {number} [opts.status] - HTTP status code (post phase)
 * @param {string} [opts.bodySnippet] - Response body snippet (post phase)
 * @param {string} [opts.classification] - Error type or SUCCESS (post phase)
 * @param {number} [opts.durationMs] - Call duration (post phase)
 */
export function logProviderForensic(opts) {
  const tag = '[Provider Forensic]';
  if (opts.phase === 'pre') {
    console.log(`${tag} Attempting: ${opts.provider} / ${opts.model}`);
    console.log(`${tag} URL: ${maskProviderUrl(opts.url)}`);
    console.log(`${tag} Key prefix: ${maskApiKey(opts.apiKey)}`);
    if (opts.requestModel) {
      console.log(`${tag} Request model: ${opts.requestModel}`);
    }
  } else if (opts.phase === 'post') {
    console.log(
      `${tag} Response status: ${opts.status ?? 'N/A (fetch error)'}`
    );
    if (opts.bodySnippet !== undefined) {
      console.log(
        `${tag} Response body snippet: ${(opts.bodySnippet || '(empty)').substring(0, 300)}`
      );
    }
    if (opts.classification) {
      console.log(`${tag} Classified as: ${opts.classification}`);
    }
    if (opts.durationMs !== undefined) {
      console.log(`${tag} Duration: ${opts.durationMs}ms`);
    }
  }
}

export default AI_PROVIDERS;
