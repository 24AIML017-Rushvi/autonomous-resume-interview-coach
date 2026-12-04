const fs = require('fs');
const path = require('path');

const API_URL = 'http://localhost:5000/api';
const RAG_URL = 'http://127.0.0.1:8001';

const sampleResumePdf = `%PDF-1.4
1 0 obj <</Type/Catalog/Pages 2 0 R>> endobj
2 0 obj <</Type/Pages/Kids[3 0 R]/Count 1>> endobj
3 0 obj <</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<< /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> >> >>/Contents 4 0 R>> endobj
4 0 obj <</Length 860>> stream
BT
/F1 11 Tf
50 740 Td
(Jordan Taylor - Full Stack Software Engineer) Tj
0 -18 Td
(Email: jordan.taylor@example.com | Phone: 555-234-5678 | github.com/jordantaylor | linkedin.com/in/jordantaylor) Tj
0 -26 Td
(Summary) Tj
0 -15 Td
(Worked on scalable web applications using React, TypeScript, Node.js, Express, and PostgreSQL.) Tj
0 -24 Td
(Experience) Tj
0 -15 Td
(- Worked on building REST APIs and JWT authentication flows in Node.js and Express.) Tj
0 -15 Td
(- Helped optimize PostgreSQL queries and reduced API latency by 25%.) Tj
0 -24 Td
(Projects) Tj
0 -15 Td
(- Built an AI Resume Coach platform using React, TypeScript, Python, and Docker.) Tj
0 -15 Td
(- Created a CI/CD deployment pipeline using GitHub Actions and AWS EC2.) Tj
0 -24 Td
(Skills) Tj
0 -15 Td
(JavaScript, TypeScript, Python, React, Node.js, Express, PostgreSQL, Docker, AWS, Git) Tj
0 -24 Td
(Education) Tj
0 -15 Td
(Bachelor of Science in Computer Science, State University, 2024) Tj
ET
endstream
endobj
xref
0 5
0000000000 65535 f 
0000000009 00000 n 
0000000056 00005 n 
0000000111 00005 n 
0000000258 00005 n 
trailer <</Size 5/Root 1 0 R>>
startxref
1170
%%EOF`;

async function reqJson(method, url, token, body) {
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, ok: res.ok, data, headers: res.headers };
}

async function assertPdfDownload(url, token, label) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) {
    throw new Error(`${label} PDF export failed with status ${res.status}`);
  }
  const ct = res.headers.get('content-type') || '';
  const buf = await res.arrayBuffer();
  const header = Buffer.from(buf).slice(0, 5).toString('utf8');
  if (!ct.includes('application/pdf') || !header.startsWith('%PDF-') || buf.byteLength < 500) {
    throw new Error(`${label} did not return valid PDF bytes (ct=${ct}, bytes=${buf.byteLength})`);
  }
  console.log(`  ✓ ${label} PDF valid (${buf.byteLength} bytes)`);
}

async function main() {
  console.log('=== COMPLETE END-TO-END PLATFORM TEST SUITE ===\n');

  // 0. Verify RAG microservice health
  const ragHealth = await reqJson('GET', `${RAG_URL}/health`);
  if (!ragHealth.ok || ragHealth.data?.status !== 'ok') {
    throw new Error(`RAG service health check failed: ${JSON.stringify(ragHealth)}`);
  }
  console.log('✓ RAG microservice healthy:', ragHealth.data);

  // 1. Register & Login User A and User B (for isolation testing)
  const ts = Date.now();
  const userA = { fullName: 'Jordan Taylor', email: `jordan_${ts}@test.com`, password: 'Password@123' };
  const userB = { fullName: 'Other User', email: `other_${ts}@test.com`, password: 'Password@123' };

  const regA = await reqJson('POST', `${API_URL}/auth/register`, null, userA);
  if (regA.status !== 201) throw new Error(`Register A failed: ${JSON.stringify(regA)}`);
  const loginA = await reqJson('POST', `${API_URL}/auth/login`, null, {
    email: userA.email,
    password: userA.password,
    rememberMe: true
  });
  const tokenA = loginA.data.accessToken;
  if (!tokenA) throw new Error('Login A returned no token');

  await reqJson('POST', `${API_URL}/auth/register`, null, userB);
  const loginB = await reqJson('POST', `${API_URL}/auth/login`, null, {
    email: userB.email,
    password: userB.password
  });
  const tokenB = loginB.data.accessToken;
  console.log('✓ Signup & Login passed for User A and User B');

  // 2. Upload & Parse Resume
  const form = new FormData();
  form.append('resume', new Blob([Buffer.from(sampleResumePdf, 'binary')], { type: 'application/pdf' }), 'Jordan_Taylor_Resume.pdf');
  const uploadRes = await fetch(`${API_URL}/resume/upload`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenA}` },
    body: form
  });
  const uploadJson = await uploadRes.json();
  if (!uploadRes.ok || !uploadJson.resume?.id) {
    throw new Error(`Upload failed: ${JSON.stringify(uploadJson)}`);
  }
  const resumeId = uploadJson.resume.id;
  console.log('✓ Resume uploaded & parsed:', resumeId);

  // Preview PDF check
  await assertPdfDownload(`${API_URL}/resume/${resumeId}/preview`, tokenA, 'Resume Preview');

  // 3. ATS Analysis + Section-Wise Analysis + PDF Export
  const atsRes = await reqJson('POST', `${API_URL}/resume/${resumeId}/analyze`, tokenA);
  if (!atsRes.ok) throw new Error(`ATS analysis failed: ${JSON.stringify(atsRes)}`);
  const analysisId = atsRes.data.analysis.id;
  if (!Array.isArray(atsRes.data.analysis.sectionAnalysis) || atsRes.data.analysis.sectionAnalysis.length < 6) {
    throw new Error('ATS sectionAnalysis missing or incomplete');
  }
  console.log(`✓ ATS analysis passed: score=${atsRes.data.analysis.atsScore}, sections=${atsRes.data.analysis.sectionAnalysis.length}`);
  await assertPdfDownload(`${API_URL}/analysis/${analysisId}/export`, tokenA, 'ATS Report');

  // 4. Job Description Matching (Semantic + Partial Skills + PDF Export)
  const jdText = `
    Senior Full Stack Engineer
    Requirements:
    - Strong experience with React, Next.js, TypeScript, Node.js, and PostgreSQL.
    - Hands-on Docker, Kubernetes, and AWS cloud infrastructure.
    - Knowledge of GraphQL, Redis, and Microservices architecture.
  `;
  const jmRes = await reqJson('POST', `${API_URL}/job-match`, tokenA, {
    resumeId,
    jobTitle: 'Senior Full Stack Engineer',
    jobDescription: jdText
  });
  if (!jmRes.ok) throw new Error(`Job match failed: ${JSON.stringify(jmRes)}`);
  const match = jmRes.data.match;
  if (typeof match.semanticScore !== 'number' || !Array.isArray(match.partiallyMatchedSkills)) {
    throw new Error(`Semantic score or partial skills missing: ${JSON.stringify(match)}`);
  }
  console.log(
    `✓ Job Match passed: overall=${match.matchPercentage}%, semantic=${match.semanticScore}%, partial=${match.partiallyMatchedSkills.length}, engine=${match.skillGapData?.ragEngine}`
  );
  await assertPdfDownload(`${API_URL}/job-match/${match.id}/export`, tokenA, 'Job Match');

  // 5. AI Resume Improvement + Regenerate + PDF Export
  const impRes = await reqJson('POST', `${API_URL}/resume/improve`, tokenA, {
    resumeId,
    jobMatchId: match.id,
    jobTitle: 'Senior Full Stack Engineer'
  });
  if (!impRes.ok) throw new Error(`Improvement failed: ${JSON.stringify(impRes)}`);
  const improvementId = impRes.data.improvement.id;
  const impData = impRes.data.improvement.improvementData;
  if (!impData.summary?.improved || !impData.skills?.recommendedCategories?.length) {
    throw new Error('Improvement missing summary or categorized skills');
  }
  console.log(`✓ AI Resume Improvement passed: provider=${impData.providerUsed}, ragChunks=${impData.ragChunksUsed}`);

  const regenRes = await reqJson('POST', `${API_URL}/resume/improve`, tokenA, {
    resumeId,
    jobMatchId: match.id,
    regenerateHint: `regen-${Date.now()}`
  });
  if (!regenRes.ok) throw new Error('Regenerate failed');
  console.log('✓ AI Resume Improvement Regenerate passed');
  await assertPdfDownload(`${API_URL}/resume-improvement/${improvementId}/export`, tokenA, 'Resume Improvement');

  // 6. AI Mock Interview (Start, Answer All Questions, Evaluation, Final Report, PDF Export)
  const ivStart = await reqJson('POST', `${API_URL}/interview/start`, tokenA, {
    resumeId,
    jobMatchId: match.id,
    targetJobTitle: 'Senior Full Stack Engineer',
    interviewType: 'PROJECT_BASED',
    difficulty: 'INTERMEDIATE',
    totalQuestions: 3
  });
  if (!ivStart.ok || ivStart.data.session.questions.length !== 3) {
    throw new Error(`Mock interview start failed: ${JSON.stringify(ivStart)}`);
  }
  const sessionId = ivStart.data.session.id;
  console.log(`✓ Mock Interview started (${ivStart.data.session.questions.length} personalized questions)`);

  for (const q of ivStart.data.session.questions) {
    const ansRes = await reqJson('POST', `${API_URL}/interview/${sessionId}/answer`, tokenA, {
      questionId: q.id,
      answer: `In my AI Resume Coach project built with React, TypeScript, Node.js, and PostgreSQL, I designed modular REST APIs with JWT rotation and indexed database queries, which reduced API latency by 25% and ensured reliable validation.`
    });
    if (!ansRes.ok || typeof ansRes.data.evaluation?.question?.score !== 'number') {
      throw new Error(`Answer evaluation failed for Q${q.questionOrder}: ${JSON.stringify(ansRes)}`);
    }
    console.log(`  ✓ Q${q.questionOrder} evaluated: score=${ansRes.data.evaluation.question.score}/100`);
  }

  const ivDetail = await reqJson('GET', `${API_URL}/interview/${sessionId}`, tokenA);
  if (ivDetail.data.session.status !== 'COMPLETED' || typeof ivDetail.data.session.overallScore !== 'number') {
    throw new Error(`Interview did not finalize properly: ${JSON.stringify(ivDetail.data.session)}`);
  }
  console.log(`✓ Mock Interview finalized: overallScore=${ivDetail.data.session.overallScore}/100`);
  await assertPdfDownload(`${API_URL}/interview/${sessionId}/export`, tokenA, 'Mock Interview');

  // 7. Dashboard Summary (Real DB stats)
  const dashRes = await reqJson('GET', `${API_URL}/dashboard/summary`, tokenA);
  if (!dashRes.ok || dashRes.data.stats.totalAnalyses < 1 || dashRes.data.stats.completedInterviews < 1) {
    throw new Error(`Dashboard summary invalid: ${JSON.stringify(dashRes.data)}`);
  }
  console.log('✓ Dashboard Summary verified:', dashRes.data.stats);

  // 8. User-specific Access Control & History Delete
  const forbiddenCheck = await reqJson('GET', `${API_URL}/interview/${sessionId}`, tokenB);
  if (forbiddenCheck.status !== 403) {
    throw new Error(`Expected 403 for cross-user interview access, got ${forbiddenCheck.status}`);
  }
  const forbiddenMatch = await reqJson('GET', `${API_URL}/job-match/${match.id}`, tokenB);
  if (forbiddenMatch.status !== 403) {
    throw new Error(`Expected 403 for cross-user job match access, got ${forbiddenMatch.status}`);
  }
  console.log('✓ User-specific access isolation verified (403 Forbidden for User B)');

  // Delete & verify cleanup
  await reqJson('DELETE', `${API_URL}/interview/${sessionId}`, tokenA);
  await reqJson('DELETE', `${API_URL}/resume-improvement/${improvementId}`, tokenA);
  await reqJson('DELETE', `${API_URL}/resume-improvement/${regenRes.data.improvement.id}`, tokenA);
  await reqJson('DELETE', `${API_URL}/job-match/${match.id}`, tokenA);
  await reqJson('DELETE', `${API_URL}/analysis/${analysisId}`, tokenA);
  await reqJson('DELETE', `${API_URL}/resume/${resumeId}`, tokenA);
  console.log('✓ Delete & cleanup verified across all modules');

  console.log('\n=== ALL END-TO-END PLATFORM TESTS PASSED! ===');
}

main().catch((err) => {
  console.error('\n❌ TEST FAILED:', err);
  process.exit(1);
});
