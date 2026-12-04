const fs = require('fs');
const path = require('path');

const API_URL = 'http://localhost:5000/api';

const samplePdfContent = `%PDF-1.4
1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj
2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj
3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<>/Contents 4 0 R>> endobj
4 0 obj <</Length 280>> stream
BT
/F1 12 Tf
72 712 Td
(Alex Morgan - Full Stack & DevOps Specialist) Tj
0 -20 Td
(Email: alex.morgan@example.com | Phone: 555-123-9876 | linkedin.com/in/alexmorgan) Tj
0 -40 Td
(Summary: Experienced Full Stack Engineer with expertise in React, TypeScript, Node.js, Express, and PostgreSQL.) Tj
0 -20 Td
(Education: Bachelor of Technology in Information Technology) Tj
0 -25 Td
(Experience: Senior Developer at CloudSoft. Architected scalable microservices using Docker, Kubernetes, and AWS.) Tj
0 -20 Td
(Projects: Automated CI/CD pipeline deployment with GitHub Actions, Terraform, and Python.) Tj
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
545
%%EOF`;

async function main() {
  console.log('===============================================================');
  console.log('=== END-TO-END VALIDATION SUITE: RESUME PREVIEW & JOB MATCH ===');
  console.log('===============================================================\n');

  const pdfWithSpacesPath = path.join(__dirname, 'Software Engineer (Full Stack).pdf');
  fs.writeFileSync(pdfWithSpacesPath, samplePdfContent);

  try {
    // Test 1: User Auth
    const email = `test_suite_${Date.now()}@example.com`;
    const password = 'Password123!';
    console.log('1. Registering & Authenticating User:', email);
    await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'Alex Morgan', email, password })
    });
    const loginRes = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const token = (await loginRes.json()).accessToken;
    const headers = { Authorization: `Bearer ${token}` };
    console.log('✓ Authentication successful\n');

    // Test 2: Upload PDF with Spaces
    console.log('2. Uploading PDF with Spaces in filename ("Software Engineer (Full Stack).pdf")...');
    const form = new FormData();
    form.append('resume', new Blob([fs.readFileSync(pdfWithSpacesPath)], { type: 'application/pdf' }), 'Software Engineer (Full Stack).pdf');
    const uploadRes = await fetch(`${API_URL}/resume/upload`, {
      method: 'POST',
      headers,
      body: form
    });
    const uploadData = await uploadRes.json();
    const resume = uploadData.resume;
    console.log('✓ Upload successful! Resume ID:', resume.id);
    console.log('Stored filename on disk:', resume.storedFileName);
    console.log('Original filename:', resume.originalFileName);

    // Test 3: Preview endpoint (GET /api/resume/:id/preview)
    console.log('\n3. Testing Resume Preview endpoint (GET /api/resume/:id/preview)...');
    const previewRes = await fetch(`${API_URL}/resume/${resume.id}/preview`, { method: 'GET', headers });
    if (!previewRes.ok) throw new Error(`Preview failed with status ${previewRes.status}`);
    const previewType = previewRes.headers.get('content-type');
    const previewBytes = (await previewRes.arrayBuffer()).byteLength;
    console.log('✓ Preview status:', previewRes.status);
    console.log('✓ Preview Content-Type:', previewType);
    console.log('✓ Preview byte length:', previewBytes);
    if (!previewType.includes('application/pdf') || previewBytes === 0) {
      throw new Error('Preview did not stream valid PDF bytes');
    }

    // Test 4: Download endpoint (GET /api/resume/:id/file)
    console.log('\n4. Testing Resume Download endpoint (GET /api/resume/:id/file)...');
    const downloadRes = await fetch(`${API_URL}/resume/${resume.id}/file`, { method: 'GET', headers });
    if (!downloadRes.ok) throw new Error(`Download failed with status ${downloadRes.status}`);
    console.log('✓ Download endpoint OK');

    // Test 5: Rename Resume and re-test Preview
    console.log('\n5. Renaming Resume to "alex_morgan_v2.pdf"...');
    const renameRes = await fetch(`${API_URL}/resume/${resume.id}`, {
      method: 'PUT',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'alex_morgan_v2.pdf' })
    });
    const renameData = await renameRes.json();
    console.log('✓ Resume renamed to:', renameData.resume.title);

    console.log('Testing preview after rename...');
    const previewAfterRename = await fetch(`${API_URL}/resume/${resume.id}/preview`, { method: 'GET', headers });
    if (!previewAfterRename.ok) throw new Error(`Preview failed after rename: ${previewAfterRename.status}`);
    console.log('✓ Preview works seamlessly after rename');

    // Test 6: Job Description Matching (POST /api/job-match)
    console.log('\n6. Testing Job Description Matching (POST /api/job-match)...');
    const jdText = `
      Senior Full Stack & Cloud Architect
      Required Qualifications:
      - Strong proficiency in React, TypeScript, Node.js, and Express.
      - Experience with PostgreSQL and Docker.
      - Cloud experience in AWS and Terraform.
      - Nice to have: Golang, GraphQL, Kafka, Rust, and Next.js.
      - Demonstrated experience in Microservices, System Design, and CI/CD pipelines.
    `;

    const jmRes = await fetch(`${API_URL}/job-match`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        resumeId: resume.id,
        jobTitle: 'Senior Full Stack & Cloud Architect',
        jobDescription: jdText
      })
    });
    if (!jmRes.ok) throw new Error(`Job match failed: ${await jmRes.text()}`);
    const jmData = await jmRes.json();
    const match = jmData.match;
    console.log('✓ Job Match successfully computed:');
    console.log('Match Percentage:', match.matchPercentage + '%');
    console.log('Matched Skills:', match.matchedSkills);
    console.log('Missing Skills:', match.missingSkills);
    console.log('Matched Keywords:', match.matchedKeywords);
    console.log('Missing Keywords:', match.missingKeywords);
    console.log('Suggestions Count:', match.suggestions.length);

    // Test 7: Job Match History (GET /api/job-match/history)
    console.log('\n7. Testing Job Match History (GET /api/job-match/history)...');
    const historyRes = await fetch(`${API_URL}/job-match/history`, { method: 'GET', headers });
    const historyData = await historyRes.json();
    console.log(`✓ History returned ${historyData.matches.length} job match report(s)`);
    if (historyData.matches[0].id !== match.id) {
      throw new Error('Mismatch in job match history record');
    }

    // Test 8: ATS Analysis & Score (POST /api/resume/:id/analyze)
    console.log('\n8. Testing ATS Analysis & Score calculation...');
    const atsRes = await fetch(`${API_URL}/resume/${resume.id}/analyze`, { method: 'POST', headers });
    const atsData = await atsRes.json();
    console.log('✓ ATS Score:', atsData.analysis.atsScore);
    console.log('✓ Skills extracted:', atsData.analysis.skills.length);
    console.log('✓ Keywords coverage:', atsData.analysis.keywordCoverage + '%');

    // Test 9: Clean up
    console.log('\n9. Cleaning up test data...');
    await fetch(`${API_URL}/job-match/${match.id}`, { method: 'DELETE', headers });
    await fetch(`${API_URL}/resume/${resume.id}`, { method: 'DELETE', headers });
    console.log('✓ Cleanup completed');

    console.log('\n===============================================================');
    console.log('✓✓ ALL END-TO-END VALIDATION TESTS COMPLETED SUCCESSFULLY! ✓✓');
    console.log('===============================================================\n');
  } catch (err) {
    console.error('\n❌ Validation Suite Error:', err);
    process.exit(1);
  } finally {
    if (fs.existsSync(pdfWithSpacesPath)) {
      fs.unlinkSync(pdfWithSpacesPath);
    }
  }
}

main();
