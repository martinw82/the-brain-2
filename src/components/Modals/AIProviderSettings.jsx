import { useState, useEffect } from 'react';
import { C, S } from '../../utils/constants.js';
import { userAISettings } from '../../api.js';

// ── AI PROVIDER SETTINGS COMPONENT ───────────────────────────
const AIProviderSettings = () => {
  const [aiSettings, setAiSettings] = useState({
    provider: 'openrouter',
    model: 'meta-llama/llama-3.3-70b-instruct:free',
    max_tokens: 1000,
    temperature: 0.7,
    api_key: '',
  });
  const [providers, setProviders] = useState([]);
  const [configuredCount, setConfiguredCount] = useState(0);
  const [unconfiguredPaid, setUnconfiguredPaid] = useState([]);
  const [hasAnthropic, setHasAnthropic] = useState(false);
  const [hasOpenAI, setHasOpenAI] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [activeTab, setActiveTab] = useState('all'); // 'all', 'free', 'available'

  useEffect(() => {
    Promise.all([userAISettings.get(), userAISettings.getProviders()])
      .then(([settingsData, providersData]) => {
        if (settingsData?.settings) {
          setAiSettings((prev) => ({
            ...prev,
            ...settingsData.settings,
            api_key: '',
          }));
        }
        if (providersData?.providers) {
          setProviders(providersData.providers);
          setConfiguredCount(providersData.configuredCount || 0);
          setUnconfiguredPaid(providersData.unconfiguredPaid || []);
          setHasAnthropic(providersData.hasAnthropic || false);
          setHasOpenAI(providersData.hasOpenAI || false);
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
        api_key: aiSettings.api_key || undefined,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (e) {
      alert('Failed to save AI settings');
    } finally {
      setLoading(false);
    }
  };

  const selectedProvider = providers.find((p) => p.key === aiSettings.provider);
  const models = selectedProvider?.models || [];
  const selectedModel = models.find((m) => m.id === aiSettings.model);

  // Filter providers based on active tab
  const filteredProviders = providers.filter((p) => {
    if (activeTab === 'free') return p.freeTier;
    if (activeTab === 'available') return p.available;
    return true;
  });

  // Calculate estimated cost
  const estimateCost = () => {
    if (!selectedModel) return null;
    const inputPrice =
      selectedModel.pricing?.input ?? selectedProvider?.pricing?.input ?? 0;
    const outputPrice =
      selectedModel.pricing?.output ?? selectedProvider?.pricing?.output ?? 0;
    const maxTokens = aiSettings.max_tokens || 1000;
    const estInput = Math.round(maxTokens * 0.7);
    const estOutput = Math.round(maxTokens * 0.3);
    const costPer1K = (inputPrice * estInput + outputPrice * estOutput) / 1000;
    return costPer1K;
  };

  return (
    <div
      style={{
        padding: '12px',
        background: `${C.purple}08`,
        border: `1px solid ${C.purple}30`,
        borderRadius: 6,
      }}
    >
      {/* Header */}
      <div
        style={{
          fontSize: 11,
          fontWeight: 600,
          color: C.text,
          marginBottom: 8,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <span>🤖 AI Provider</span>
        <span
          style={{
            fontSize: 8,
            color: configuredCount > 0 ? C.green : C.amber,
          }}
        >
          {configuredCount} provider{configuredCount !== 1 ? 's' : ''}{' '}
          configured
        </span>
      </div>

      {/* Configuration Warning */}
      {unconfiguredPaid.length > 0 && (
        <div
          style={{
            fontSize: 9,
            color: '#f59e0b',
            padding: '8px',
            background: '#fffbeb',
            borderRadius: 4,
            marginBottom: 10,
            border: '1px solid #fcd34d',
          }}
        >
          <strong>⚠️ API Keys Not Configured:</strong>
          <div style={{ marginTop: 4 }}>
            {unconfiguredPaid.join(', ')} — Add to Vercel env vars to enable
          </div>
          <div style={{ marginTop: 4, fontSize: 8, color: C.muted }}>
            Free tiers work without keys: OpenRouter, Google, Moonshot, Mistral,
            Groq
          </div>
        </div>
      )}

      {/* Provider Availability Summary */}
      <div
        style={{
          fontSize: 8,
          color: C.muted,
          marginBottom: 10,
          padding: '6px 8px',
          background: C.bg,
          borderRadius: 4,
        }}
      >
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <span>
            🔑 Paid providers: {hasAnthropic ? '✅ Anthropic' : '❌ Anthropic'}{' '}
            | {hasOpenAI ? '✅ OpenAI' : '❌ OpenAI'}
          </span>
        </div>
        {!hasAnthropic && !hasOpenAI && (
          <div style={{ marginTop: 4, color: C.amber }}>
            💡 Tip: At least one paid provider recommended for best tool support
          </div>
        )}
      </div>

      {/* Provider Filter Tabs */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
        {['all', 'free', 'available'].map((tab) => (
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
            {tab === 'available' && '✅ Available'}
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
            <optgroup label="✅ Available (API key configured)">
              {filteredProviders
                .filter((p) => p.available)
                .map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.name} {p.freeTier ? '🆓' : '💰'} — $
                    {p.pricing?.input ?? '?'}/M
                  </option>
                ))}
            </optgroup>
            {filteredProviders.some((p) => !p.available) && (
              <optgroup label="⚠️ Not Configured (set env var to enable)">
                {filteredProviders
                  .filter((p) => !p.available)
                  .map((p) => (
                    <option key={p.key} value={p.key} disabled={!p.freeTier}>
                      {p.name} {p.freeTier ? '🆓' : '🔒'}{' '}
                      {p.freeTier ? '(free tier)' : '(needs key)'}
                    </option>
                  ))}
              </optgroup>
            )}
          </select>

          {/* Provider Status Indicator */}
          {selectedProvider && (
            <div style={{ fontSize: 8, marginTop: 2 }}>
              {selectedProvider.available ? (
                <span style={{ color: C.green }}>✅ Ready to use</span>
              ) : selectedProvider.freeTier ? (
                <span style={{ color: C.amber }}>
                  🆓 Free tier available (may need key)
                </span>
              ) : (
                <span style={{ color: '#ef4444' }}>
                  🔒 Add {selectedProvider.envKey} to env vars
                </span>
              )}
              <span style={{ color: C.muted, marginLeft: 8 }}>
                ${selectedProvider.pricing?.input ?? '?'}/M in, $
                {selectedProvider.pricing?.output ?? '?'}/M out
              </span>
            </div>
          )}
        </div>

        {/* Model Selection */}
        <div>
          <span style={{ ...S.label(C.purple), fontSize: 8 }}>Model</span>
          <select
            style={{ ...S.sel, opacity: models.length === 0 ? 0.6 : 1 }}
            value={aiSettings.model}
            disabled={models.length === 0}
            onChange={(e) =>
              setAiSettings((prev) => ({ ...prev, model: e.target.value }))
            }
          >
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} {m.free ? '🆓' : ''} (
                {m.context?.toLocaleString() ?? '?'} ctx)
                {m.pricing?.input > 0 ? ` — $${m.pricing.input}/M` : ' — FREE'}
              </option>
            ))}
          </select>
          {selectedProvider && selectedModel && (
            <div style={{ fontSize: 8, color: C.muted, marginTop: 2 }}>
              <span>
                Context: {selectedModel.context?.toLocaleString() ?? '?'} tokens
              </span>
              {' • '}
              <span>
                {selectedProvider.supportsTools ? '✅ Tools' : '❌ No tools'}
              </span>
              {' • '}
              <span>
                {selectedProvider.supportsStreaming
                  ? '✅ Streaming'
                  : '❌ No streaming'}
              </span>
            </div>
          )}
        </div>

        {/* Personal API Key Override */}
        <div>
          <span style={{ ...S.label(C.purple), fontSize: 8 }}>
            Personal API Key (optional)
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
            {aiSettings.api_key
              ? '💾 Your key will be encrypted and used instead of server default'
              : '🌐 Using server default API key'}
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
        </div>

        {/* Cost Estimation */}
        {selectedProvider && selectedModel && (
          <div
            style={{
              fontSize: 8,
              color: C.text,
              padding: '10px',
              background:
                selectedModel.free || selectedProvider.freeTier
                  ? '#e8f5e9'
                  : '#fff3e0',
              borderRadius: 4,
              border: `1px solid ${selectedModel.free || selectedProvider.freeTier ? '#4caf50' : '#ff9800'}`,
            }}
          >
            <div
              style={{
                fontWeight: 600,
                marginBottom: 6,
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              {selectedModel.free || selectedProvider.freeTier ? (
                <>
                  <span style={{ fontSize: 12 }}>🆓</span>{' '}
                  <span style={{ color: '#2e7d32' }}>FREE TIER</span>
                </>
              ) : (
                <>
                  <span style={{ fontSize: 12 }}>💰</span>{' '}
                  <span>ESTIMATED COST</span>
                </>
              )}
            </div>

            {!selectedModel.free && !selectedProvider.freeTier && (
              <div style={{ marginBottom: 6 }}>
                <div>
                  ~${estimateCost()?.toFixed(4) ?? '?'} per{' '}
                  {aiSettings.max_tokens} token request
                </div>
                <div style={{ fontSize: 7, color: C.muted, marginTop: 2 }}>
                  Based on {aiSettings.max_tokens} tokens (70% input, 30%
                  output)
                </div>
              </div>
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 4,
                fontSize: 7,
              }}
            >
              <div>
                Input: $
                {selectedModel.pricing?.input ??
                  selectedProvider.pricing?.input ??
                  '?'}
                /M tokens
              </div>
              <div>
                Output: $
                {selectedModel.pricing?.output ??
                  selectedProvider.pricing?.output ??
                  '?'}
                /M tokens
              </div>
            </div>
          </div>
        )}

        {/* Provider Info & Quick Picks */}
        <div
          style={{
            fontSize: 8,
            color: C.muted,
            padding: '10px',
            background: C.bg,
            borderRadius: 4,
          }}
        >
          <div style={{ marginBottom: 6 }}>
            <strong>💡 About {selectedProvider?.name ?? '—'}</strong>
            {selectedProvider?.freeTier && (
              <span style={{ color: C.green, marginLeft: 8 }}>
                🆓 Free tier
              </span>
            )}
          </div>

          {selectedProvider && (
            <div style={{ marginBottom: 6, display: 'flex', gap: 12 }}>
              <span>
                🔧 Tools: {selectedProvider.supportsTools ? '✅' : '❌'}
              </span>
              <span>
                📡 Streaming: {selectedProvider.supportsStreaming ? '✅' : '❌'}
              </span>
              <span>
                Env Var:{' '}
                <code
                  style={{
                    background: '#eee',
                    padding: '1px 4px',
                    borderRadius: 3,
                  }}
                >
                  {selectedProvider.envKey}
                </code>
              </span>
            </div>
          )}

          {/* Quick Picks */}
          <div
            style={{
              marginTop: 10,
              paddingTop: 10,
              borderTop: `1px solid ${C.border}`,
            }}
          >
            <strong style={{ display: 'block', marginBottom: 6 }}>
              🎯 Quick Picks:
            </strong>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: 6,
              }}
            >
              {['openrouter', 'google', 'deepseek', 'anthropic'].map((key) => {
                const p = providers.find((prov) => prov.key === key);
                if (!p) return null;
                const isAvailable = p.available;
                return (
                  <button
                    key={key}
                    onClick={() =>
                      isAvailable &&
                      setAiSettings((prev) => ({
                        ...prev,
                        provider: key,
                        model: p.models[0]?.id,
                      }))
                    }
                    disabled={!isAvailable}
                    style={{
                      ...S.btn('ghost'),
                      fontSize: 7,
                      padding: '4px 8px',
                      textAlign: 'left',
                      opacity: isAvailable ? 1 : 0.5,
                      background:
                        aiSettings.provider === key ? '#e3f2fd' : 'transparent',
                    }}
                  >
                    {p.freeTier ? '🆓' : isAvailable ? '✅' : '🔒'} {p.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AIProviderSettings;
