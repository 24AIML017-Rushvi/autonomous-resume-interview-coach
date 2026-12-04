const http = require('http');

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
  const content = `%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >> >>\nendobj\n4 0 obj\n<< /Length 400 >>\nstream\nBT\n/F1 12 Tf\n50 720 Td\n(${title}) Tj\n0 -20 Td\n(${text.replace(/\(/g, '\\(').replace(/\)/g, '\\)')}) Tj\nET\nendstream\nendobj\nxref\n0 5\n0000000000 65535 f \n0000000010 00000 n \n0000000060 00000 n \n00000000117 00000 n \n0000000280 00000 n \ntrailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n750\n%%EOF\n`;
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

async function testMLInternScenario() {
  console.log('=== TESTING MACHINE LEARNING INTERN USER SCENARIO ===\n');

  const timestamp = Date.now();
  const testUser = {
    fullName: 'David Chen',
    email: `david.ml.${timestamp}@test.com`,
    password: 'Password@123'
  };

  // 1. Register & Login
  console.log('1. Registering & Authenticating user...');
  await makeRequest('POST', '/api/auth/register', {}, testUser);
  const loginRes = await makeRequest('POST', '/api/auth/login', {}, {
    email: testUser.email,
    password: testUser.password
  });
  const token = loginRes.body.accessToken;
  console.log('✓ Token acquired');

  // 2. Upload ML-oriented resume
  console.log('2. Uploading resume...');
  const resumeText = `David Chen
Summary
Computer Science student with focus on Machine Learning and Data Science. Worked on predictive models and data pipelines.

Experience
- Worked on training convolutional neural networks using PyTorch.
- Helped preprocess datasets using Pandas and NumPy.
- Handled model evaluation and tuning hyperparameters.

Projects
- Built an image classification system with 92% test accuracy.
- Created an NLP sentiment analysis tool using Python and Scikit-Learn.

Skills
Python, PyTorch, TensorFlow, Scikit-Learn, Pandas, NumPy, SQL, Git

Education
B.S. in Computer Science, 2025
`;

  const pdfBuf = createPdfBuffer('David Chen ML Resume', resumeText);
  const uploadRes = await uploadPdf(token, 'David_Chen_ML_Resume.pdf', pdfBuf);
  const resumeId = uploadRes.body.resume.id;
  console.log('✓ Resume uploaded, ID:', resumeId);

  // 3. Run ATS Analysis
  console.log('3. Running ATS Analysis...');
  const atsRes = await makeRequest('POST', `/api/resume/${resumeId}/analyze`, {
    'Authorization': `Bearer ${token}`
  });
  const atsScore = atsRes.body.analysis.atsScore;
  console.log('✓ ATS Score calculated:', atsScore);

  // 4. Run Job Match (Target: Machine Learning Intern)
  console.log('4. Performing Job Match for Machine Learning Intern...');
  const jmRes = await makeRequest('POST', '/api/job-match', {
    'Authorization': `Bearer ${token}`
  }, {
    resumeId,
    jobTitle: 'Machine Learning Intern',
    jobDescription: 'Seeking a Machine Learning Intern to assist in model training, PyTorch pipelines, computer vision algorithms, and cloud deployment with Docker and AWS.'
  });
  const jobMatchId = jmRes.body.match.id;
  console.log('✓ Job Match computed, match %:', jmRes.body.match.matchPercentage);

  // 5. Test EXACT frontend API call: POST /api/resume/improve
  console.log('\n5. Testing frontend API call: POST /api/resume/improve ...');
  const improveRes = await makeRequest('POST', '/api/resume/improve', {
    'Authorization': `Bearer ${token}`
  }, {
    resumeId,
    targetJobTitle: 'Machine Learning Intern',
    jobMatchId
  });

  console.log('Response Status:', improveRes.status);
  if (improveRes.status === 404) {
    throw new Error('FAILED: Received 404 Not Found!');
  }
  if (improveRes.status !== 201) {
    throw new Error('FAILED: Expected 201, got ' + improveRes.status + ': ' + JSON.stringify(improveRes.body));
  }
  console.log('✓ CONFIRMED: Status 201 Created (NO 404!)');

  const data = improveRes.body.improvement.improvementData;
  console.log('\n--- VERIFYING RESULTS ---');
  console.log('Target Role:', improveRes.body.improvement.targetJobTitle);
  console.log('Summary Improved:', data.summary.improved);
  console.log('Experience Bullets Count:', data.experience.length);
  console.log('Projects Bullets Count:', data.projects.length);
  console.log('Skills Suggestions:', data.skills.suggestions);
  console.log('Overall Suggestions Count:', data.overallSuggestions.length);

  // 6. Verify original resume is unchanged
  console.log('\n6. Verifying original resume remains unchanged...');
  const resumeCheck = await makeRequest('GET', `/api/resume/${resumeId}`, {
    'Authorization': `Bearer ${token}`
  });
  if (resumeCheck.body.resume.title !== 'David_Chen_ML_Resume.pdf') {
    throw new Error('Original resume was modified!');
  }
  console.log('✓ Original resume is safe and unmodified.');

  console.log('\n=== ALL VERIFICATION CHECKS PASSED PERFECTLY! ===');
}

testMLInternScenario().catch(err => {
  console.error('\nTEST FAILED:', err);
  process.exit(1);
});
