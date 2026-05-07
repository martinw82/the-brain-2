#!/usr/bin/env node
// scripts/dev/load-test-capture.js — X1-19 load test: 50KB capture within 30s

import { parse } from 'node:url';
import { request } from 'node:http';

const SIZE = 50000; // characters (~50KB)
const PAYLOAD = 'A'.repeat(SIZE);

const start = Date.now();
const data = JSON.stringify({
  content: PAYLOAD,
  source: 'load-test',
});

const { hostname, port } = parse('http://localhost:3100');
const options = {
  hostname,
  port: 3100,
  path: '/api/data?resource=brain-capture',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(data),
  },
};

const req = request(options, (res) => {
  let body = '';
  res.on('data', (chunk) => (body += chunk));
  res.on('end', () => {
    const elapsed = Date.now() - start;
    console.log(`Status: ${res.statusCode}`);
    console.log(`Elapsed: ${elapsed}ms`);
    try {
      const json = JSON.parse(body);
      console.log(`URI: ${json.uri || 'N/A'}`);
    } catch {
      console.log(`Response: ${body.slice(0, 200)}`);
    }
    process.exit(res.statusCode === 200 ? 0 : 1);
  });
});

req.on('error', (err) => {
  console.error('Request error:', err.message);
  process.exit(1);
});

req.write(data);
req.end();
