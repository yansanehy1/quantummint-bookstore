const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');

const API_BASE = process.env.API_BASE || 'http://localhost:3000/api';

async function main() {
  const path = require('path');
  const filePath = path.resolve(__dirname, '..', '..', 'frontend', 'tmp', 'sample_manuscript.txt');
  try {
    console.log('Logging in...');
    const loginRes = await axios.post(`${API_BASE}/auth/login`, {
      email: 'creator@quantummint.net',
      password: 'password123'
    });

    const token = loginRes.data.token || (loginRes.data && loginRes.data.data && loginRes.data.data.token) || null;
    console.log('Login success, token length:', token ? token.length : 0);

    // Prepare form-data for manuscript upload
    const form = new FormData();
    if (!fs.existsSync(filePath)) {
      console.error('Sample file not found at', filePath);
      process.exit(1);
    }

    form.append('manuscript', fs.createReadStream(filePath));
    form.append('title', 'Test Manuscript Upload');

    console.log('Uploading manuscript...');

    const uploadRes = await axios.post(`${API_BASE}/studio/process-manuscript`, form, {
      headers: {
        ...form.getHeaders(),
        Authorization: `Bearer ${token}`
      },
      maxBodyLength: Infinity,
      maxContentLength: Infinity
    });

    console.log('Upload response status:', uploadRes.status);
    console.log('Response data:', JSON.stringify(uploadRes.data, null, 2));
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
