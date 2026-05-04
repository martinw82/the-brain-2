import React, { useState, useEffect } from 'react';
import PropTypes from 'prop-types';
import { S, C } from '../../utils/constants.js';
import { smartDump } from '../../api.js';
import ProjectDropdown from '../ProjectDropdown.jsx';
import SourceSelector from './SourceSelector.jsx';
import TagInput from '../TagInput.jsx';
import TextArea from '../UI/TextArea.jsx';
import CharCount from '../UI/CharCount.jsx';

// Capture limits (should be aligned with backend MAX_CAPTURE_SIZE)
const MAX_CAPTURE = 100000; // 100KB default
const WARN_THRESHOLD = 0.8 * MAX_CAPTURE; // 80KB
export default function CaptureTab({ initialProjectUri, isHubView = false }) {
  const [projectUri, setProjectUri] = useState(initialProjectUri || '');
  const [source, setSource] = useState('manual');
  const [tags, setTags] = useState([]);
  const [content, setContent] = useState('');
  const [previewModal, setPreviewModal] = useState(false);
  const [previewData, setPreviewData] = useState(null);

  // If initialProjectUri provided (Hub view), lock it
  useEffect(() => {
    if (initialProjectUri) {
      setProjectUri(initialProjectUri);
    }
  }, [initialProjectUri]);

  const showToast = (msg) => {
    alert(msg);
  };

  const formatKB = (chars) => (chars / 1024).toFixed(1) + ' KB';

  const handlePreview = async () => {
    if (!content.trim()) {
      showToast('Please enter some content to preview');
      return;
    }
    try {
      const data = await smartDump.preview({
        content,
        project_uri: projectUri || null,
      });
      setPreviewData(data);
      setPreviewModal(true);
    } catch (err) {
      console.error('Preview failed:', err);
      showToast('Preview failed: ' + err.message);
    }
  };

  const handleCapture = async () => {
    if (!content.trim()) {
      showToast('Please enter some content to capture');
      return;
    }
    // projectUri can be empty string (orphan pool) — that's allowed
    try {
      await smartDump.capture({
        content,
        tags,
        project_uri: projectUri || null,
        source,
      });
      showToast(
        `Captured ${formatKB(content.length)} — processing in background`
      );
      setContent('');
      setTags([]);
    } catch (err) {
      console.error('Capture failed:', err);
      showToast('Capture failed: ' + err.message);
    }
  };

  if (previewModal) {
    return (
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
        }}
      >
        <div
          style={{
            ...S.card(true),
            width: '400px',
            maxHeight: '80vh',
            overflow: 'auto',
          }}
        >
          <h2 style={{ textAlign: 'center', marginBottom: 16 }}>
            Preview Extraction
          </h2>
          <div style={{ marginBottom: 16 }}>
            <div>
              <strong>Estimated Chunks:</strong> {previewData.estimated_chunks}
            </div>
            <div>
              <strong>Estimated Cost:</strong> $
              {previewData.estimated_cost.toFixed(2)}
            </div>
            <div>
              <strong>Estimated Time:</strong>{' '}
              {previewData.estimated_time_seconds}s
            </div>
            <div>
              <strong>Entity Count Preview:</strong>{' '}
              {previewData.entities.reduce((sum, e) => sum + e.count, 0)} total
            </div>
            {previewData.contradictions && (
              <div style={{ marginTop: 8, color: C.red }}>
                <strong>Contradictions:</strong> {previewData.contradictions}
              </div>
            )}
            {previewData.duplicate_warnings &&
              previewData.duplicate_warnings.length > 0 && (
                <div style={{ marginTop: 8, color: C.amber }}>
                  <strong>Duplicate Warnings:</strong>
                  <ul style={{ margin: 4, paddingLeft: 20 }}>
                    {previewData.duplicate_warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button
              onClick={() => setPreviewModal(false)}
              style={S.btn('ghost')}
            >
              Cancel
            </button>
            <button
              onClick={() => {
                setPreviewModal(false);
                handleCapture();
              }}
              style={S.btn('primary')}
            >
              Continue to Capture
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="capture-tab" style={{ padding: 16 }}>
      <div style={{ marginBottom: 16 }}>
        <label style={{ ...S.label() }}>
          Project {isHubView ? '(locked to this Hub)' : '(required)'}
        </label>
        <ProjectDropdown
          includeOrphan={!isHubView}
          value={projectUri}
          onChange={isHubView ? undefined : setProjectUri}
          disabled={isHubView}
          style={{ width: '100%', marginTop: 4 }}
        />
      </div>

      <div style={{ marginBottom: 16 }}>
        <label style={{ ...S.label() }}>Source</label>
        <SourceSelector
          value={source}
          onChange={setSource}
          options={['manual', 'chat', 'email', 'meeting']}
          style={{ width: '100%', marginTop: 4 }}
        />
      </div>

      <div style={{ marginBottom: 16 }}>
        <label style={{ ...S.label() }}>Tags</label>
        <TagInput
          value={tags}
          onChange={setTags}
          style={{ width: '100%', marginTop: 4 }}
        />
      </div>

      <div style={{ marginBottom: 16 }}>
        <label style={{ ...S.label() }}>Raw Content</label>
        <TextArea
          value={content}
          onChange={setContent}
          lineNumbers={true}
          maxLength={MAX_CAPTURE}
          placeholder="Paste chat log, email, meeting notes..."
          style={{ width: '100%', height: 200, marginTop: 4 }}
        />
        <CharCount
          current={content.length}
          max={MAX_CAPTURE}
          style={{
            marginTop: 4,
            textAlign: 'right',
            color: content.length > WARN_THRESHOLD ? C.red : 'inherit',
          }}
        />
        {content.length > WARN_THRESHOLD && (
          <div
            style={{
              color: C.red,
              fontSize: 12,
              marginTop: 4,
              textAlign: 'right',
            }}
          >
            Approaching size limit ({(content.length / 1024).toFixed(1)} /{' '}
            {(MAX_CAPTURE / 1024).toFixed(1)} KB). Large captures may be
            truncated.
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
        <button
          onClick={handlePreview}
          disabled={!content.trim()}
          style={S.btn('primary')}
        >
          Preview Extraction
        </button>
        <button
          onClick={handleCapture}
          disabled={!content.trim() || !projectUri}
          style={S.btn('ghost')}
        >
          Capture
        </button>
      </div>
    </div>
  );
}

CaptureTab.propTypes = {
  initialProjectUri: PropTypes.string,
  isHubView: PropTypes.bool,
};
