/**
 * CapabilitySelect - Dropdown for selecting agent capabilities
 * Part of Phase 5: Workflow Builder UI (05-02)
 */

import { useState, useEffect } from 'react';

const C = {
  bg: '#070b14',
  surface: '#0a0f1e',
  border: '#0f1e3a',
  blue: '#1a4fd6',
  blue2: '#3b82f6',
  green: '#10b981',
  amber: '#f59e0b',
  red: '#ef4444',
  purple: '#6366f1',
  text: '#cbd5e1',
  muted: '#475569',
  dim: '#334155',
};

const S = {
  label: (col) => ({
    fontSize: 9,
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    color: col || C.dim,
    marginBottom: 8,
    display: 'block',
  }),
  input: () => ({
    width: '100%',
    padding: '6px 8px',
    fontSize: 11,
    background: C.bg,
    color: C.text,
    border: `1px solid ${C.border}`,
    borderRadius: 4,
    outline: 'none',
    boxSizing: 'border-box',
  }),
  select: () => ({
    width: '100%',
    padding: '6px 8px',
    fontSize: 11,
    background: C.bg,
    color: C.text,
    border: `1px solid ${C.border}`,
    borderRadius: 4,
    outline: 'none',
    boxSizing: 'border-box',
    cursor: 'pointer',
  }),
  btn: (v = 'ghost') => ({
    background: v === 'primary' ? C.blue : 'transparent',
    border: `1px solid ${v === 'primary' ? C.blue : C.border}`,
    color: v === 'danger' ? C.red : C.text,
    borderRadius: 4,
    padding: '4px 8px',
    fontSize: 9,
    cursor: 'pointer',
  }),
};

// Known capabilities (based on common patterns)
const DEFAULT_CAPABILITIES = [
  // Content
  { name: 'content.write', category: 'Content', label: 'Write content' },
  { name: 'content.edit', category: 'Content', label: 'Edit content' },
  {
    name: 'content.summarize',
    category: 'Content',
    label: 'Summarize content',
  },
  { name: 'content.translate', category: 'Content', label: 'Translate' },
  { name: 'content.analyze', category: 'Content', label: 'Analyze content' },
  { name: 'content.reformat', category: 'Content', label: 'Reformat content' },

  // Code
  { name: 'code.write', category: 'Code', label: 'Write code' },
  { name: 'code.edit', category: 'Code', label: 'Edit code' },
  { name: 'code.debug', category: 'Code', label: 'Debug code' },
  { name: 'code.review', category: 'Code', label: 'Review code' },
  { name: 'code.test', category: 'Code', label: 'Write tests' },
  { name: 'code.refactor', category: 'Code', label: 'Refactor code' },
  { name: 'code.explain', category: 'Code', label: 'Explain code' },

  // Web
  { name: 'web.search', category: 'Web', label: 'Search web' },
  { name: 'web.scrape', category: 'Web', label: 'Scrape web' },
  { name: 'web.crawl', category: 'Web', label: 'Crawl websites' },
  { name: 'web.download', category: 'Web', label: 'Download files' },

  // Media
  { name: 'media.image.generate', category: 'Media', label: 'Generate image' },
  { name: 'media.image.edit', category: 'Media', label: 'Edit image' },
  { name: 'media.video.analyze', category: 'Media', label: 'Analyze video' },
  {
    name: 'media.audio.transcribe',
    category: 'Media',
    label: 'Transcribe audio',
  },
  {
    name: 'multimodal.analysis',
    category: 'Media',
    label: 'Multimodal analysis',
  },

  // Data
  { name: 'data.analyze', category: 'Data', label: 'Analyze data' },
  { name: 'data.visualize', category: 'Data', label: 'Create visualizations' },
  { name: 'data.clean', category: 'Data', label: 'Clean data' },
  { name: 'data.transform', category: 'Data', label: 'Transform data' },
  { name: 'data.export', category: 'Data', label: 'Export data' },

  // Research
  { name: 'research.topic', category: 'Research', label: 'Research topic' },
  { name: 'research.compare', category: 'Research', label: 'Compare options' },
  {
    name: 'research.synthesize',
    category: 'Research',
    label: 'Synthesize findings',
  },

  // Communication
  { name: 'email.send', category: 'Communication', label: 'Send email' },
  { name: 'email.reply', category: 'Communication', label: 'Reply to email' },
  { name: 'slack.post', category: 'Communication', label: 'Post to Slack' },
  { name: 'discord.post', category: 'Communication', label: 'Post to Discord' },

  // File
  { name: 'file.read', category: 'File', label: 'Read file' },
  { name: 'file.write', category: 'File', label: 'Write file' },
  { name: 'file.organize', category: 'File', label: 'Organize files' },
  { name: 'file.convert', category: 'File', label: 'Convert file' },
  { name: 'file.compress', category: 'File', label: 'Compress file' },

  // Automation
  {
    name: 'automation.workflow',
    category: 'Automation',
    label: 'Run workflow',
  },
  {
    name: 'automation.schedule',
    category: 'Automation',
    label: 'Schedule task',
  },
  {
    name: 'automation.trigger',
    category: 'Automation',
    label: 'Trigger event',
  },

  // AI/ML
  { name: 'ai.classify', category: 'AI/ML', label: 'Classify' },
  { name: 'ai.predict', category: 'AI/ML', label: 'Make predictions' },
  { name: 'ai.detect', category: 'AI/ML', label: 'Detect patterns' },
  { name: 'ai.embed', category: 'AI/ML', label: 'Create embeddings' },

  // System
  { name: 'system.execute', category: 'System', label: 'Execute command' },
  { name: 'system.monitor', category: 'System', label: 'Monitor system' },
  { name: 'system.configure', category: 'System', label: 'Configure system' },

  // Security
  { name: 'security.scan', category: 'Security', label: 'Scan security' },
  { name: 'security.audit', category: 'Security', label: 'Audit security' },
  { name: 'security.analyze', category: 'Security', label: 'Analyze threats' },

  // Database
  { name: 'db.query', category: 'Database', label: 'Query database' },
  { name: 'db.insert', category: 'Database', label: 'Insert data' },
  { name: 'db.update', category: 'Database', label: 'Update data' },
  { name: 'db.backup', category: 'Database', label: 'Backup database' },

  // Storage
  { name: 'storage.upload', category: 'Storage', label: 'Upload to storage' },
  {
    name: 'storage.download',
    category: 'Storage',
    label: 'Download from storage',
  },
  { name: 'storage.list', category: 'Storage', label: 'List storage' },

  // Social
  { name: 'social.post', category: 'Social', label: 'Post to social' },
  {
    name: 'social.schedule',
    category: 'Social',
    label: 'Schedule social post',
  },
  { name: 'social.analytics', category: 'Social', label: 'Social analytics' },
];

export default function CapabilitySelect({ value, onChange, onAddNew }) {
  const [search, setSearch] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [capabilities, setCapabilities] = useState(DEFAULT_CAPABILITIES);

  // Group capabilities by category
  const groupedCapabilities = capabilities.reduce((acc, cap) => {
    if (!acc[cap.category]) {
      acc[cap.category] = [];
    }
    acc[cap.category].push(cap);
    return acc;
  }, {});

  // Filter by search
  const filteredCaps = search
    ? capabilities.filter(
        (c) =>
          c.name.toLowerCase().includes(search.toLowerCase()) ||
          c.label.toLowerCase().includes(search.toLowerCase())
      )
    : capabilities;

  const handleSelect = (capName) => {
    onChange(capName);
    setIsOpen(false);
    setSearch('');
  };

  const handleAddNew = () => {
    if (onAddNew) {
      onAddNew();
    }
    setIsOpen(false);
  };

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ display: 'flex', gap: 4 }}>
        <input
          style={{ ...S.input(), flex: 1 }}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder="e.g., code.write, web.search"
        />
        <button
          style={{ ...S.btn('ghost'), padding: '6px 10px' }}
          onClick={() => setIsOpen(!isOpen)}
        >
          ▼
        </button>
      </div>

      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            maxHeight: 250,
            overflow: 'auto',
            background: C.surface,
            border: `1px solid ${C.blue}`,
            borderRadius: 6,
            zIndex: 100,
            marginTop: 4,
          }}
        >
          {/* Search */}
          <div style={{ padding: 8, borderBottom: `1px solid ${C.border}` }}>
            <input
              style={{ ...S.input(), fontSize: 10 }}
              placeholder="Search capabilities..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoFocus
            />
          </div>

          {/* Options */}
          <div style={{ maxHeight: 180, overflow: 'auto' }}>
            {Object.entries(groupedCapabilities).map(([category, caps]) => {
              const filtered = search
                ? caps.filter(
                    (c) =>
                      c.name.toLowerCase().includes(search.toLowerCase()) ||
                      c.label.toLowerCase().includes(search.toLowerCase())
                  )
                : caps;

              if (filtered.length === 0) return null;

              return (
                <div key={category}>
                  <div
                    style={{
                      padding: '4px 10px',
                      fontSize: 8,
                      color: C.dim,
                      textTransform: 'uppercase',
                      background: C.bg,
                      fontWeight: 700,
                    }}
                  >
                    {category}
                  </div>
                  {filtered.map((cap) => (
                    <div
                      key={cap.name}
                      onClick={() => handleSelect(cap.name)}
                      style={{
                        padding: '6px 10px',
                        cursor: 'pointer',
                        fontSize: 11,
                        background:
                          value === cap.name ? C.blue + '20' : 'transparent',
                        color: C.text,
                      }}
                      onMouseEnter={(e) => {
                        e.target.style.background = C.dim + '30';
                      }}
                      onMouseLeave={(e) => {
                        e.target.style.background =
                          value === cap.name ? C.blue + '20' : 'transparent';
                      }}
                    >
                      <div style={{ fontWeight: 600 }}>{cap.name}</div>
                      <div style={{ fontSize: 9, color: C.muted }}>
                        {cap.label}
                      </div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>

          {/* Add new option */}
          <div
            style={{
              padding: 8,
              borderTop: `1px solid ${C.border}`,
            }}
          >
            <button
              style={{ ...S.btn('ghost'), width: '100%', fontSize: 10 }}
              onClick={handleAddNew}
            >
              + Add New Capability
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
