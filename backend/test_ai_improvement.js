const http = require('http');
const fs = require('fs');
const path = require('path');

const BASE_URL = 'http://localhost:5000';

function makeRequest(method, urlPath, headers = {}, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlPath, BASE_URL);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: { ...headers }
    };

    if (body && !headers['Content-Type']) {
      options.headers['Content-Type'] = 'application/json';
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        let parsed;
        try {
          parsed = JSON.parse(data);
        } catch {
          parsed = data;
        }
        resolve({ status: res.statusCode, headers: res.headers, body: parsed });
      });
    });

    req.on('error', reject);
    if (body) {
      if (typeof body === 'string') {
        req.write(body);
      } else {
        req.write(JSON.stringify(body));
      }
    }
    req.end();
  });
}

function createPdfBuffer(title, text) {
  const content = `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>\nendobj\n4 0 obj\n<< /Length 400 >>\nstream\nBT\n/F1 12 Tf\n50 720 Td\n(${title}) Tj\n0 -20 Td\n(${text.replace(/\(/g, '\\(').replace(/\)/g, '\\)')}) Tj\nET\nendstream\nendobj\nxref\n0 5\n0000000000 65535 f \n0000000010 00000 n \n0000000060 00000 n \n0000000117 00000 n \n0000000280 00000 n \ntrailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n750\n%%EOF\n`;
  return Buffer.from(content, 'binary');
}

function uploadPdf(token, filename, pdfBuffer) {
  return new Promise((resolve, reject) => {
    const boundary = '----WebKitFormBoundary7MA4YWxkTrZu0gW';
    const postDataStart = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="resume"; filename="${filename}"\r\nContent-Type: application/pdf\r\n\r\n`
    );
    const postDataEnd = Buffer.from(`\r\n--${boundary}--\r\n`);
    const fullBody = Buffer.concat([postDataStart, pdfBuffer, postDataEnd]);

    const options = {
      method: 'POST',
      hostname: 'localhost',
      port: 5000,
      path: '/api/resume/upload',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': fullBody.length
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    req.on('error', reject);
    req.write(fullBody);
    req.end();
  });
}

async function runTest() {
  console.log('--- STARTING AI RESUME IMPROVEMENT INTEGRATION TEST ---');

  const timestamp = Date.now();
  const testUser = {
    fullName: 'Alex Morgan',
    email: `alex.morgan.${timestamp}@test.com`,
    password: 'Password@123'
  };

  // 1. Register and Login test user
  console.log('\n1. Registering test user...');
  const regRes = await makeRequest('POST', '/api/auth/register', {}, testUser);
  console.log('Register response status:', regRes.status);
  
  console.log('Logging in to acquire accessToken...');
  const loginRes = await makeRequest('POST', '/api/auth/login', {}, {
    email: testUser.email,
    password: testUser.password
  });
  console.log('Login status:', loginRes.status);
  const token = loginRes.body.accessToken;
  if (!token) {
    throw new Error('Login failed, no accessToken returned: ' + JSON.stringify(loginRes.body));
  }
  console.log('User logged in successfully with token.');

  // 2. Upload resume
  console.log('\n2. Uploading test resume with rich content...');
  const resumeText = `Alex Morgan - Full Stack Engineer
Summary
Worked on web applications using JavaScript and React. Helped the team build customer portals.

Experience
- Worked on developing user interfaces using React and Tailwind CSS.
- Helped backend developers create REST APIs using Node.js and Express.
- Handled bugs and fixed critical database queries in PostgreSQL.

Projects
- Built an E-Commerce platform using React, Node.js, and MongoDB.
- Did integration with Stripe for payment processing.

Skills
JavaScript, React, Node.js, Express, PostgreSQL, MongoDB, Git, HTML, CSS

Education
Bachelor of Computer Science, Tech University, 2024
`;

  const pdfBuf = createPdfBuffer('Alex Morgan Resume', resumeText);
  const uploadRes = await uploadPdf(token, 'Alex_Morgan_Resume.pdf', pdfBuf);
  console.log('Upload status:', uploadRes.status);
  const resumeId = uploadRes.body.resume?.id;
  if (!resumeId) {
    throw new Error('Upload failed: ' + JSON.stringify(uploadRes.body));
  }
  console.log('Uploaded resume ID:', resumeId);

  // 3. Run ATS Analysis
  console.log('\n3. Running ATS Analysis...');
  const atsRes = await makeRequest('POST', `/api/resume/${resumeId}/analyze`, {
    'Authorization': `Bearer ${token}`
  });
  console.log('ATS Analysis status:', atsRes.status, 'ATS Score:', atsRes.body.analysis?.atsScore);

  // 4. Run Job Description Matching
  console.log('\n4. Running Job Description Matching...');
  const jobDescription = `We are seeking a Senior Full Stack Engineer proficient in React, Node.js, TypeScript, Docker, and AWS. Experience designing scalable microservices and optimizing database performance is strongly required.`;
  const jmRes = await makeRequest('POST', '/api/job-match', {
    'Authorization': `Bearer ${token}`
  }, {
    resumeId,
    jobTitle: 'Senior Full Stack Engineer',
    jobDescription
  });
  console.log('Job Match status:', jmRes.status, 'Match %:', jmRes.body.match?.matchPercentage);
  const jobMatchId = jmRes.body.match?.id;

  // 5. Run AI Resume Improvement with Job Match context
  console.log('\n5. Running POST /api/resume/improve (with Job Match)...');
  const improveRes = await makeRequest('POST', '/api/resume/improve', {
    'Authorization': `Bearer ${token}`
  }, {
    resumeId,
    jobMatchId,
    jobTitle: 'Senior Full Stack Engineer'
  });

  console.log('Improvement status:', improveRes.status);
  if (improveRes.status !== 201) {
    throw new Error('AI Improvement failed: ' + JSON.stringify(improveRes.body));
  }

  const improvement = improveRes.body.improvement;
  console.log('\n--- VERIFYING STRUCTURED OUTPUT ---');
  console.log('Improvement Record ID:', improvement.id);
  console.log('Target Job Title:', improvement.targetJobTitle);
  console.log('Provider Used:', improvement.improvementData?.providerUsed);

  // Verify Summary
  console.log('\nSummary Current:', improvement.improvementData?.summary?.current);
  console.log('Summary Improved:', improvement.improvementData?.summary?.improved);
  if (!improvement.improvementData?.summary?.improved) {
    throw new Error('Summary improved content is missing!');
  }

  // Verify Experience
  console.log('\nExperience count:', improvement.improvementData?.experience?.length);
  improvement.improvementData?.experience?.slice(0, 2).forEach((exp, idx) => {
    console.log(`Exp ${idx + 1} Current:`, exp.current);
    console.log(`Exp ${idx + 1} Improved:`, exp.improved);
  });
  if (!improvement.improvementData?.experience || improvement.improvementData.experience.length === 0) {
    throw new Error('Experience bullets missing!');
  }

  // Verify Projects
  console.log('\nProjects count:', improvement.improvementData?.projects?.length);
  improvement.improvementData?.projects?.slice(0, 2).forEach((proj, idx) => {
    console.log(`Proj ${idx + 1} Current:`, proj.current);
    console.log(`Proj ${idx + 1} Improved:`, proj.improved);
  });
  if (!improvement.improvementData?.projects || improvement.improvementData.projects.length === 0) {
    throw new Error('Projects bullets missing!');
  }

  // Verify Skills
  console.log('\nSkills Current:', improvement.improvementData?.skills?.current?.join(', '));
  console.log('Skills Suggestions:', improvement.improvementData?.skills?.suggestions);

  // Verify Overall Suggestions
  console.log('\nOverall Suggestions:', improvement.improvementData?.overallSuggestions);
  if (!improvement.improvementData?.overallSuggestions || improvement.improvementData.overallSuggestions.length === 0) {
    throw new Error('Overall suggestions missing!');
  }

  // 6. Test GET /api/resume-improvement/history
  console.log('\n6. Testing GET /api/resume-improvement/history...');
  const historyRes = await makeRequest('GET', '/api/resume-improvement/history', {
    'Authorization': `Bearer ${token}`
  });
  console.log('History status:', historyRes.status, 'Items count:', historyRes.body.improvements?.length);
  if (historyRes.body.improvements?.length === 0) {
    throw new Error('History list should contain at least 1 record');
  }

  // 7. Test GET /api/resume-improvement/:id
  console.log('\n7. Testing GET /api/resume-improvement/:id...');
  const singleRes = await makeRequest('GET', `/api/resume-improvement/${improvement.id}`, {
    'Authorization': `Bearer ${token}`
  });
  console.log('Single fetch status:', singleRes.status, 'Fetched ID:', singleRes.body.improvement?.id);

  // 8. Test without Job Match (Resume + ATS alone)
  console.log('\n8. Testing POST /api/resume-improvement/analyze without Job Match...');
  const soloRes = await makeRequest('POST', '/api/resume-improvement/analyze', {
    'Authorization': `Bearer ${token}`
  }, {
    resumeId
  });
  console.log('Solo improvement status:', soloRes.status);
  if (soloRes.status !== 201) {
    throw new Error('Solo improvement failed: ' + JSON.stringify(soloRes.body));
  }

  // 9. Security Test: Unauthorized access
  console.log('\n9. Testing Security: Requesting without token...');
  const unauthRes = await makeRequest('POST', '/api/resume/improve', {}, { resumeId });
  console.log('Unauthorized status (expected 401):', unauthRes.status);
  if (unauthRes.status !== 401) {
    throw new Error('Security failure: endpoint did not reject unauthenticated request with 401');
  }

  console.log('\n--- ALL AI RESUME IMPROVEMENT BACKEND TESTS PASSED SUCCESSFULLY! ---');
}

runTest().catch(err => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
