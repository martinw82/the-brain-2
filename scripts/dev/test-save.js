const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiIwYjQ3ZTBhYS05YjA2LTRlYzEtYmZhOC1lMTA0NDA0YWU5NmMiLCJpYXQiOjE3Nzc1NTcyMzksImV4cCI6MTc3ODE2MjAzOX0.lxRXwFNFyx_DN4eZLjl6NJqiEh4StQQFjprzvfJ2pBU';
const projectId = 'a1540d63-968a-4e8b-b6ab-f6640daba030';
const path = 'TASKS.md';
const content = `# Tasks\n\n- [ ] Test task 1\n- [ ] Test task 2`;

async function saveFile() {
  try {
    const res = await fetch('http://localhost:3100/api/projects?action=save-file&id=' + projectId, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ path, content })
    });
    const data = await res.json();
    console.log('Status:', res.status);
    console.log('Response:', JSON.stringify(data, null, 2));
  } catch (e) {
    console.error('Fetch error:', e.message);
  }
}
saveFile();
