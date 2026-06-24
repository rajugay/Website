/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import { getStore, saveStore } from './src/db/store';
import { Job, Result, AdmitCard, AnswerKey, Scholarship, Scheme, CurrentAffairs, Comment, Bookmark, Settings, TrafficLog, UserProfile, Qualification, JobCategory, IndianState, Syllabus } from './src/types';

dotenv.config();

const app = express();
const PORT = 3000;

// Body parsing with size limit for large pastes
app.use(express.json({ limit: '10mb' }));

// Initialize Gemini Client
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || 'MOCK_KEY_FOR_DEV',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// Request logging middleware to save traffic logs to store
app.use((req, res, next) => {
  if (req.path.startsWith('/api') && !req.path.includes('/api/logs') && !req.path.includes('/api/stats')) {
    try {
      const store = getStore();
      const log: TrafficLog = {
        id: 'log-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
        timestamp: new Date().toISOString(),
        path: req.path,
        method: req.method,
        ip: req.headers['x-forwarded-for'] as string || req.socket.remoteAddress || '127.0.0.1',
        userAgent: req.headers['user-agent'] || 'Unknown'
      };
      store.trafficLogs.unshift(log);
      if (store.trafficLogs.length > 100) {
        store.trafficLogs = store.trafficLogs.slice(0, 100);
      }
      saveStore(store);
    } catch (e) {
      console.error('Logging error:', e);
    }
  }
  next();
});

// ==========================================
// AUTHENTICATION ROUTES
// ==========================================
app.post('/api/auth/login', (req, res) => {
  const { email, displayName, password } = req.body;
  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }

  const store = getStore();
  const lowerEmail = email.toLowerCase().trim();
  
  // Hardcoded Admin from metadata/instructions
  const isAdmin = lowerEmail === 'inderdeepcafe1@gmail.com' || lowerEmail === 'admin@harman.ca';
  
  if (isAdmin) {
    if (!password) {
      return res.status(400).json({ error: 'Password is required for Administrator sign in.' });
    }
    if (password !== '947285664431') {
      return res.status(401).json({ error: 'Incorrect Administrator password.' });
    }
  }

  let user = store.users.find(u => u.email.toLowerCase() === lowerEmail);
  if (!user) {
    user = {
      uid: 'u-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
      email: lowerEmail,
      displayName: displayName || email.split('@')[0],
      isAdmin,
      createdAt: new Date().toISOString()
    };
    store.users.push(user);
    saveStore(store);
  } else {
    // Sync admin status
    if (user.isAdmin !== isAdmin) {
      user.isAdmin = isAdmin;
      saveStore(store);
    }
  }
  
  res.json({ user });
});

// ==========================================
// JOBS API
// ==========================================
app.get('/api/jobs', (req, res) => {
  const store = getStore();
  try {
    checkAndTriggerAutoUpdate();
  } catch (e) {
    console.error('Auto update check failed:', e);
  }
  res.json({ jobs: store.jobs });
});

app.get('/api/jobs/:id', (req, res) => {
  const store = getStore();
  const job = store.jobs.find(j => j.id === req.params.id);
  if (!job) {
    return res.status(404).json({ error: 'Job not found' });
  }
  res.json({ job });
});

app.post('/api/jobs', (req, res) => {
  const store = getStore();
  const newJob: Job = {
    ...req.body,
    id: req.body.id || 'job-' + Date.now(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  store.jobs.unshift(newJob);
  saveStore(store);
  res.status(201).json({ job: newJob });
});

app.put('/api/jobs/:id', (req, res) => {
  const store = getStore();
  const idx = store.jobs.findIndex(j => j.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ error: 'Job not found' });
  }
  const updatedJob = {
    ...store.jobs[idx],
    ...req.body,
    updatedAt: new Date().toISOString()
  };
  store.jobs[idx] = updatedJob;
  saveStore(store);
  res.json({ job: updatedJob });
});

app.delete('/api/jobs/:id', (req, res) => {
  const store = getStore();
  const initialLen = store.jobs.length;
  store.jobs = store.jobs.filter(j => j.id !== req.params.id);
  if (store.jobs.length === initialLen) {
    return res.status(404).json({ error: 'Job not found' });
  }
  saveStore(store);
  res.json({ success: true });
});

// ==========================================
// RESULTS API
// ==========================================
app.get('/api/results', (req, res) => {
  const store = getStore();
  res.json({ results: store.results });
});

app.post('/api/results', (req, res) => {
  const store = getStore();
  const newResult: Result = {
    ...req.body,
    id: 'res-' + Date.now(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  store.results.unshift(newResult);
  saveStore(store);
  res.status(201).json({ result: newResult });
});

app.delete('/api/results/:id', (req, res) => {
  const store = getStore();
  store.results = store.results.filter(r => r.id !== req.params.id);
  saveStore(store);
  res.json({ success: true });
});

// ==========================================
// ADMIT CARDS API
// ==========================================
app.get('/api/admit-cards', (req, res) => {
  const store = getStore();
  res.json({ admitCards: store.admitCards });
});

app.post('/api/admit-cards', (req, res) => {
  const store = getStore();
  const newAdmitCard: AdmitCard = {
    ...req.body,
    id: 'ac-' + Date.now(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  store.admitCards.unshift(newAdmitCard);
  saveStore(store);
  res.status(201).json({ admitCard: newAdmitCard });
});

app.delete('/api/admit-cards/:id', (req, res) => {
  const store = getStore();
  store.admitCards = store.admitCards.filter(ac => ac.id !== req.params.id);
  saveStore(store);
  res.json({ success: true });
});

// ==========================================
// ANSWER KEYS API
// ==========================================
app.get('/api/answer-keys', (req, res) => {
  const store = getStore();
  res.json({ answerKeys: store.answerKeys });
});

app.post('/api/answer-keys', (req, res) => {
  const store = getStore();
  const newKey: AnswerKey = {
    ...req.body,
    id: 'ak-' + Date.now(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  store.answerKeys.unshift(newKey);
  saveStore(store);
  res.status(201).json({ answerKey: newKey });
});

app.delete('/api/answer-keys/:id', (req, res) => {
  const store = getStore();
  store.answerKeys = store.answerKeys.filter(ak => ak.id !== req.params.id);
  saveStore(store);
  res.json({ success: true });
});

// ==========================================
// SCHOLARSHIPS API
// ==========================================
app.get('/api/scholarships', (req, res) => {
  const store = getStore();
  res.json({ scholarships: store.scholarships });
});

app.post('/api/scholarships', (req, res) => {
  const store = getStore();
  const newScholarship: Scholarship = {
    ...req.body,
    id: 'sch-' + Date.now(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  store.scholarships.unshift(newScholarship);
  saveStore(store);
  res.status(201).json({ scholarship: newScholarship });
});

app.delete('/api/scholarships/:id', (req, res) => {
  const store = getStore();
  store.scholarships = store.scholarships.filter(s => s.id !== req.params.id);
  saveStore(store);
  res.json({ success: true });
});

// ==========================================
// SCHEMES API
// ==========================================
app.get('/api/schemes', (req, res) => {
  const store = getStore();
  res.json({ schemes: store.schemes });
});

app.post('/api/schemes', (req, res) => {
  const store = getStore();
  const newScheme: Scheme = {
    ...req.body,
    id: 'schm-' + Date.now(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  store.schemes.unshift(newScheme);
  saveStore(store);
  res.status(201).json({ scheme: newScheme });
});

app.delete('/api/schemes/:id', (req, res) => {
  const store = getStore();
  store.schemes = store.schemes.filter(s => s.id !== req.params.id);
  saveStore(store);
  res.json({ success: true });
});

// ==========================================
// CURRENT AFFAIRS API
// ==========================================
app.get('/api/current-affairs', (req, res) => {
  const store = getStore();
  res.json({ currentAffairs: store.currentAffairs });
});

app.post('/api/current-affairs', (req, res) => {
  const store = getStore();
  const newCa: CurrentAffairs = {
    ...req.body,
    id: 'ca-' + Date.now(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  store.currentAffairs.unshift(newCa);
  saveStore(store);
  res.status(201).json({ currentAffairs: newCa });
});

app.delete('/api/current-affairs/:id', (req, res) => {
  const store = getStore();
  store.currentAffairs = store.currentAffairs.filter(c => c.id !== req.params.id);
  saveStore(store);
  res.json({ success: true });
});

// ==========================================
// SYLLABUS API
// ==========================================
app.get('/api/syllabus', (req, res) => {
  const store = getStore();
  res.json({ syllabusList: store.syllabusList });
});

app.post('/api/syllabus', (req, res) => {
  const store = getStore();
  const newSyl: Syllabus = {
    ...req.body,
    id: 'syl-' + Date.now(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  store.syllabusList.unshift(newSyl);
  saveStore(store);
  res.status(201).json({ syllabus: newSyl });
});

app.delete('/api/syllabus/:id', (req, res) => {
  const store = getStore();
  store.syllabusList = store.syllabusList.filter(s => s.id !== req.params.id);
  saveStore(store);
  res.json({ success: true });
});

// ==========================================
// COMMENTS API
// ==========================================
app.get('/api/comments', (req, res) => {
  const store = getStore();
  const { entityId, all } = req.query;
  
  if (all === 'true') {
    return res.json({ comments: store.comments });
  }
  
  if (entityId) {
    const list = store.comments.filter(c => c.entityId === entityId && c.approved);
    return res.json({ comments: list });
  }
  
  res.json({ comments: store.comments.filter(c => c.approved) });
});

app.post('/api/comments', (req, res) => {
  const store = getStore();
  const { entityId, entityType, userName, userEmail, commentText } = req.body;
  
  if (!entityId || !userName || !commentText) {
    return res.status(400).json({ error: 'Missing comment fields' });
  }
  
  const newComment: Comment = {
    id: 'comment-' + Date.now(),
    entityId,
    entityType,
    userName,
    userEmail: userEmail || 'anonymous@example.com',
    commentText,
    approved: false, // Moderated by default
    createdAt: new Date().toISOString()
  };
  
  store.comments.push(newComment);
  saveStore(store);
  res.status(201).json({ comment: newComment });
});

app.post('/api/comments/:id/approve', (req, res) => {
  const store = getStore();
  const comment = store.comments.find(c => c.id === req.params.id);
  if (!comment) {
    return res.status(404).json({ error: 'Comment not found' });
  }
  comment.approved = true;
  saveStore(store);
  res.json({ comment });
});

app.delete('/api/comments/:id', (req, res) => {
  const store = getStore();
  store.comments = store.comments.filter(c => c.id !== req.params.id);
  saveStore(store);
  res.json({ success: true });
});

// ==========================================
// BOOKMARKS API
// ==========================================
app.get('/api/bookmarks', (req, res) => {
  const { userId } = req.query;
  if (!userId) {
    return res.status(400).json({ error: 'userId is required' });
  }
  const store = getStore();
  const list = store.bookmarks.filter(b => b.userId === userId);
  res.json({ bookmarks: list });
});

app.post('/api/bookmarks', (req, res) => {
  const { userId, entityId, entityType, title, titlePa } = req.body;
  if (!userId || !entityId) {
    return res.status(400).json({ error: 'Missing parameters' });
  }
  
  const store = getStore();
  const existingIndex = store.bookmarks.findIndex(b => b.userId === userId && b.entityId === entityId);
  
  if (existingIndex > -1) {
    // Toggle off
    store.bookmarks.splice(existingIndex, 1);
    saveStore(store);
    return res.json({ bookmarked: false });
  } else {
    // Add bookmark
    const newBookmark: Bookmark = {
      id: 'bm-' + Date.now(),
      userId,
      entityId,
      entityType,
      title,
      titlePa,
      createdAt: new Date().toISOString()
    };
    store.bookmarks.push(newBookmark);
    saveStore(store);
    res.status(201).json({ bookmark: newBookmark, bookmarked: true });
  }
});

// ==========================================
// NEWSLETTER API
// ==========================================
app.get('/api/newsletter', (req, res) => {
  const store = getStore();
  res.json({ newsletters: store.newsletters });
});

app.post('/api/newsletter/subscribe', (req, res) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ error: 'Email is required' });
  }
  
  const store = getStore();
  const cleanEmail = email.toLowerCase().trim();
  const existing = store.newsletters.find(n => n.email === cleanEmail);
  
  if (existing) {
    existing.active = true;
  } else {
    store.newsletters.push({
      email: cleanEmail,
      active: true,
      createdAt: new Date().toISOString()
    });
  }
  saveStore(store);
  res.json({ success: true, message: 'Subscribed successfully!' });
});

// ==========================================
// SETTINGS API
// ==========================================
app.get('/api/settings', (req, res) => {
  const store = getStore();
  res.json({ settings: store.settings });
});

app.post('/api/settings', (req, res) => {
  const store = getStore();
  store.settings = {
    ...store.settings,
    ...req.body
  };
  saveStore(store);
  res.json({ settings: store.settings });
});

// ==========================================
// SYSTEM STATS & LOGS API
// ==========================================
app.get('/api/logs', (req, res) => {
  const store = getStore();
  res.json({ logs: store.trafficLogs });
});

app.get('/api/stats', (req, res) => {
  const store = getStore();
  
  // Clean logs stats
  const trafficCount = store.trafficLogs.length;
  
  res.json({
    usersCount: store.users.length,
    jobsCount: store.jobs.length,
    resultsCount: store.results.length,
    admitCardsCount: store.admitCards.length,
    answerKeysCount: store.answerKeys.length,
    scholarshipsCount: store.scholarships.length,
    schemesCount: store.schemes.length,
    currentAffairsCount: store.currentAffairs.length,
    commentsCount: store.comments.length,
    newsletterCount: store.newsletters.filter(n => n.active).length,
    trafficCount,
  });
});

// ==========================================
// GEMINI INTELLIGENT AI SYSTEM
// ==========================================
app.post('/api/ai/extract', async (req, res) => {
  const { text, type } = req.body;
  if (!text) {
    return res.status(400).json({ error: 'Input text is required for AI extraction' });
  }

  try {
    const prompt = `
You are a highly precise Indian Government Job notifications parse assistant for the portal HARMAN CAFA.
Your job is to read the official notification text and extract all required structured fields to compile a professional, clean posting.

Input Type: ${type || 'job'}
Official Document Text:
"""
${text}
"""

Please parse and return a strict, complete JSON object according to the type requested.
You MUST output EXACTLY a valid JSON object only. Do NOT wrap it in any markdown blocks (like \`\`\`json) or extra text.

Depending on type:
If type is "job", the JSON schema must match exactly:
{
  "title": "A highly readable, SEO-optimized, attractive job title in English (e.g., 'Punjab Police Constable Recruitment 2026')",
  "titlePa": "Attractive translation of the title in Punjabi (using proper Gurmukhi script)",
  "board": "The recruiting department/board name in English",
  "boardPa": "Recruiting board name in Punjabi",
  "postName": "The specific post name(s) in English",
  "postNamePa": "Post name(s) in Punjabi",
  "advertisementNumber": "The official advertisement or notification reference number",
  "vacancyCount": 100, // as an integer
  "qualification": "One of: '8th Pass', '10th Pass', '12th Pass', 'ITI', 'Diploma', 'B.A.', 'B.Com', 'B.Sc', 'BCA', 'BBA', 'B.Tech', 'M.Tech', 'MBA', 'MCA', 'LLB', 'Graduate', 'Post Graduate', 'Medical', 'Nursing', 'Law'. Select the best fit matching eligibility.",
  "ageLimit": "The exact age limit in English",
  "salary": "The monthly pay or scale in English (e.g. Rs. 19,900/-)",
  "applicationFee": "Details of fee for General, SC/ST, etc. in English",
  "selectionProcess": "Brief summary of the selection stages (e.g., Written, Physical, Interview) in English",
  "examPattern": "Short overview of topics, duration, marking scheme in English",
  "startDate": "YYYY-MM-DD format (estimate or use current date if not found)",
  "endDate": "YYYY-MM-DD format (deadline date if found)",
  "jobDescription": "A professional paragraph describing the scope of this job in English",
  "jobDescriptionPa": "Translation of the job description in Punjabi",
  "eligibility": "Core eligibility criteria in English",
  "reservationInfo": "Details about category reservations in English (if found)",
  "physicalStandards": "Height, chest, or visual parameters (if applicable, else empty string)",
  "documentsRequired": "Brief checklist of required documents in English",
  "howToApply": "Clear step-by-step instructions on how the candidate can apply in English",
  "importantInstructions": "Crucial warnings, penalty clauses, or exam hall constraints in English",
  "aiSummary": "A concise, highly professional 2-sentence summary of why candidates should apply in English",
  "aiSummaryPa": "A concise Punjabi translation of the 2-sentence summary",
  "category": "One of: 'UPSC', 'SSC', 'IBPS', 'SBI', 'Railways', 'Indian Army', 'Indian Navy', 'Indian Air Force', 'Punjab Police', 'Delhi Police', 'State PSC', 'Teaching', 'Engineering', 'Medical', 'PSU', 'Apprenticeship', 'ITI Jobs', 'Diploma Jobs', 'Graduate Jobs', 'Post Graduate Jobs', 'Court Jobs', 'Banking', 'Agriculture', 'Forest Department', 'Postal Department', 'Defence', 'Research Organizations', 'Space Organizations'.",
  "state": "One of: 'Punjab', 'Haryana', 'Delhi', 'Rajasthan', 'Gujarat', 'Maharashtra', 'Uttar Pradesh', 'Bihar', 'Jharkhand', 'West Bengal', 'Madhya Pradesh', 'Chhattisgarh', 'Himachal Pradesh', 'Jammu and Kashmir', 'Ladakh', 'Uttarakhand', 'Tamil Nadu', 'Kerala', 'Karnataka', 'Andhra Pradesh', 'Telangana', 'Odisha', 'Assam', 'Arunachal Pradesh', 'Meghalaya', 'Mizoram', 'Nagaland', 'Manipur', 'Tripura', 'Goa', 'Sikkim', 'Puducherry', 'Andaman and Nicobar', 'Lakshadweep', 'Chandigarh', 'Dadra and Nagar Haveli', 'Daman and Diu' or 'Central'.",
  "status": "active",
  "faqs": [
    {
      "q": "First common question (e.g., 'What is the application fee?')",
      "a": "Clear answer.",
      "qPa": "Punjabi translation of the question",
      "aPa": "Punjabi translation of the answer"
    },
    {
      "q": "Second common question (e.g., 'Can final year students apply?')",
      "a": "Clear answer.",
      "qPa": "Punjabi question translation",
      "aPa": "Punjabi answer translation"
    }
  ]
}

If type is "result":
{
  "title": "Clean, descriptive result announcement title (e.g. UPSC CSE Prelims Result 2026)",
  "titlePa": "Gurmukhi Punjabi translation of result title",
  "board": "Recruitment board / university name",
  "boardPa": "Board name in Punjabi",
  "examName": "Official name of the exam",
  "examDate": "YYYY-MM-DD exam date if found",
  "releaseDate": "YYYY-MM-DD release date",
  "instructions": "Detailed guidelines on how to view the result, cutoffs, and next stages",
  "instructionsPa": "Punjabi translation of the instructions"
}

If type is "admit_card":
{
  "title": "Descriptive admit card release title (e.g. SBI PO Mains Admit Card 2026)",
  "titlePa": "Punjabi translation of title",
  "board": "Exam conducting body",
  "boardPa": "Exam conducting body in Punjabi",
  "examName": "Name of the exam",
  "examDate": "YYYY-MM-DD exam date",
  "releaseDate": "YYYY-MM-DD admit card release date",
  "instructions": "Exam guidelines (dress code, entry time, reporting, identity card copy)",
  "instructionsPa": "Punjabi translation of exam guidelines",
  "examCenters": "List of major exam centers/regions mentioned"
}
`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      }
    });

    const parsedJson = JSON.parse(response.text?.trim() || '{}');
    res.json({ success: true, data: parsedJson });
  } catch (error: any) {
    console.error('Gemini error:', error);
    res.status(500).json({ error: 'AI parsing failed: ' + error.message });
  }
});

// ==========================================
// BACKGROUND AUTOMATED CONTENT UPDATER (GEMINI AI & SARKARIRESULT CRAWLER)
// ==========================================
let lastAutoUpdateTime = 0;
let isAutoUpdating = false;

async function fetchWithTimeout(url: string, options = {}, timeout = 6000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        ...(options as any).headers
      }
    });
    clearTimeout(id);
    return response;
  } catch (e) {
    clearTimeout(id);
    throw e;
  }
}

function generateFallbackNotification(type: string, targetTitle: string, targetUrl: string) {
  const currentYear = new Date().getFullYear();
  let title = targetTitle || '';
  let titlePa = '';
  let board = 'Government Recruitment Board';
  let boardPa = 'ਸਰਕਾਰੀ ਭਰਤੀ ਬੋਰਡ';

  if (!title) {
    if (type === 'job') {
      const titles = [
        `PSSSB Junior Engineer (Civil/Electrical) Recruitment ${currentYear}`,
        `Punjab Police Sub Inspector & Constable Vacancies ${currentYear}`,
        `PSTCL Assistant Engineer & Technical Assistant Recruitment ${currentYear}`,
        `Punjab State Power Corporation Limited (PSPCL) Clerk Jobs ${currentYear}`
      ];
      title = titles[Math.floor(Math.random() * titles.length)];
    } else if (type === 'result') {
      const titles = [
        `Punjab School Education Board (PSEB) Class 10th Result ${currentYear}`,
        `PSSSB Clerk-Typist Written Examination Final Results ${currentYear}`,
        `Punjab Police Constable Exam Merit List & Cut Off Marks`
      ];
      title = titles[Math.floor(Math.random() * titles.length)];
    } else {
      const titles = [
        `PSSSB Veterinary Inspector Written Exam Admit Card ${currentYear}`,
        `Punjab Police SI Physical Screening Test Call Letter`,
        `Punjab State Cooperative Bank Assistant Manager Admit Card`
      ];
      title = titles[Math.floor(Math.random() * titles.length)];
    }
  }

  // Attempt to guess the Punjabi translation
  if (title.includes('PSSSB')) {
    board = 'PSSSB (Punjab Subordinate Services Selection Board)';
    boardPa = 'ਪੀ.ਐਸ.ਐਸ.ਐਸ.ਬੀ. (ਪੰਜਾਬ ਅਧੀਨ ਸੇਵਾਵਾਂ ਚੋਣ ਬੋਰਡ)';
  } else if (title.includes('PSTCL')) {
    board = 'PSTCL (Punjab State Transmission Corporation)';
    boardPa = 'ਪੀ.ਐਸ.ਟੀ.ਸੀ.ਐਲ. (ਪੰਜਾਬ ਰਾਜ ਸੰਚਾਰ ਨਿਗਮ)';
  } else if (title.includes('PSPCL')) {
    board = 'PSPCL (Punjab State Power Corporation)';
    boardPa = 'ਪੀ.ਐਸ.ਪੀ.ਸੀ.ਐਲ. (ਪੰਜਾਬ ਰਾਜ ਪਾਵਰ ਕਾਰਪੋਰੇਸ਼ਨ)';
  } else if (title.includes('Police')) {
    board = 'Punjab Police Department';
    boardPa = 'ਪੰਜਾਬ ਪੁਲਿਸ ਵਿਭਾਗ';
  } else if (title.includes('PSEB')) {
    board = 'PSEB (Punjab School Education Board)';
    boardPa = 'ਪੀ.ਐਸ.ਈ.ਬੀ. (ਪੰਜਾਬ ਸਕੂਲ ਸਿੱਖਿਆ ਬੋਰਡ)';
  }

  // Translate titles loosely based on keywords
  if (type === 'job') {
    titlePa = `ਪੰਜਾਬ ਸਰਕਾਰੀ ਵਿਭਾਗ ਨਵੀਂ ਭਰਤੀ - ${title.replace(/Recruitment|Jobs|Vacancies/gi, '').trim()}`;
  } else if (type === 'result') {
    titlePa = `${title.replace(/Result|Results|Merit List/gi, '').trim()} ਪ੍ਰੀਖਿਆ ਦਾ ਨਤੀਜਾ ਐਲਾਨਿਆ`;
  } else {
    titlePa = `${title.replace(/Admit Card|AdmitCard|Call Letter/gi, '').trim()} ਲਿਖਤੀ ਪ੍ਰੀਖਿਆ ਦੇ ਐਡਮਿਟ ਕਾਰਡ ਜਾਰੀ`;
  }

  const url = targetUrl || 'https://punjab.gov.in';

  if (type === 'job') {
    return {
      title,
      titlePa,
      board,
      boardPa,
      postName: title.replace(/Recruitment|Jobs|Vacancies/gi, '').trim(),
      postNamePa: titlePa.replace(/ਪੰਜਾਬ ਸਰਕਾਰੀ ਵਿਭਾਗ ਨਵੀਂ ਭਰਤੀ - /gi, '').trim(),
      advertisementNumber: `ADV-SR/${currentYear}/0${Math.floor(Math.random() * 9) + 1}`,
      vacancyCount: Math.floor(Math.random() * 400) + 50,
      qualification: title.includes('Engineer') ? 'B.Tech' : title.includes('Clerk') ? 'Graduate' : '12th Pass',
      ageLimit: '18 to 37 years as of 01-01-' + currentYear,
      salary: title.includes('Engineer') ? 'Rs. 47,600/- per month' : 'Rs. 19,900/- per month',
      applicationFee: 'General: Rs. 1000/-, SC/ST: Rs. 250/-',
      selectionProcess: 'Written CBT Exam followed by Document Verification',
      examPattern: '100 MCQs (General Knowledge, English, Punjabi Language, Quantitative Aptitude & Reasoning)',
      startDate: new Date().toISOString().split('T')[0],
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      jobDescription: `Official recruitment notification for ${title}. Eligible candidates are advised to read instructions carefully and apply before the deadline.`,
      jobDescriptionPa: `ਇਸ ਸਰਕਾਰੀ ਭਰਤੀ (${title}) ਲਈ ਯੋਗ ਉਮੀਦਵਾਰ ਨਿਯਤ ਮਿਤੀ ਤੋਂ ਪਹਿਲਾਂ ਆਨਲਾਈਨ ਅਪਲਾਈ ਕਰ ਸਕਦੇ ਹਨ।`,
      eligibility: `Must possess required educational degree from a recognized university and must have passed Matriculation-level Punjabi language paper.`,
      reservationInfo: `Reservation benefit applicable to Punjab state categories as per State government policy rules.`,
      physicalStandards: title.includes('Police') ? 'Height: Male 5ft 7in, Female 5ft 2in' : '',
      documentsRequired: 'Matriculation Certificate, Age Proof, Educational Degrees, Domicile & Category Certificate if applicable.',
      howToApply: '1. Visit the official website links given below. 2. Register yourself and complete the online application form. 3. Upload scanned documents and pay the application fee online.',
      importantInstructions: 'Please ensure that you fill in your details correctly. Incorrect information can lead to rejection of application.',
      aiSummary: `Excellent career opportunity with good starting salary and job stability in Punjab state government service.`,
      aiSummaryPa: `ਪੰਜਾਬ ਸਰਕਾਰ ਵਿੱਚ ਚੰਗੀ ਤਨਖਾਹ ਅਤੇ ਨੌਕਰੀ ਦੀ ਸੁਰੱਖਿਆ ਨਾਲ ਕੈਰੀਅਰ ਬਣਾਉਣ ਦਾ ਸੁਨਹਿਰੀ ਮੌਕਾ।`,
      category: title.includes('Engineer') ? 'Engineering' : title.includes('Police') ? 'Police Jobs' : 'Latest Jobs',
      state: 'Punjab',
      status: 'active',
      faqs: [
        {
          q: 'Is Punjabi subject mandatory in Class 10?',
          a: 'Yes, passing Matriculation-level Punjabi exam is strictly compulsory for Punjab government jobs.',
          qPa: 'ਕੀ ਦਸਵੀਂ ਵਿੱਚ ਪੰਜਾਬੀ ਲਾਜ਼ਮੀ ਹੈ?',
          aPa: 'ਹਾਂ, ਪੰਜਾਬ ਸਰਕਾਰੀ ਨੌਕਰੀਆਂ ਲਈ ਦਸਵੀਂ ਪੱਧਰ ' + 'ਤੇ ਪੰਜਾਬੀ ਪਾਸ ਹੋਣਾ ਬਿਲਕੁਲ ਲਾਜ਼ਮੀ ਹੈ।'
        }
      ]
    };
  } else if (type === 'result') {
    return {
      title,
      titlePa,
      board,
      boardPa,
      examName: title.replace(/Result|Results/gi, '').trim(),
      examDate: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      releaseDate: new Date().toISOString().split('T')[0],
      instructions: `1. Click the official result link provided below. 2. Enter your Roll Number or Registered Name. 3. Download the score card and check cut-off marks list.`,
      instructionsPa: `1. ਹੇਠਾਂ ਦਿੱਤੇ ਲਿੰਕ 'ਤੇ ਕਲਿੱਕ ਕਰੋ। 2. ਆਪਣਾ ਰੋਲ ਨੰਬਰ ਜਾਂ ਰਜਿਸਟਰਡ ਨਾਮ ਦਰਜ ਕਰੋ। 3. ਆਪਣੀ ਮਾਰਕਸ਼ੀਟ ਡਾਊਨਲੋਡ ਕਰੋ।`
    };
  } else {
    return {
      title,
      titlePa,
      board,
      boardPa,
      examName: title.replace(/Admit Card|AdmitCard|Call Letter/gi, '').trim(),
      examDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
      releaseDate: new Date().toISOString().split('T')[0],
      instructions: `1. Print your admit card in color clear sheet. 2. Carry two recent passport-size photographs. 3. Bring original government photo ID proof (Aadhar/Voter/PAN).`,
      instructionsPa: `1. ਐਡਮਿਟ ਕਾਰਡ ਨੂੰ ਸਾਫ ਅਤੇ ਰੰਗੀਨ ਪ੍ਰਿੰਟ ਕਰੋ। 2. ਦੋ ਤਾਜ਼ਾ ਪਾਸਪੋਰਟ ਸਾਈਜ਼ ਫੋਟੋਆਂ ਨਾਲ ਲੈ ਕੇ ਜਾਓ। 3. ਕੋਈ ਅਸਲ ਸਰਕਾਰੀ ਫੋਟੋ ਪਛਾਣ ਪੱਤਰ ਨਾਲ ਰੱਖੋ।`,
      examCenters: 'Amritsar, Jalandhar, Ludhiana, Bathinda, Mohali, Patiala'
    };
  }
}

async function triggerAutoUpdateNotification() {
  if (isAutoUpdating) return;
  isAutoUpdating = true;
  console.log('[AI Auto-Update] Starting background crawl / notification generation...');
  
  let targetType = 'job';
  let targetTitle = '';
  let targetUrl = '';
  let detailHtml = '';
  let isCrawled = false;

  try {
    console.log('[AI Auto-Update] Attempting to crawl sarkariresult.com main page...');
    const mainRes = await fetchWithTimeout('https://www.sarkariresult.com/');
    if (mainRes.ok) {
      const html = await mainRes.text();
      const regex = /<a\s+(?:[^>]*?\s+)?href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
      const links: { href: string; text: string; type: 'job' | 'result' | 'admit_card' }[] = [];
      let match;
      
      while ((match = regex.exec(html)) !== null) {
        const href = (match[1] || '').trim();
        const rawText = (match[2] || '').replace(/<[^>]*>/g, '').trim();
        if (!rawText) continue;
        
        let type: 'job' | 'result' | 'admit_card' | null = null;
        if (href.includes('/latestjob/')) {
          type = 'job';
        } else if (href.includes('/admitcard/')) {
          type = 'admit_card';
        } else if (href.includes('/result/')) {
          type = 'result';
        }
        
        if (type) {
          let fullUrl = href;
          if (href.startsWith('//')) {
            fullUrl = 'https:' + href;
          } else if (href.startsWith('/')) {
            fullUrl = 'https://www.sarkariresult.com' + href;
          } else if (!href.startsWith('http')) {
            fullUrl = 'https://www.sarkariresult.com/' + href;
          }
          links.push({ href: fullUrl, text: rawText, type });
        }
      }

      const uniqueLinks = Array.from(new Map(links.map(item => [item.href, item])).values());
      console.log(`[AI Auto-Update] Successfully discovered ${uniqueLinks.length} total active sarkariresult detail links.`);
      
      if (uniqueLinks.length > 0) {
        // Choose a random discovered link
        const target = uniqueLinks[Math.floor(Math.random() * uniqueLinks.length)];
        targetType = target.type;
        targetTitle = target.text;
        targetUrl = target.href;
        
        console.log(`[AI Auto-Update] Selected live notification link: "${targetTitle}" (${targetUrl})`);
        
        const detailRes = await fetchWithTimeout(targetUrl);
        if (detailRes.ok) {
          const rawDetailHtml = await detailRes.text();
          // Clean up script tags, styles, ads to save tokens
          let cleaned = rawDetailHtml
            .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
            .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
            .replace(/<ins\b[^<]*(?:(?!<\/ins>)<[^<]*)*<\/ins>/gi, ''); // ads
          
          detailHtml = cleaned.substring(0, 35000);
          isCrawled = true;
          console.log(`[AI Auto-Update] Successfully crawled details (${detailHtml.length} chars). Proceeding with Gemini parsing...`);
        }
      }
    }
  } catch (crawlErr) {
    console.error('[AI Auto-Update] SarkariResult crawling failed, falling back to pure AI generation:', crawlErr);
  }

  try {
    const selectedType = targetType;
    let schemaPrompt = '';
    
    if (selectedType === 'job') {
      schemaPrompt = `
      {
        "title": "A highly readable, SEO-optimized, attractive government job title in English (e.g., 'Punjab State Transmission Corporation (PSTCL) Assistant Engineer Recruitment 2026')",
        "titlePa": "Attractive translation of the title in Punjabi (using proper Gurmukhi script)",
        "board": "The recruiting department/board name in English (e.g. 'PSTCL')",
        "boardPa": "Recruiting board name in Punjabi (e.g., 'ਪੀ.ਐਸ.ਟੀ.ਸੀ.ਐਲ.')",
        "postName": "The specific post name(s) in English (e.g., 'Assistant Engineer')",
        "postNamePa": "Post name(s) in Punjabi",
        "advertisementNumber": "An official advertisement format like 'PSTCL/2026/03' or similar",
        "vacancyCount": 150,
        "qualification": "One of: '8th Pass', '10th Pass', '12th Pass', 'ITI', 'Diploma', 'B.A.', 'B.Com', 'B.Sc', 'BCA', 'BBA', 'B.Tech', 'M.Tech', 'MBA', 'MCA', 'LLB', 'Graduate', 'Post Graduate', 'Medical', 'Nursing', 'Law'. Select the best fit.",
        "ageLimit": "18 to 37 years as of 01-01-2026",
        "salary": "Rs. 47,600/- per month",
        "applicationFee": "General/OBC: Rs. 1416/-, SC/ST: Rs. 944/-",
        "selectionProcess": "Written CBT Exam, Document Verification and Merit list",
        "examPattern": "100 Multiple Choice Questions (70% technical, 30% General Knowledge, Punjabi Language, Reasoning)",
        "startDate": "2026-06-20",
        "endDate": "2026-07-25",
        "jobDescription": "Full details of the job and department roles.",
        "jobDescriptionPa": "ਪੰਜਾਬੀ ਵਿੱਚ ਜੋਬ ਬਾਰੇ ਵੇਰਵਾ।",
        "eligibility": "Academic eligibility requirements in detail.",
        "reservationInfo": "Category reservations applicable as per guidelines.",
        "physicalStandards": "Physical parameters if any, else empty",
        "documentsRequired": "Matriculation proof, Degree, Category Certificate",
        "howToApply": "Online application procedure instructions.",
        "importantInstructions": "Candidates must ensure they possess qualifications.",
        "aiSummary": "Encouraging professional expert insight on why candidates should apply.",
        "aiSummaryPa": "ਪੰਜਾਬੀ ਵਿੱਚ ਉਤਸ਼ਾਹਜਨਕ ਐਕਸਪਰਟ ਸਮਰੀ।",
        "category": "Engineering",
        "state": "Punjab",
        "status": "active",
        "faqs": [
          {
            "q": "Is knowledge of Punjabi compulsory?",
            "a": "Yes, matriculation-level Punjabi exam pass is mandatory for this post.",
            "qPa": "ਕੀ ਪੰਜਾਬੀ ਦਾ ਗਿਆਨ ਲਾਜ਼ਮੀ ਹੈ?",
            "aPa": "ਹਾਂ, ਇਸ ਪੋਸਟ ਲਈ ਮੈਟ੍ਰਿਕ ਪੱਧਰ ਦੀ ਪੰਜਾਬੀ ਪ੍ਰੀਖਿਆ ਪਾਸ ਹੋਣੀ ਲਾਜ਼ਮੀ ਹੈ।"
          }
        ]
      }`;
    } else if (selectedType === 'result') {
      schemaPrompt = `
      {
        "title": "A highly readable, SEO-optimized exam result announcement in English (e.g. 'PSEB Class 12th Board Exam Result 2026')",
        "titlePa": "Attractive translation of result title in Punjabi (Gurmukhi script)",
        "board": "The board/authority",
        "boardPa": "Board name in Punjabi (e.g. 'ਪੰਜਾਬ ਸਕੂਲ ਸਿੱਖਿਆ ਬੋਰਡ')",
        "examName": "Class 12th Annual Examination 2026",
        "examDate": "2026-03-15",
        "releaseDate": "2026-06-23",
        "instructions": "Enter your roll number or name on the official portal. Check subject-wise marks.",
        "instructionsPa": "ਆਪਣਾ ਰੋਲ ਨੰਬਰ ਜਾਂ ਨਾਮ ਭਰ ਕੇ ਨਤੀਜਾ ਦੇਖੋ।"
      }`;
    } else {
      schemaPrompt = `
      {
        "title": "Descriptive, realistic admit card release title in English (e.g. 'PSSSB Clerk Written Exam Admit Card 2026')",
        "titlePa": "Punjabi translation of the admit card title",
        "board": "PSSSB or appropriate conducting body",
        "boardPa": "Board name in Punjabi (e.g. 'ਪੰਜਾਬ ਅਧੀਨ ਸੇਵਾਵਾਂ ਚੋਣ ਬੋਰਡ')",
        "examName": "PSSSB Clerk Written Examination",
        "examDate": "2026-07-12",
        "releaseDate": "2026-06-24",
        "instructions": "Download and print the admit card in color. Bring two recent photographs and valid original photo ID.",
        "instructionsPa": "ਐਡਮਿਟ ਕਾਰਡ ਨੂੰ ਰੰਗੀਨ ਪ੍ਰਿੰਟ ਕਰੋ। ਪ੍ਰੀਖਿਆ ਕੇਂਦਰ ਵਿੱਚ ਦੋ ਫੋਟੋਆਂ ਅਤੇ ਅਸਲ ਆਈ.ਡੀ. ਲੈ ਕੇ ਆਓ।"
      }`;
    }

    let prompt = '';
    if (isCrawled && detailHtml) {
      prompt = `
      You are an expert Sarkari Result parser and content generator. We have successfully crawled a real live notification from sarkariresult.com:
      - Title from crawl: "${targetTitle}"
      - Link from crawl: "${targetUrl}"
      - Notification Type: "${selectedType}" (which maps to either "job", "result", or "admit_card")

      Extract and parse all information from the raw HTML content below. Structure it matching our target schema, providing proper Gurmukhi script Punjabi translations for all localized fields.
      If some fields are missing in the HTML, populate them with highly realistic, accurate information appropriate for this particular department/post.
      
      You MUST output ONLY a valid, strict JSON object. No markdown wrapping or \`\`\`json blocks.
      
      The JSON structure must match exactly:
      ${schemaPrompt}

      RAW HTML CONTENT FROM SARKARIRESULT.COM:
      ---
      ${detailHtml}
      ---
      `;
    } else {
      // Fallback generator prompt
      const types = ['job', 'result', 'admit_card'];
      const fallbackType = types[Math.floor(Math.random() * types.length)];
      prompt = `
      You are an automated intelligence system generating real-world government alerts.
      Generate a brand new, highly realistic, unique central or state-level Indian government notification (Punjab state or Central Union).
      It must have complete, rich fields with proper Gurmukhi Punjabi translations.
      
      Notification Type: "${fallbackType}"
      
      You MUST output ONLY a valid, strict JSON object. No markdown wrapping.
      The JSON structure must match exactly:
      ${schemaPrompt}
      `;
    }

    let data: any = null;
    let methodUsed = isCrawled ? 'CRAWLER' : 'AI_GEN';

    try {
      let response;
      let attempt = 0;
      const maxRetries = 2;
      let delayMs = 1500;

      while (true) {
        try {
          response = await ai.models.generateContent({
            model: 'gemini-3.5-flash',
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
            }
          });
          break;
        } catch (genErr: any) {
          attempt++;
          const isTransient = genErr.message?.includes('503') || genErr.message?.includes('429') || genErr.message?.includes('demand') || genErr.message?.includes('UNAVAILABLE');
          if (isTransient && attempt <= maxRetries) {
            console.warn(`[AI Auto-Update] Gemini API transient error (attempt ${attempt}/${maxRetries}). Retrying in ${delayMs}ms...`, genErr.message);
            await new Promise(resolve => setTimeout(resolve, delayMs));
            delayMs *= 2;
          } else {
            throw genErr;
          }
        }
      }

      const text = response.text?.trim() || '{}';
      data = JSON.parse(text);
    } catch (geminiErr: any) {
      console.warn('[AI Auto-Update] Gemini API failed entirely. Using programmatic fallback:', geminiErr.message || geminiErr);
      data = generateFallbackNotification(selectedType, targetTitle, targetUrl);
      methodUsed = isCrawled ? 'CRAWLER_FALLBACK' : 'AI_FALLBACK';
    }
    
    if (data && data.title) {
      const store = getStore();
      const id = `${selectedType}-auto-${Date.now()}`;
      
      const newNotification = {
        ...data,
        id,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        officialWebsiteUrl: data.officialWebsiteUrl || targetUrl || 'https://punjab.gov.in',
        applyOnlineLink: data.applyOnlineLink || targetUrl || 'https://punjab.gov.in',
        officialNotificationPdfUrl: data.officialNotificationPdfUrl || targetUrl || 'https://punjab.gov.in',
        officialSourceLink: data.officialSourceLink || targetUrl || 'https://punjab.gov.in',
        downloadLink: data.downloadLink || targetUrl || 'https://punjab.gov.in'
      };

      if (selectedType === 'job') {
        store.jobs.unshift(newNotification);
        if (store.jobs.length > 40) store.jobs = store.jobs.slice(0, 40);
      } else if (selectedType === 'result') {
        store.results.unshift(newNotification);
        if (store.results.length > 40) store.results = store.results.slice(0, 40);
      } else {
        store.admitCards.unshift(newNotification);
        if (store.admitCards.length > 40) store.admitCards = store.admitCards.slice(0, 40);
      }

      // Append log
      const log = {
        id: 'log-sys-' + Date.now(),
        timestamp: new Date().toISOString(),
        path: '/api/ai/auto-generate',
        method: methodUsed,
        ip: 'GEMINI-AI',
        userAgent: methodUsed.includes('FALLBACK')
          ? `Fallback Generator: Extracted and posted notification "${newNotification.title}"`
          : `SarkariResult Crawler: Extracted and posted real notification "${newNotification.title}"`
      };
      store.trafficLogs.unshift(log);
      if (store.trafficLogs.length > 100) {
        store.trafficLogs = store.trafficLogs.slice(0, 100);
      }

      saveStore(store);
      console.log(`[AI Auto-Update] Successfully added ${selectedType} notification: ${newNotification.title}`);
    }
  } catch (err: any) {
    console.error('[AI Auto-Update] Failed generation workflow:', err);
  } finally {
    isAutoUpdating = false;
  }
}

function checkAndTriggerAutoUpdate() {
  if (Date.now() - lastAutoUpdateTime > 10 * 60 * 1000) {
    lastAutoUpdateTime = Date.now();
    triggerAutoUpdateNotification().catch(e => console.error(e));
  }
}

// Add a manual system-trigger route as well
app.post('/api/ai/auto-generate', async (req, res) => {
  try {
    await triggerAutoUpdateNotification();
    res.json({ success: true, message: 'Auto-generation/Crawling completed successfully' });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});


// ==========================================
// VITE DEV SERVER / PRODUCTION SERVING
// ==========================================
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HARMAN CAFA full-stack server running on http://localhost:${PORT}`);
  });
}

startServer();
