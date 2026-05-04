#!/usr/bin/env python3
import re, os

# Components to fix
targets = [
    '/root/.openclaw/brain-local/src/components/TrustApprovalPanel.jsx',
    '/root/.openclaw/brain-local/src/components/EntityApprovalCard.jsx',
    '/root/.openclaw/brain-local/src/components/ProjectCard.jsx',
    '/root/.openclaw/brain-local/src/components/SmartDumpPanel/CaptureTab.jsx',
    '/root/.openclaw/brain-local/src/components/SmartDumpPanel/ReviewTab.jsx',
]

prop_types_import = "import PropTypes from 'prop-types';"

# TrustApprovalPanel.jsx
trust_panel_props = '''
TrustApprovalPanel.propTypes = {
  token: PropTypes.string,
  projectFilter: PropTypes.string,
  onFileClick: PropTypes.func,
  onNavigateToProject: PropTypes.func,
  setPendingTrustCount: PropTypes.func,
};

export default TrustApprovalPanel;
'''

# EntityApprovalCard.jsx
entity_approval_props = '''
EntityApprovalCard.propTypes = {
  entity: PropTypes.object.isRequired,
  onApprove: PropTypes.func.isRequired,
  onDismiss: PropTypes.func.isRequired,
  onEdit: PropTypes.func,
  showConfidence: PropTypes.bool,
};

export default EntityApprovalCard;
'''

# ProjectCard.jsx
project_card_props = '''
ProjectCard.propTypes = {
  project: PropTypes.object.isRequired,
  onClick: PropTypes.func.isRequired,
  onPause: PropTypes.func,
  onArchive: PropTypes.func,
  onExport: PropTypes.func,
};

export default ProjectCard;
'''

# CaptureTab.jsx
capture_tab_props = '''
CaptureTab.propTypes = {
  initialProjectUri: PropTypes.string,
  isHubView: PropTypes.bool,
};

export default CaptureTab;
'''

# ReviewTab.jsx
review_tab_props = '''
ReviewTab.propTypes = {
  isGlobal: PropTypes.bool,
  initialProject: PropTypes.object,
  isHubView: PropTypes.bool,
};

export default ReviewTab;
'''

# Apply patches
for i, path in enumerate(targets):
    if not os.path.exists(path):
        print(f'⚠️ Missing: {path}')
        continue
    with open(path, 'r') as f:
        content = f.read()

    # Add import if missing
    if 'import PropTypes from' not in content:
        # Insert after first import line
        lines = content.split('\n')
        insert_idx = 0
        for j, line in enumerate(lines):
            if line.strip().startswith('import '):
                insert_idx = j + 1
                break
        lines.insert(insert_idx, prop_types_import)
        content = '\n'.join(lines)

    # Add propTypes before final export default
    if 'export default' in content:
        # Find the last 'export default' line
        parts = content.rsplit('export default', 1)
        before = parts[0]
        after = parts[1]
        # Determine which component we're patching
        if 'TrustApprovalPanel' in before:
            prop_def = trust_panel_props
        elif 'EntityApprovalCard' in before:
            prop_def = entity_approval_props
        elif 'ProjectCard' in before:
            prop_def = project_card_props
        elif 'CaptureTab' in before:
            prop_def = capture_tab_props
        elif 'ReviewTab' in before:
            prop_def = review_tab_props
        else:
            prop_def = 'Component.propTypes = {};\n\nexport default Component;'

        # Insert propTypes before export default
        new_content = before.rstrip() + '\n' + prop_def + 'export default' + after
        with open(path, 'w') as f:
            f.write(new_content)
        print(f'✅ Patched {os.path.basename(path)}')
    else:
        print(f'⚠️ No export default found in {path}')
