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
  const [isLoadingProviders, setIsLoadingProviders] = useState(true);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    // Load settings and providers on mount
    setIsLoadingProviders(true);
    setLoadError(null);
    
    Promise.all([
      userAISettings.get(),
      userAISettings.getProviders(),
    ])
      .then(([settingsData, providersData]) => {
        console.log('[AI Settings] Loaded:', { settingsData, providersData });
        
        // Set providers list first (important for dropdown population)
        if (providersData?.providers && Array.isArray(providersData.providers)) {
          setProviders(providersData.providers);
        } else {
          console.warn('[AI Settings] No providers array in response');
          setProviders([]);
        }
        
        if (providersData?.freeTierProviders) {
          setFreeProviders(providersData.freeTierProviders);
        }
        
        // Apply saved settings - but validate provider exists
        if (settingsData?.settings && typeof settingsData.settings === 'object') {
          const savedProvider = settingsData.settings.provider;
          const providerExists = providersData?.providers?.some(p => p.key === savedProvider);
          
          setAiSettings((prev) => ({ 
            ...prev, 
            ...settingsData.settings,
            // If saved provider doesn't exist in list, keep default
            provider: providerExists ? savedProvider : prev.provider,
            api_key: '' // Don't show saved key
          }));
        }
      })
      .catch((e) => {
        console.error('[AI Settings] Error loading:', e);
        setLoadError(e.message || 'Failed to load AI settings');
      })
      .finally(() => {
        setIsLoadingProviders(false);
      });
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
  const selectedModel = models.find(m => m.id === aiSettings.model);
  
  // Filter providers based on active tab
  const filteredProviders = providers.filter((p) => {
    if (activeTab === 'free') return p.freeTier;
    if (activeTab === 'cheap') return (p.pricing?.input || 999) < 0.5;
    return true;
  });
  
  // Calculate estimated cost for current settings
  const estimateCost = () => {
    if (!selectedModel) return null;
    const inputPrice = selectedModel.pricing?.input ?? selectedProvider?.pricing?.input ?? 0;
    const outputPrice = selectedModel.pricing?.output ?? selectedProvider?.pricing?.output ?? 0;
    const maxTokens = aiSettings.max_tokens || 1000;
    // Rough estimate: 70% input, 30% output
    const estInput = Math.round(maxTokens * 0.7);
    const estOutput = Math.round(maxTokens * 0.3);
    const costPer1K = ((inputPrice * estInput) + (outputPrice * estOutput)) / 1000;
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
        {isLoadingProviders && <span style={{ fontSize: 9, color: C.muted }}>⏳ Loading...</span>}
      </div>
      
      {/* Error Display */}
      {loadError && (
        <div style={{ 
          fontSize: 9, 
          color: C.red || '#f44336', 
          padding: '8px', 
          background: '#ffebee',
          borderRadius: 4,
          marginBottom: 10,
        }}>
          ⚠️ Error loading providers: {loadError}
        </div>
      )}

      {/* Provider Filter Tabs -->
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
            style={{ ...S.sel, opacity: isLoadingProviders ? 0.6 : 1 }}
            value={aiSettings.provider}
            disabled={isLoadingProviders || providers.length === 0}
            onChange={(e) => {
              const provider = providers.find((p) => p.key === e.target.value);
              setAiSettings((prev) => ({
                ...prev,
                provider: e.target.value,
                model: provider?.models?.[0]?.id || '',
              }));
            }}
          >
            {providers.length === 0 && (
              <option value="">{isLoadingProviders ? 'Loading providers...' : 'No providers available'}</option>
            )}
            {filteredProviders.map((p) => (
              <option key={p.key} value={p.key}>
                {p.name} {p.freeTier ? '🆓' : ''} — ${p.pricing?.input ?? '?'}/M in
              </option>
            ))}
          </select>
          <div style={{ fontSize: 8, color: C.muted, marginTop: 2 }}>
            {selectedProvider?.freeTier ? (
              <span style={{ color: C.green }}>✅ Free tier available</span>
            ) : selectedProvider ? (
              <span>💳 ${selectedProvider.pricing?.input ?? '?'}/M input, ${selectedProvider.pricing?.output ?? '?'}/M output</span>
            ) : (
              <span>Select a provider</span>
            )}
          </div>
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
            {models.length === 0 && (
              <option value="">Select a provider first</option>
            )}
            {models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} {m.free ? '🆓' : ''} ({m.context?.toLocaleString() ?? '?'} ctx)
                {m.pricing?.input > 0 ? ` — $${m.pricing.input}/M` : ' — FREE'}
              </option>
            ))}
          </select>
          {selectedProvider && selectedModel && (
            <div style={{ fontSize: 8, color: C.muted, marginTop: 2 }}>
              <span>Context: {selectedModel.context?.toLocaleString() ?? '?'} tokens</span>
              {' • '}
              <span>{selectedProvider.supportsTools ? '✅ Tools' : '❌ No tools'}</span>
              {' • '}
              <span>{selectedProvider.supportsStreaming ? '✅ Streaming' : '❌ No streaming'}</span>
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
            disabled={loading || isLoadingProviders || providers.length === 0}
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

        {/* Cost Estimation */}
        {selectedProvider && selectedModel && (
          <div
            style={{
              fontSize: 8,
              color: C.text,
              padding: '10px',
              background: selectedModel.free || selectedProvider.freeTier ? '#e8f5e9' : '#fff3e0',
              borderRadius: 4,
              border: `1px solid ${selectedModel.free || selectedProvider.freeTier ? '#4caf50' : '#ff9800'}`,
            }}
          >
            <div style={{ fontWeight: 600, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
              {selectedModel.free || selectedProvider.freeTier ? (
                <><span style={{ fontSize: 12 }}>🆓</span> <span style={{ color: '#2e7d32' }}>FREE TIER</span></>
              ) : (
                <><span style={{ fontSize: 12 }}>💰</span> <span>ESTIMATED COST</span></>
              )}
            </div>
            
            {!selectedModel.free && !selectedProvider.freeTier && (
              <div style={{ marginBottom: 6 }}>
                <div>~${estimateCost()?.toFixed(4) ?? '?'} per {aiSettings.max_tokens} token request</div>
                <div style={{ fontSize: 7, color: C.muted, marginTop: 2 }}>
                  Based on {aiSettings.max_tokens} tokens (70% input, 30% output)
                </div>
              </div>
            )}
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, fontSize: 7 }}>
              <div>Input: ${selectedModel.pricing?.input ?? selectedProvider.pricing?.input ?? '?'}/M tokens</div>
              <div>Output: ${selectedModel.pricing?.output ?? selectedProvider.pricing?.output ?? '?'}/M tokens</div>
            </div>
          </div>
        )}

        {/* Provider Info */}
        <div
          style={{
            fontSize: 8,
            color: C.muted,
            padding: '10px',
            background: C.bg,
            borderRadius: 4,
          }}
        >
          <div style={{ marginBottom: 6, display: 'flex', alignItems: 'center', gap: 8 }}>
            <strong>💡 About {selectedProvider?.name ?? '—'}</strong>
            {selectedProvider?.freeTier && (
              <span style={{ color: C.green, background: '#e8f5e9', padding: '2px 6px', borderRadius: 4 }}>🆓 Free tier</span>
            )}
          </div>
          
          {selectedProvider && (
            <>
              <div style={{ marginBottom: 6, display: 'flex', gap: 12 }}>
                <span>🔧 Tools: {selectedProvider.supportsTools ? '✅' : '❌'}</span>
                <span>📡 Streaming: {selectedProvider.supportsStreaming ? '✅' : '❌'}</span>
              </div>
              
              {/* Provider-specific notes */}
              <div style={{ marginTop: 8, padding: '6px 8px', background: '#f5f5f5', borderRadius: 4, lineHeight: 1.4 }}>
                {selectedProvider?.key === 'deepseek' && (
                  <span style={{ color: C.amber }}>🔥 Cheapest paid option — great for testing at just $0.14/M input</span>
                )}
                {selectedProvider?.key === 'openrouter' && (
                  <span style={{ color: C.green }}>🎁 Many free models available — best for testing! Try Llama 3.2 3B free.</span>
                )}
                {selectedProvider?.key === 'moonshot' && (
                  <span>🇨🇳 Chinese-optimized models with generous free tier (Kimi 8K/32K)</span>
                )}
                {selectedProvider?.key === 'mistral' && (
                  <span>🎁 Free tier with Mistral Tiny — good for simple tasks</span>
                )}
                {selectedProvider?.key === 'groq' && (
                  <span>⚡ Extremely fast inference — great for real-time use</span>
                )}
                {selectedProvider?.key === 'google' && (
                  <span>🎁 Very generous free tier with Gemini Flash (1M context!)</span>
                )}
                {selectedProvider?.key === 'anthropic' && (
                  <span>🥇 Best tool use — recommended for agent workflows</span>
                )}
                {selectedProvider?.key === 'kilocode' && (
                  <span>💻 Kilocode models with competitive pricing</span>
                )}
                {selectedProvider?.key === 'together' && (
                  <span>🤝 Together AI — open source model hosting</span>
                )}
              </div>
            </>
          )}
          
          {/* Quick Picks */}
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${C.border}` }}>
            <strong style={{ display: 'block', marginBottom: 6 }}>🎯 Quick Picks:</strong>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <button 
                onClick={() => setAiSettings(prev => ({ ...prev, provider: 'openrouter', model: 'meta-llama/llama-3.2-3b-instruct:free' }))}
                style={{ 
                  ...S.btn('ghost'), 
                  fontSize: 7, 
                  padding: '4px 8px',
                  textAlign: 'left',
                  background: aiSettings.provider === 'openrouter' ? '#e3f2fd' : 'transparent'
                }}
              >
                🆓 OpenRouter (Free)
              </button>
              <button 
                onClick={() => setAiSettings(prev => ({ ...prev, provider: 'google', model: 'gemini-2.0-flash-exp' }))}
                style={{ 
                  ...S.btn('ghost'), 
                  fontSize: 7, 
                  padding: '4px 8px',
                  textAlign: 'left',
                  background: aiSettings.provider === 'google' ? '#e3f2fd' : 'transparent'
                }}
              >
                🎁 Google (Free)
              </button>
              <button 
                onClick={() => setAiSettings(prev => ({ ...prev, provider: 'deepseek', model: 'deepseek-chat' }))}
                style={{ 
                  ...S.btn('ghost'), 
                  fontSize: 7, 
                  padding: '4px 8px',
                  textAlign: 'left',
                  background: aiSettings.provider === 'deepseek' ? '#fff3e0' : 'transparent'
                }}
              >
                💰 DeepSeek (Cheap)
              </button>
              <button 
                onClick={() => setAiSettings(prev => ({ ...prev, provider: 'anthropic', model: 'claude-3-5-sonnet-20241022' }))}
                style={{ 
                  ...S.btn('ghost'), 
                  fontSize: 7, 
                  padding: '4px 8px',
                  textAlign: 'left',
                  background: aiSettings.provider === 'anthropic' ? '#f3e5f5' : 'transparent'
                }}
              >
                🥇 Anthropic (Best)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AIProviderSettings;
