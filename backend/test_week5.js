const fs = require('fs');
const path = require('path');

const API_URL = 'http://localhost:5000/api';

// Minimal valid PDF content with text for parsing test
const pdfContent = `%PDF-1.4
1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj
2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj
3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<>/Contents 4 0 R>> endobj
4 0 obj <</Length 260>> stream
BT
/F1 12 Tf
72 712 Td
(Alice Smith - Senior Software Engineer) Tj
0 -20 Td
(Email: alice.smith@example.com | Phone: 555-019-2834 | github.com/alicesmith) Tj
0 -40 Td
(Summary: Full stack developer specializing in React, TypeScript, Node.js, Express, and PostgreSQL.) Tj
0 -20 Td
(Education: Bachelor of Science in Computer Engineering) Tj
0 -25 Td
(Experience: Built high-scale microservices using Docker, Git, REST APIs, and AWS ECS.) Tj
0 -20 Td
(Projects: Real-time analytics dashboard built with Vite, Tailwind CSS, Redis, and Next.js.) Tj
ET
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
525
%%EOF`;

async function run() {
  console.log('=== WEEK 5: JOB DESCRIPTION MATCHING & RESUME PREVIEW INTEGRATION TEST ===\n');
  const tempPdfPath = path.join(__dirname, 'Senior Cloud Engineer Resume.pdf');
  fs.writeFileSync(tempPdfPath, pdfContent);
  console.log('✓ Created test PDF with spaces in filename at:', tempPdfPath);

  try {
    // 1. Register test user
    const email = `test_w5_${Date.now()}@example.com`;
    const password = 'Password123!';
    console.log(`\n1. Registering test user: ${email}...`);
    const regRes = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Alice Smith',
        email,
        password
      })
    });
    if (!regRes.ok) throw new Error(`Registration failed: ${await regRes.text()}`);
    console.log('✓ Registration successful');

    // 2. Login
    console.log('\n2. Logging in...');
    const loginRes = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    if (!loginRes.ok) throw new Error(`Login failed: ${await loginRes.text()}`);
    const loginData = await loginRes.json();
    const token = loginData.accessToken;
    console.log('✓ Token acquired');
    const headers = { Authorization: `Bearer ${token}` };

    // 3. Upload Resume with spaces in filename
    console.log('\n3. Uploading resume with spaces in original filename...');
    const form = new FormData();
    const fileBuffer = fs.readFileSync(tempPdfPath);
    const fileBlob = new Blob([fileBuffer], { type: 'application/pdf' });
    form.append('resume', fileBlob, 'Senior Cloud Engineer Resume.pdf');

    const uploadRes = await fetch(`${API_URL}/resume/upload`, {
      method: 'POST',
      headers,
      body: form
    });
    if (!uploadRes.ok) throw new Error(`Upload failed: ${await uploadRes.text()}`);
    const uploadData = await uploadRes.json();
    const resume = uploadData.resume;
    const resumeId = resume.id;
    console.log('✓ Upload successful! Resume ID:', resumeId);
    console.log('Stored File Name:', resume.storedFileName);
    console.log('Original File Name:', resume.originalFileName);

    // 4. Test Resume Preview Endpoint (GET /api/resume/:id/preview)
    console.log('\n4. Testing dedicated preview endpoint (GET /api/resume/:id/preview)...');
    const previewRes = await fetch(`${API_URL}/resume/${resumeId}/preview`, {
      method: 'GET',
      headers
    });
    if (!previewRes.ok) throw new Error(`Preview failed with status: ${previewRes.status}`);
    const contentType = previewRes.headers.get('content-type');
    const previewBuffer = await previewRes.arrayBuffer();
    console.log('✓ Preview status:', previewRes.status);
    console.log('✓ Preview Content-Type:', contentType);
    console.log('✓ Preview bytes received:', previewBuffer.byteLength);
    if (!contentType || !contentType.includes('application/pdf') || previewBuffer.byteLength === 0) {
      throw new Error('Preview did not return valid PDF stream');
    }

    // 5. Test Fallback URL with spaces & URL-encoding
    console.log('\n5. Testing file download with encoded storedFileName and originalFileName...');
    const downloadRes = await fetch(`${API_URL}/resume/${resume.storedFileName}/file`, {
      method: 'GET',
      headers
    });
    if (!downloadRes.ok) throw new Error(`StoredFileName download failed: ${downloadRes.status}`);
    console.log('✓ Stored file name endpoint OK');

    // 6. Test Job Description Matching (POST /api/job-match)
    console.log('\n6. Testing Job Description Matching (POST /api/job-match)...');
    const testJd = `
      We are hiring a Lead Fullstack / Cloud Engineer.
      Requirements:
      - 5+ years of experience with React, TypeScript, and Node.js.
      - Strong knowledge of PostgreSQL, Redis, and Docker.
      - Experience with Kubernetes, AWS, Terraform, and CI/CD pipelines.
      - Nice to have: Python, Machine Learning, GraphQL, and Golang.
      - Strong understanding of System Architecture, API Development, and Microservices.
    `;

    const jobMatchRes = await fetch(`${API_URL}/job-match`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        resumeId,
        jobTitle: 'Lead Fullstack / Cloud Engineer',
        jobDescription: testJd
      })
    });

    if (!jobMatchRes.ok) throw new Error(`Job Match failed: ${await jobMatchRes.text()}`);
    const jobMatchData = await jobMatchRes.json();
    const match = jobMatchData.match;
    console.log('✓ Job Match successfully calculated!');
    console.log('Job Match %:', match.matchPercentage + '%');
    console.log('Matched Skills:', match.matchedSkills);
    console.log('Missing Skills:', match.missingSkills);
    console.log('Matched Keywords:', match.matchedKeywords);
    console.log('Missing Keywords:', match.missingKeywords);
    console.log('Generated Suggestions:', match.suggestions);

    // Assertions
    if (match.matchPercentage <= 0 || match.matchPercentage > 100) {
      throw new Error('Match percentage is out of range');
    }
    if (!match.matchedSkills.includes('React') || !match.matchedSkills.includes('TypeScript') || !match.matchedSkills.includes('Node.js')) {
      throw new Error('Matched skills should include React, TypeScript, and Node.js');
    }
    if (!match.missingSkills.includes('Kubernetes') || !match.missingSkills.includes('Terraform') || !match.missingSkills.includes('Golang')) {
      throw new Error('Missing skills should identify Kubernetes, Terraform, Golang');
    }
    if (!match.suggestions || match.suggestions.length === 0) {
      throw new Error('Suggestions must not be empty');
    }
    console.log('✓ Assertions passed for Job Match calculation');

    // 7. Test Job Match History (GET /api/job-match/history)
    console.log('\n7. Fetching Job Match History (GET /api/job-match/history)...');
    const historyRes = await fetch(`${API_URL}/job-match/history`, {
      method: 'GET',
      headers
    });
    if (!historyRes.ok) throw new Error(`History fetch failed: ${await historyRes.text()}`);
    const historyData = await historyRes.json();
    console.log(`✓ History returned ${historyData.matches.length} entries`);
    if (historyData.matches[0].id !== match.id) {
      throw new Error('History list first entry does not match created job match');
    }

    // 8. Test Security: Another user cannot access this resume preview or job match
    console.log('\n8. Testing Security Isolation with a second user...');
    const user2Email = `test_w5_user2_${Date.now()}@example.com`;
    await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'Eve Hacker', email: user2Email, password: 'Password123!' })
    });
    const user2Login = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: user2Email, password: 'Password123!' })
    });
    const user2Token = (await user2Login.json()).accessToken;
    const user2Headers = { Authorization: `Bearer ${user2Token}` };

    const unauthorizedPreview = await fetch(`${API_URL}/resume/${resumeId}/preview`, {
      method: 'GET',
      headers: user2Headers
    });
    if (unauthorizedPreview.status === 403 || unauthorizedPreview.status === 404) {
      console.log(`✓ Unauthorized preview successfully blocked (${unauthorizedPreview.status})`);
    } else {
      throw new Error(`Security failed: User 2 accessed User 1 preview with status ${unauthorizedPreview.status}`);
    }

    const unauthorizedMatch = await fetch(`${API_URL}/job-match/${match.id}`, {
      method: 'GET',
      headers: user2Headers
    });
    if (unauthorizedMatch.status === 403 || unauthorizedMatch.status === 404) {
      console.log(`✓ Unauthorized job match access successfully blocked (${unauthorizedMatch.status})`);
    } else {
      throw new Error(`Security failed: User 2 accessed User 1 job match with status ${unauthorizedMatch.status}`);
    }

    // 9. Clean up test resume & job match
    console.log('\n9. Cleaning up test data...');
    await fetch(`${API_URL}/job-match/${match.id}`, { method: 'DELETE', headers });
    await fetch(`${API_URL}/resume/${resumeId}`, { method: 'DELETE', headers });
    console.log('✓ Test cleanup complete');

    console.log('\n======================================================');
    console.log('✓✓ ALL WEEK 5 BACKEND TESTS PASSED SUCCESSFULLY! ✓✓');
    console.log('======================================================\n');
  } catch (err) {
    console.error('\n❌ Test failed:');
    console.error(err);
    process.exit(1);
  } finally {
    if (fs.existsSync(tempPdfPath)) {
      fs.unlinkSync(tempPdfPath);
    }
  }
}

run();
