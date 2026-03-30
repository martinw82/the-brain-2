import { useState, useEffect } from 'react';
import { C, S } from '../../utils/constants.js';
import { userAISettings } from '../../api.js';

// ── AI PROVIDER SETTINGS COMPONENT ───────────────────────────
const AIProviderSettings = () => {
  const [aiSettings, setAiSettings] = useState({
    provider: 'openrouter',
    model: 'meta-llama/llama-3.2-3b-instruct:free',
    max_tokens: 1000,
    temperature: 0.7,
    api_key: '',
  });
  const [providers, setProviders] = useState([]);
  const [freeProviders, setFreeProviders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [activeTab, setActiveTab] = useState('all'); // 'all', 'free', 'cheap'

  useEffect(() => {
    // Load settings and providers on mount
    Promise.all([
      userAISettings.get(),
      userAISettings.getProviders(),
    ])
      .then(([settingsData, providersData]) => {
        // Apply saved settings
        if (settingsData.settings) {
          setAiSettings((prev) => ({ 
            ...prev, 
            ...settingsData.settings, 
            api_key: '' // Don't show saved key
          }));
        }
        // Set providers list
        if (providersData.providers) {
          setProviders(providersData.providers);
        }
        if (providersData.freeTierProviders) {
          setFreeProviders(providersData.freeTierProviders);
        }
      })
      .catch((e) => console.error('[AI Settings] Error loading:', e.message));
  }, []);

  const handleSave = async () => {
    setLoading(true);
    try {
      await userAISettings.update({
        provider: aiSettings.provider,
        model: aiSettings.model,
        max_tokens: aiSettings.max_tokens,
        temperature: aiSettings.temperature,
        api_key: aiSettings.api_key || undefined, // Only send if provided
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      alert('Failed to save AI settings');
    } finally {
      setLoading(false);
    }
  };

  const handleClearKey = async () => {
    await userAISettings.deleteKey();
    setAiSettings((prev) => ({ ...prev, api_key: '' }));
    alert('API key cleared - will use server default');
  };

  const selectedProvider = providers.find((p) => p.key === aiSettings.provider);
  const models = selectedProvider?.models || [];
  
  // Filter providers based on active tab
  const filteredProviders = providers.filter((p) => {
    if (activeTab === 'free') return p.freeTier;
    if (activeTab === 'cheap') return p.pricing.input < 0.5;
    return true;
  });

  return (
    <div
      style={{
        padding: '12px',
        background: `${C.purple}08`,
        border: `1px solid ${C.purple}30`,
        borderRadius: 6,
      }}
    >
      <div
        style={{
          fontSize: 11,
          fontWeight: 600,
          color: C.text,
          marginBottom: 8,
        }}
      >
        🤖 AI Provider
      </div>

      {/* Provider Filter Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
        {['all', 'free', 'cheap'].map((tab) => (
          <button
            key={tab}
            style={{
              ...S.btn(activeTab === tab ? 'primary' : 'ghost'),
              fontSize: 8,
              padding: '4px 8px',
              textTransform: 'capitalize',
              background: activeTab === tab ? C.purple : 'transparent',
            }}
            onClick={() => setActiveTab(tab)}
          >
            {tab === 'all' && '🌐 All'}
            {tab === 'free' && '🆓 Free Tier'}
            {tab === 'cheap' && '💰 Under $0.5/M'}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Provider Selection */}
        <div>
          <span style={{ ...S.label(C.purple), fontSize: 8 }}>Provider</span>
          <select
            style={S.sel}
            value={aiSettings.provider}
            onChange={(e) => {
              const provider = providers.find((p) => p.key === e.target.value);
              setAiSettings((prev) => ({
                ...prev,
                provider: e.target.value,
                model: provider?.models?.[0]?.id || '',
              }));
            }}
          >
            {filteredProviders.map((p) => (
              <option key={p.key} value={p.key}>
                {p.name} {p.freeTier ? '🆓' : ''} - ${p.pricing.input}/M tok
              </option>
            ))}
          </select>
          <div style={{ fontSize: 8, color: C.muted, marginTop: 2 }}>
            {selectedProvider?.freeTier ? (
              <span style={{ color: C.green }}>✅ Free tier available</span>
            ) : (
              <span>💳 ${selectedProvider?.pricing.input}/M input, ${selectedProvider?.pricing.output}/M output</span>
            )}
          </div>
        </div>

        {/* Model Selection */}
        <div>
          <span style={{ ...S.label(C.purple), fontSize: 8 }}>Model</span>
          <select
            style={S.sel}
            value={aiSettings.model}
            onChange={(e) =>
              setAiSettings((prev) => ({ ...prev, model: e.target.value }))
            }
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} {m.free ? '🆓' : ''} ({m.context.toLocaleString()} ctx)
              </option>
            ))}
          </select>
          {selectedProvider && (
            <div style={{ fontSize: 8, color: C.muted, marginTop: 2 }}>
              Context: {models.find(m => m.id === aiSettings.model)?.context.toLocaleString()} tokens
              {' | '}
              {selectedProvider.supportsTools ? '✅ Tools supported' : '❌ No tools'}
            </div>
          )}
        </div>

        {/* API Key */}
        <div>
          <span style={{ ...S.label(C.purple), fontSize: 8 }}>
            API Key (optional)
          </span>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              type={showKey ? 'text' : 'password'}
              style={{ ...S.input, flex: 1, fontFamily: 'monospace' }}
              placeholder="Leave blank to use server default"
              value={aiSettings.api_key}
              onChange={(e) =>
                setAiSettings((prev) => ({ ...prev, api_key: e.target.value }))
              }
            />
            <button
              style={{ ...S.btn('ghost'), padding: '5px 10px' }}
              onClick={() => setShowKey(!showKey)}
            >
              {showKey ? '🙈' : '👁️'}
            </button>
          </div>
          <div style={{ fontSize: 8, color: C.muted, marginTop: 2 }}>
            Your key is encrypted.{' '}
            {aiSettings.api_key
              ? '💾 Will be saved'
              : '🌐 Using server default'}
          </div>
        </div>

        {/* Advanced Settings */}
        <div
          style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}
        >
          <div>
            <span style={{ ...S.label(C.purple), fontSize: 8 }}>
              Max Tokens
            </span>
            <input
              type="number"
              style={S.input}
              value={aiSettings.max_tokens}
              onChange={(e) =>
                setAiSettings((prev) => ({
                  ...prev,
                  max_tokens: Number(e.target.value),
                }))
              }
              min={100}
              max={4000}
            />
          </div>
          <div>
            <span style={{ ...S.label(C.purple), fontSize: 8 }}>
              Temperature
            </span>
            <input
              type="number"
              style={S.input}
              value={aiSettings.temperature}
              onChange={(e) =>
                setAiSettings((prev) => ({
                  ...prev,
                  temperature: Number(e.target.value),
                }))
              }
              min={0}
              max={1}
              step={0.1}
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button
            style={{ ...S.btn('primary'), flex: 1, background: C.purple }}
            onClick={handleSave}
            disabled={loading}
          >
            {loading
              ? '⏳ Saving...'
              : saved
                ? '✓ Saved!'
                : '💾 Save AI Settings'}
          </button>
          <button
            style={{ ...S.btn('ghost') }}
            onClick={handleClearKey}
            title="Clear personal API key"
          >
            🗑️ Clear Key
          </button>
        </div>

        {/* Provider Info */}
        <div
          style={{
            fontSize: 8,
            color: C.muted,
            padding: '8px',
            background: C.bg,
            borderRadius: 4,
          }}
        >
          <div style={{ marginBottom: 4 }}>
            <strong>💡 About {selectedProvider?.name}</strong>
            {selectedProvider?.freeTier && (
              <span style={{ color: C.green, marginLeft: 8 }}>🆓 Free tier</span>
            )}
          </div>
          <div style={{ marginBottom: 4 }}>
            💰 Input: ${selectedProvider?.pricing?.input}/M | Output: ${selectedProvider?.pricing?.output}/M
          </div>
          <div style={{ marginBottom: 4 }}>
            🔧 Tools: {selectedProvider?.supportsTools ? '✅ Supported' : '❌ Not supported'}
            {' | '}
            📡 Streaming: {selectedProvider?.supportsStreaming ? '✅' : '❌'}
          </div>
          
          {/* Provider-specific notes */}
          {selectedProvider?.key === 'deepseek' && (
            <div style={{ color: C.amber }}>🔥 Cheapest paid option - great for testing</div>
          )}
          {selectedProvider?.key === 'openrouter' && (
            <div style={{ color: C.green }}>🎁 Many free models available - best for testing!</div>
          )}
          {selectedProvider?.key === 'moonshot' && (
            <div>🇨🇳 Chinese-optimized models with generous free tier</div>
          )}
          {selectedProvider?.key === 'mistral' && (
            <div>🎁 Free tier with Mistral Tiny - good for simple tasks</div>
          )}
          {selectedProvider?.key === 'groq' && (
            <div>⚡ Extremely fast inference - great for real-time use</div>
          )}
          {selectedProvider?.key === 'google' && (
            <div>🎁 Very generous free tier with Gemini Flash</div>
          )}
          {selectedProvider?.key === 'anthropic' && (
            <div>🥇 Best tool use - recommended for agent workflows</div>
          )}
          
          {/* Recommended for testing */}
          <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px solid ${C.border}` }}>
            <strong>🎯 Recommended for Testing:</strong>
            <div>• Free: OpenRouter (Llama 3.2 3B free) or Google Gemini Flash</div>
            <div>• Cheap: DeepSeek V3 ($0.14/M input)</div>
            <div>• Best tools: Anthropic Claude 3.5 Sonnet</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AIProviderSettings;
