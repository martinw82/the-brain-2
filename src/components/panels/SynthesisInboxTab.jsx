import React from 'react';
import SmartDumpPanel from '../SmartDumpPanel.jsx';

// Global view of SmartDump – shows all pending synthesis and review across projects
export default function SynthesisInboxTab() {
  return <SmartDumpPanel isGlobalView={true} defaultTab="review" />;
}
