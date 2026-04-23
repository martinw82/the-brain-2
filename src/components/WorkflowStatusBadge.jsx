// WorkflowStatusBadge — displays workflow status with optional orphaned indicator
import { C, S } from '../utils/constants.js';

const STATUS_CONFIG = {
  running: { label: 'Running', color: C.blue2 },
  paused: { label: 'Paused', color: C.amber },
  completed: { label: 'Completed', color: C.green },
  failed: { label: 'Failed', color: C.red },
  awaiting_approval: { label: 'Awaiting Approval', color: C.purple },
  aborted: { label: 'Aborted', color: C.red },
  waiting_for_worker: { label: 'Waiting for Worker', color: C.amber },
};

export default function WorkflowStatusBadge({ status, stale }) {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG.running;

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
      <span style={S.badge(config.color)}>{config.label}</span>
      {stale && (
        <span
          style={{
            ...S.badge(C.amber),
            display: 'inline-flex',
            alignItems: 'center',
            gap: 3,
          }}
        >
          (!) Orphaned
        </span>
      )}
    </div>
  );
}
