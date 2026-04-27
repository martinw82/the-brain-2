import React from 'react';
import SmartDumpPanel from '../SmartDumpPanel.jsx';

export default function SynthesisInboxTab() {
  return (
    <div style={{ height: 'calc(100vh - 220px)', overflow: 'hidden' }}>
      <SmartDumpPanel isGlobalView={true} defaultTab="review" />
    </div>
  );
}
