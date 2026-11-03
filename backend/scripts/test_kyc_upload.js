const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');

const path = require('path');
const API_BASE = process.env.API_BASE || 'http://localhost:3000/api';

async function main() {
  try {
    console.log('Logging in...');
    const loginRes = await axios.post(`${API_BASE}/auth/login`, {
      email: 'creator@quantummint.net',
      password: 'password123'
    });

    const token = loginRes.data.token || (loginRes.data && loginRes.data.data && loginRes.data.data.token) || null;
    console.log('Login success, token length:', token ? token.length : 0);

    const form = new FormData();
    const filePath = path.resolve(__dirname, '..', '..', 'frontend', 'tmp', 'sample_id.jpg');
    if (!fs.existsSync(filePath)) {
      console.error('Sample ID file not found at', filePath);
      process.exit(1);
    }

    form.append('id_document', fs.createReadStream(filePath));

    console.log('Uploading KYC document...');

    const res = await axios.post(`${API_BASE}/kyc/upload`, form, {
      headers: {
        ...form.getHeaders(),
        Authorization: `Bearer ${token}`
      },
      maxBodyLength: Infinity,
      maxContentLength: Infinity
    });

    console.log('KYC upload status:', res.status);
    console.log('Response data:', res.data);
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
