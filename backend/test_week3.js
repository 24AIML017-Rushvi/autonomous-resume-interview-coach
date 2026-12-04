const fs = require('fs');
const path = require('path');

const API_URL = 'http://localhost:5000/api';

// Minimal valid PDF content with text for parsing test
const pdfContent = `%PDF-1.4
1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj
2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj
3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<>/Contents 4 0 R>> endobj
4 0 obj <</Length 180>> stream
BT
/F1 12 Tf
72 712 Td
(John Doe - Fullstack Engineer) Tj
0 -20 Td
(Email: john.doe@example.com | Phone: 123-456-7890 | github.com/johndoe) Tj
0 -40 Td
(Summary: Experienced developer with skills in React, TypeScript, Node.js, and PostgreSQL.) Tj
0 -20 Td
(Education: Bachelor of Science in Computer Science) Tj
0 -25 Td
(Experience: Software Engineer at techcorp. Developed REST APIs and microservices.) Tj
0 -20 Td
(Projects: Personal portfolio built using Next.js, Docker, and AWS.) Tj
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
445
%%EOF`;

async function run() {
  console.log('=== WEEK 3: ATS RESUME ANALYSIS INTEGRATION TEST ===\n');
  const tempPdfPath = path.join(__dirname, 'test_resume_w3.pdf');
  fs.writeFileSync(tempPdfPath, pdfContent);
  console.log('✓ Created mock PDF at:', tempPdfPath);

  try {
    // 1. Register test user
    const email = `test_w3_${Date.now()}@example.com`;
    const password = 'Password123!';
    console.log(`\n1. Registering test user: ${email}...`);
    const regRes = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'John Doe ATS',
        email,
        password
      })
    });
    if (!regRes.ok) {
      const errBody = await regRes.json();
      throw new Error(`Registration failed: ${JSON.stringify(errBody)}`);
    }
    console.log('✓ Registration successful');

    // 2. Login
    console.log('\n2. Logging in...');
    const loginRes = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    if (!loginRes.ok) {
      const errBody = await loginRes.json();
      throw new Error(`Login failed: ${JSON.stringify(errBody)}`);
    }
    const loginData = await loginRes.json();
    const token = loginData.accessToken;
    console.log('✓ Token acquired:', token.substring(0, 20) + '...');

    const headers = { Authorization: `Bearer ${token}` };

    // 3. Upload Resume
    console.log('\n3. Uploading resume...');
    const form = new FormData();
    const fileBuffer = fs.readFileSync(tempPdfPath);
    const fileBlob = new Blob([fileBuffer], { type: 'application/pdf' });
    form.append('resume', fileBlob, 'test_resume_w3.pdf');

    const uploadRes = await fetch(`${API_URL}/resume/upload`, {
      method: 'POST',
      headers: headers,
      body: form
    });
    if (!uploadRes.ok) {
      const errBody = await uploadRes.json();
      throw new Error(`Upload failed: ${JSON.stringify(errBody)}`);
    }
    const uploadData = await uploadRes.json();
    const resume = uploadData.resume;
    const resumeId = resume.id;
    console.log('✓ Upload successful. Resume ID:', resumeId);
    console.log('Parsed text length:', resume.resumeText.length);

    // 4. Trigger Analysis
    console.log('\n4. Starting ATS Analysis (POST /api/resume/:id/analyze)...');
    const analyzeRes = await fetch(`${API_URL}/resume/${resumeId}/analyze`, {
      method: 'POST',
      headers: headers
    });
    if (!analyzeRes.ok) {
      const errBody = await analyzeRes.json();
      throw new Error(`Analysis trigger failed: ${JSON.stringify(errBody)}`);
    }
    const analyzeData = await analyzeRes.json();
    const analysis = analyzeData.analysis;
    console.log('✓ Analysis successful!');
    console.log('ATS Score:', analysis.atsScore);
    console.log('Word Count:', analysis.wordCount);
    console.log('Page Count:', analysis.pageCount);
    console.log('Extracted Skills:', analysis.skills);
    console.log('Matched Keywords:', analysis.keywords);
    console.log('Missing Keywords:', analysis.missingKeywords);
    console.log('Suggestions Count:', analysis.suggestions.length);

    // Assertions
    if (analysis.atsScore === undefined || analysis.atsScore < 0 || analysis.atsScore > 100) {
      throw new Error('ATS Score calculation out of range');
    }
    if (!analysis.skills.includes('React') || !analysis.skills.includes('TypeScript') || !analysis.skills.includes('Node.js')) {
      throw new Error('Skills extraction failed or missed expected items');
    }
    console.log('\n✓ Assertion PASSED: ATS Score and skill extraction verified');

    // 5. Get Analysis details
    console.log('\n5. Fetching analysis (GET /api/resume/:id/analysis)...');
    const getRes = await fetch(`${API_URL}/resume/${resumeId}/analysis`, {
      method: 'GET',
      headers: headers
    });
    if (!getRes.ok) {
      const errBody = await getRes.json();
      throw new Error(`Fetch analysis failed: ${JSON.stringify(errBody)}`);
    }
    const getData = await getRes.json();
    console.log('✓ Fetched analysis score:', getData.analysis.atsScore);

    // 6. Get Analysis History
    console.log('\n6. Fetching history (GET /api/analysis/history)...');
    const historyRes = await fetch(`${API_URL}/analysis/history`, {
      method: 'GET',
      headers: headers
    });
    if (!historyRes.ok) {
      const errBody = await historyRes.json();
      throw new Error(`Fetch history failed: ${JSON.stringify(errBody)}`);
    }
    const historyData = await historyRes.json();
    const history = historyData.analyses;
    console.log(`✓ History list returned ${history.length} items`);
    console.log('First item details:', {
      resumeTitle: history[0].resume.title,
      atsScore: history[0].atsScore,
      createdAt: history[0].createdAt
    });

    if (history[0].resumeId !== resumeId) {
      throw new Error('History list contains mismatched resume record');
    }

    // 7. Delete Report
    console.log(`\n7. Deleting analysis report (DELETE /api/analysis/${analysis.id})...`);
    const deleteRes = await fetch(`${API_URL}/analysis/${analysis.id}`, {
      method: 'DELETE',
      headers: headers
    });
    if (!deleteRes.ok) {
      const errBody = await deleteRes.json();
      throw new Error(`Delete report failed: ${JSON.stringify(errBody)}`);
    }
    const deleteData = await deleteRes.json();
    console.log('✓ Delete status response:', deleteData.message);

    // Verify deletion
    const verifyRes = await fetch(`${API_URL}/resume/${resumeId}/analysis`, {
      method: 'GET',
      headers: headers
    });
    if (verifyRes.status === 404) {
      console.log('✓ Verification successful: Report is no longer available (404 Not Found)');
    } else {
      throw new Error(`Analysis report should have been deleted, but GET returned status ${verifyRes.status}`);
    }

    // Clean up resume
    console.log(`\n8. Deleting test resume record...`);
    const deleteResumeRes = await fetch(`${API_URL}/resume/${resumeId}`, {
      method: 'DELETE',
      headers: headers
    });
    if (!deleteResumeRes.ok) {
      const errBody = await deleteResumeRes.json();
      throw new Error(`Resume deletion failed: ${JSON.stringify(errBody)}`);
    }
    console.log('✓ Cleaned up resume successfully');

    console.log('\n====================================================');
    console.log('✓✓ ALL INTEGRATION TESTS PASSED SUCCESSFULLY! ✓✓');
    console.log('====================================================');
  } catch (error) {
    console.error('\n❌ Test failed:');
    console.error(error.message);
    process.exit(1);
  } finally {
    if (fs.existsSync(tempPdfPath)) {
      fs.unlinkSync(tempPdfPath);
    }
  }
}

run();
