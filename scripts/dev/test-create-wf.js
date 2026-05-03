import fetch from 'node-fetch';
import dotenv from 'dotenv';
dotenv.config();

const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiIwYjQ3ZTBhYS05YjA2LTRlYzEtYmZhOC1lMTA0NDA0YWU5NmMiLCJpYXQiOjE3Nzc1NTcyMzksImV4cCI6MTc3ODE2MjAzOX0.lxRXwFNFyx_DN4eZLjl6NJqiEh4StQQFjprzvfJ2pBU';

async function createWorkflow() {
  const wf = {
    id: 'system-product-launch',
    name: 'Product Launch',
    description: 'Test',
    icon: '🚀',
    steps: [],
    inputs: [],
    triggers: ['manual'],
    is_system: true
  };

  const res = await fetch('http://localhost:3100/api/data?resource=workflows', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(wf)
  });

  const data = await res.json();
  console.log('Status:', res.status);
  console.log('Body:', JSON.stringify(data, null, 2));
}
createWorkflow().catch(console.error);
