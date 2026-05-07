import React, { useState, useEffect } from 'react';
import { S, C } from '../utils/constants.js';
import { smartDump } from '../api.js';
import useInterval from '../hooks/useInterval.js';
import CaptureTab from './SmartDumpPanel/CaptureTab.jsx';
import QueuedTab from './SmartDumpPanel/QueuedTab.jsx';
import ReviewTab from './SmartDumpPanel/ReviewTab.jsx';
import PendingChatCard from './SmartDumpPanel/PendingChatCard.jsx';
import EntityApprovalCard from './SmartDumpPanel/EntityApprovalCard.jsx';

export default function SmartDumpPanel({
  initialProjectUri, // optional — pre-select project (Hub view)
  isHubView = false,
  isGlobalView = false,
  defaultTab = 'capture',
}) {
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [pendingCount, setPendingCount] = useState(0);
  const [reviewCount, setReviewCount] = useState(0);

  // Fetch counts for badges
  const fetchCounts = async () => {
    try {
      // pending_synthesis Chats count
      const pendingRes = await smartDump.getPending();
      setPendingCount(pendingRes.count || 0);

      // review queue count (pending_review entities)
      const reviewRes = await smartDump.getReviewQueue();
      setReviewCount(reviewRes.count || 0);
    } catch (err) {
      console.error('Failed to fetch SmartDumpPanel counts:', err);
    }
  };

  useEffect(() => {
    fetchCounts();
    const intervalId = setInterval(fetchCounts, 10000); // 10s
    return () => clearInterval(intervalId);
  }, []);

  const TabBar = ({ active, onChange, children }) => (
    <div style={{ display: 'flex', borderBottom: `1px solid ${C.border}` }}>
      {React.Children.map(children, (child, index) => {
        const isActive = active === child.props.id;
        return (
          <div
            key={index}
            onClick={() => onChange(child.props.id)}
            style={{
              ...S.tab(isActive),
              flex: 1,
              textAlign: 'center',
            }}
          >
            {child}
          </div>
        );
      })}
    </div>
  );

  const Tab = ({ id, children }) => <div id={id}>{children}</div>;

  return (
    <div
      className="smart-dump-panel"
      style={{
        ...S.card(true),
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <TabBar active={activeTab} onChange={setActiveTab}>
        <Tab id="capture">Capture</Tab>
        <Tab id="queued">
          Queued
          {pendingCount > 0 && (
            <span style={{ ...S.badge(), marginLeft: 4 }}>{pendingCount}</span>
          )}
        </Tab>
        <Tab id="review">
          Review
          {reviewCount > 0 && (
            <span style={{ ...S.badge(), marginLeft: 4 }}>{reviewCount}</span>
          )}
        </Tab>
      </TabBar>

      <div style={{ flex: 1, overflow: 'auto', padding: 10 }}>
        {activeTab === 'capture' && (
          <CaptureTab
            initialProjectUri={initialProjectUri}
            isHubView={isHubView}
          />
        )}
        {activeTab === 'queued' && (
          <QueuedTab initialProjectUri={isHubView ? initialProjectUri : null} />
        )}
        {activeTab === 'review' && (
          <ReviewTab
            isGlobal={isGlobalView}
            initialProject={initialProjectUri}
            isHubView={isHubView}
          />
        )}
      </div>
    </div>
  );
}
