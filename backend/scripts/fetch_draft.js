const axios = require('axios');
const fs = require('fs');

const API_BASE = process.env.API_BASE || 'http://localhost:3000/api';
const DRAFT_ID = process.env.DRAFT_ID || '0913954c-83b6-4644-af57-075a3d4b0d84';

async function main() {
  try {
    console.log('Logging in...');
    const loginRes = await axios.post(`${API_BASE}/auth/login`, {
      email: 'creator@quantummint.net',
      password: 'password123'
    });

    const token = loginRes.data.token || (loginRes.data && loginRes.data.data && loginRes.data.data.token) || null;
    console.log('Login success, token length:', token ? token.length : 0);

    console.log('Fetching draft', DRAFT_ID);
    const res = await axios.get(`${API_BASE}/drafts/${DRAFT_ID}`, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    console.log('Draft fetch status:', res.status);
    console.log('Draft data:', JSON.stringify(res.data, null, 2));
  } catch (err) {
    if (err.response) {
      console.error('Error response status:', err.response.status);
      console.error('Error response data:', err.response.data);
    } else {
      console.error('Request error:', err.message);
    }
    process.exit(1);
  }
}

main();
