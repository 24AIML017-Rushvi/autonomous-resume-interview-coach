const axios = require('axios');
const FormData = require('form-data');
const fs = require('fs');
const path = require('path');

const API_URL = 'http://localhost:5000/api';
const pdfContent = `%PDF-1.4
1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj
2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj
3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<>/Contents 4 0 R>> endobj
4 0 obj <</Length 21>> stream
BT /F1 12 Tf ET
endstream
endobj
xref
0 5
0000000000 65535 f
0000000009 00000 n
0000000056 00005 n
0000000111 00005 n
0000000212 00005 n
trailer <</Size 5/Root 1 0 R>>
startxref
282
%%EOF`;

async function run() {
  const tempPdfPath = path.join(__dirname, 'test_resume.pdf');
  fs.writeFileSync(tempPdfPath, pdfContent);
  console.log('Created temporary PDF at:', tempPdfPath);

  try {
    // 1. Register test user
    const email = `test_user_${Date.now()}@example.com`;
    const password = 'Password123!';
    console.log('Registering user:', email);
    await axios.post(`${API_URL}/auth/register`, {
      fullName: 'Test Uploader',
      email,
      password
    });

    // 2. Login
    console.log('Logging in...');
    const loginRes = await axios.post(`${API_URL}/auth/login`, {
      email,
      password
    });

    const token = loginRes.data.accessToken;
    console.log('Authentication successful. Token acquired.');

    // 3. Upload initial resume
    console.log('Uploading initial resume...');
    const form1 = new FormData();
    form1.append('resume', fs.createReadStream(tempPdfPath));

    const uploadRes = await axios.post(`${API_URL}/resume/upload`, form1, {
      headers: {
        ...form1.getHeaders(),
        Authorization: `Bearer ${token}`
      }
    });

    const resumeId = uploadRes.data.resume.id;
    console.log('Uploaded successfully. Resume ID:', resumeId);

    // 4. Update/Replace resume
    console.log('Updating resume file (Upload New Version)...');
    const form2 = new FormData();
    form2.append('resume', fs.createReadStream(tempPdfPath));

    const replaceRes = await axios.put(`${API_URL}/resume/${resumeId}/file`, form2, {
      headers: {
        ...form2.getHeaders(),
        Authorization: `Bearer ${token}`
      }
    });

    console.log('Success! Replace response data:', replaceRes.data);
  } catch (error) {
    console.error('Error during testing flow:');
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Body:', JSON.stringify(error.response.data, null, 2));
    } else {
      console.error(error.message);
    }
  } finally {
    if (fs.existsSync(tempPdfPath)) {
      fs.unlinkSync(tempPdfPath);
    }
  }
}

run();
