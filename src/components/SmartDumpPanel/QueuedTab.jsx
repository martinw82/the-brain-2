import React, { useState, useEffect } from 'react';
import { S, C } from '../../utils/constants.js';
import { smartDump } from '../../api.js';
import PendingChatCard from './PendingChatCard.jsx';
import useInterval from '../../hooks/useInterval.js';

export default function QueuedTab({ initialProjectUri = null }) {
  const [chats, setChats] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toastMsg, setToastMsg] = useState(null);
  const [toastError, setToastError] = useState(false);

  const showToast = (msg, isError = false) => {
    setToastMsg(msg);
    setToastError(isError);
    setTimeout(() => {
      setToastMsg(null);
      setToastError(false);
    }, 3000);
  };

  const fetchPending = async () => {
    setLoading(true);
    try {
      const response = await smartDump.getPending();
      let chats = Array.isArray(response.entities) ? response.entities : [];
      // Filter by project if initialProjectUri provided (Hub view)
      if (initialProjectUri) {
        chats = chats.filter(
          (chat) => chat.metadata?.project_uri === initialProjectUri
        );
      }
      setChats(chats);
    } catch (err) {
      console.error('Failed to fetch pending chats:', err);
      showToast('Failed to load pending items');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPending();
    const intervalId = setInterval(fetchPending, 10000);
    return () => clearInterval(intervalId);
  }, []);

  const handleDismiss = async (uri) => {
    try {
      await smartDump.dismissEntity(uri);
      showToast('Dismissed');
    } catch (err) {
      console.error('Failed to dismiss chat:', err);
      showToast('Failed to dismiss');
    }
  };

  const handleProcessNow = async (uri) => {
    showToast('Processing started...');
    try {
      await smartDump.runSynthesis(uri);
      fetchPending();
    } catch (err) {
      console.error('Failed to run synthesis:', err);
      showToast('Failed to start processing', true);
    }
  };

  if (loading && chats.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: 20, color: C.dim }}>
        Loading...
      </div>
    );
  }

  return (
    <div style={{ padding: 16, position: 'relative' }}>
      {toastMsg && (
        <div
          style={{
            position: 'fixed',
            bottom: 20,
            right: 20,
            background: toastError ? C.red : C.green,
            color: 'white',
            padding: '8px 12px',
            borderRadius: 4,
            fontSize: 10,
            zIndex: 9999,
            boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
          }}
        >
          {toastMsg}
        </div>
      )}
      {chats.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 20, color: C.dim }}>
          No items in queue
        </div>
      ) : (
        <div>
          {chats.map((chat) => (
            <PendingChatCard
              key={chat.uri}
              chat={chat}
              onDismiss={handleDismiss}
              onProcessNow={handleProcessNow}
            />
          ))}
        </div>
      )}
    </div>
  );
}
