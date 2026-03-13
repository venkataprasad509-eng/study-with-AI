require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = process.env.PORT || 3000;

const { connectDB, getDB } = require('./db');
let admin = null;
let firestore = null;
let dbInstance = null; // MongoDB instance
let useFirestore = false;
let useMongoDB = false;

// ─── Database Initialization ────────────────────────────────
async function initDatabases() {
  console.log('⏳ Initializing databases...');
  // 1. Try Firebase Firestore
  try {
    admin = require('firebase-admin');
    const serviceAccountPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
    const projectId = process.env.FIREBASE_PROJECT_ID;
    
    let config = { 
      projectId: projectId || 'learning-platform-d6fc2',
      databaseURL: process.env.FIREBASE_DATABASE_URL
    };

    if (serviceAccountPath) {
      const absolutePath = path.isAbsolute(serviceAccountPath) 
        ? serviceAccountPath 
        : path.join(__dirname, serviceAccountPath);
        
      if (fs.existsSync(absolutePath)) {
        config.credential = admin.credential.cert(require(absolutePath));
        console.log(`📂 Using Firebase service account from: ${serviceAccountPath}`);
      } else {
        console.warn(`⚠️  Service account file not found at: ${absolutePath}`);
      }
    }

    if (!admin.apps.length) {
      admin.initializeApp(config);
    }
    firestore = admin.firestore();
    useFirestore = true;
    console.log(`✅ Firebase Admin SDK connected (Project: ${projectId})`);
  } catch (e) {
    console.log('⚠️  Firebase Admin not available or failed to init:', e.message);
  }

  // 2. Try MongoDB
  try {
    dbInstance = await connectDB();
    useMongoDB = true;
    console.log('✅ MongoDB connected');
  } catch (err) {
    console.log('⚠️  MongoDB connection failed.');
  }

  if (!useFirestore && !useMongoDB) {
    console.log('💡 Running in memory-mode. Data will not persist.');
  }
}

// ─── In-Memory Fallback Store ─────────────────────────────────
const memStore = {
  users: {},
  notes: {},
  summaries: {},
  quizzes: {},
  chats: {},
  progress: {}
};

// ─── MongoDB/Memory Abstraction ────────────────────────────
async function dbSet(collection, docId, data) {
  if (useFirestore && firestore) {
    await firestore.collection(collection).doc(docId).set(data);
  } else if (useMongoDB && dbInstance) {
    await dbInstance.collection(collection).updateOne(
      { id: docId },
      { $set: data },
      { upsert: true }
    );
  } else {
    if (!memStore[collection]) memStore[collection] = {};
    memStore[collection][docId] = { ...data, id: docId, _ts: Date.now() };
  }
}

async function dbGet(collection, docId) {
  if (useFirestore && firestore) {
    const snap = await firestore.collection(collection).doc(docId).get();
    return snap.exists ? snap.data() : null;
  } else if (useMongoDB && dbInstance) {
    return await dbInstance.collection(collection).findOne({ id: docId });
  } else {
    return memStore[collection]?.[docId] || null;
  }
}

async function dbUpdate(collection, docId, updates) {
  if (useFirestore && firestore) {
    await firestore.collection(collection).doc(docId).update(updates);
  } else if (useMongoDB && dbInstance) {
    await dbInstance.collection(collection).updateOne(
      { id: docId },
      { $set: updates }
    );
  } else {
    if (!memStore[collection]) memStore[collection] = {};
    if (!memStore[collection][docId]) memStore[collection][docId] = {};
    Object.assign(memStore[collection][docId], updates);
  }
}

async function dbQuery(collection, field, value, orderField, limitN) {
  if (useFirestore && firestore) {
    try {
      let q = firestore.collection(collection).where(field, '==', value);
      const snap = await q.get();
      let results = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      if (orderField) results.sort((a, b) => (b[orderField] > a[orderField] ? 1 : -1));
      if (limitN) results = results.slice(0, limitN);
      return results;
    } catch (err) {
      console.error(`❌ Firestore query error:`, err);
      return [];
    }
  } else if (useMongoDB && dbInstance) {
    try {
      let cursor = dbInstance.collection(collection).find({ [field]: value });
      if (orderField) {
        cursor = cursor.sort({ [orderField]: -1 });
      }
      if (limitN) {
        cursor = cursor.limit(limitN);
      }
      return await cursor.toArray();
    } catch (err) {
      console.error(`❌ dbQuery error in ${collection}:`, err);
      return [];
    }
  } else {
    try {
      const col = memStore[collection] || {};
      let results = Object.entries(col)
        .filter(([, v]) => v[field] === value)
        .map(([id, v]) => ({ id, ...v }));
      if (orderField) results.sort((a, b) => (b._ts || 0) - (a._ts || 0));
      if (limitN) results = results.slice(0, limitN);
      return results;
    } catch (err) {
      console.error(`❌ dbQuery fallback error:`, err);
      return [];
    }
  }
}

async function dbIncrement(collection, docId, field, amount = 1) {
  if (useFirestore && firestore) {
    await firestore.collection(collection).doc(docId).update({
      [field]: admin.firestore.FieldValue.increment(amount),
      lastActive: admin.firestore.FieldValue.serverTimestamp()
    });
  } else if (useMongoDB && dbInstance) {
    await dbInstance.collection(collection).updateOne(
      { id: docId },
      { 
        $inc: { [field]: amount },
        $set: { lastActive: new Date().toISOString() }
      },
      { upsert: true }
    );
  } else {
    if (!memStore[collection]) memStore[collection] = {};
    if (!memStore[collection][docId]) memStore[collection][docId] = {};
    memStore[collection][docId][field] = (memStore[collection][docId][field] || 0) + amount;
    memStore[collection][docId].lastActive = Date.now();
  }
}

// ─── Middleware ───────────────────────────────────────────────
app.use(cors());

// Custom JSON parser error handler
app.use((req, res, next) => {
  bodyParser.json({ limit: '50mb' })(req, res, (err) => {
    if (err) {
      console.error('❌ JSON Parse Error:', err.message);
      return res.status(400).json({ success: false, error: 'Invalid JSON input: ' + err.message });
    }
    next();
  });
});

app.use(bodyParser.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ─── File Upload Config ───────────────────────────────────────
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => cb(null, `${uuidv4()}-${file.originalname}`)
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

// ─── Text Processing Helpers ──────────────────────────────────
function extractTextFromContent(text) {
  return text.replace(/\s+/g, ' ').trim().substring(0, 5000);
}

function generateSummary(text) {
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 20);
  const keyPoints = sentences.slice(0, Math.min(6, sentences.length));
  const topics = extractTopics(text);
  return {
    summary: keyPoints.map(s => s.trim()).join('. ') + '.',
    keyPoints: keyPoints.slice(0, 5).map(s => '• ' + s.trim()),
    topics,
    wordCount: text.split(' ').length,
    readingTime: Math.ceil(text.split(' ').length / 200) + ' min'
  };
}

function extractTopics(text) {
  const stopWords = new Set(['the','a','an','is','are','was','were','be','been','have','has','had','do','does','did','will','would','could','should','may','might','this','that','these','those','it','its','to','of','in','for','on','with','at','by','from','and','or','but','not']);
  const words = text.toLowerCase().split(/\W+/);
  const freq = {};
  words.forEach(w => { if (w.length > 4 && !stopWords.has(w)) freq[w] = (freq[w] || 0) + 1; });
  return Object.entries(freq).sort((a,b) => b[1]-a[1]).slice(0, 8).map(([w]) => w);
}

function generateQuizQuestions(text) {
  const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 30);
  const questions = [];
  const selected = sentences.slice(0, Math.min(10, sentences.length));

  selected.forEach((sentence, i) => {
    sentence = sentence.trim();
    const words = sentence.split(' ').filter(w => w.length > 4);
    if (words.length < 5) return;
    const keyIdx = Math.floor(words.length * 0.6);
    const keyword = words[keyIdx].replace(/[^\w]/g, '');
    if (!keyword || keyword.length < 3) return;
    const wrongAnswers = generateWrongAnswers(keyword, text);
    const options = shuffle([keyword, ...wrongAnswers.slice(0, 3)]);
    questions.push({
      id: i + 1,
      question: `What concept does this sentence describe: "${sentence.substring(0, 80)}..."?`,
      options: options.map((opt, idx) => ({ label: String.fromCharCode(65 + idx), text: opt })),
      correct: options.indexOf(keyword),
      correctLabel: String.fromCharCode(65 + options.indexOf(keyword)),
      explanation: `The answer is "${keyword}" based on context from your notes.`
    });
  });

  const tfSentences = sentences.slice(0, 5);
  tfSentences.forEach((sentence, i) => {
    questions.push({
      id: selected.length + i + 1,
      type: 'truefalse',
      question: `True or False: "${sentence.trim().substring(0, 100)}"`,
      options: [{ label: 'A', text: 'True' }, { label: 'B', text: 'False' }],
      correct: 0, correctLabel: 'A',
      explanation: 'This statement is directly from your study notes.'
    });
  });
  return questions.slice(0, 8);
}

function generateWrongAnswers(keyword, text) {
  const words = text.split(/\W+/).filter(w => w.length > 4 && w.toLowerCase() !== keyword.toLowerCase());
  return shuffle([...new Set(words)]).slice(0, 3);
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function generateChatbotResponse(question, context) {
  const q = question.toLowerCase();
  if (context) {
    const sentences = context.split(/[.!?]+/).filter(s => s.trim().length > 10);
    const relevant = sentences.filter(s => {
      const sWords = s.toLowerCase().split(/\W+/);
      const qWords = q.split(/\W+/).filter(w => w.length > 3);
      return qWords.some(w => sWords.includes(w));
    });
    if (relevant.length > 0) {
      return { answer: `Based on your study notes: ${relevant.slice(0,2).join('. ').trim()}.`, source: 'notes', confidence: 'high' };
    }
  }
  const responses = {
    'what': 'That is a great question! Based on standard educational content, this concept refers to the fundamental principles underlying the topic. Upload your notes for a more specific answer.',
    'how': 'The process typically involves several key steps. First, identify the core components, then understand their relationships. Review your uploaded notes for specific details.',
    'why': 'Understanding the "why" is crucial for deep learning. This forms the foundation for related concepts. Check your notes for specific examples.',
    'explain': 'Let me break this down for you. This topic can be understood through its key components and their interactions. Your uploaded notes should have detailed explanations.',
    'define': 'This term refers to a specific concept in your study material. Upload your notes for a more precise definition.',
    'difference': 'The key differences lie in their purpose, structure, and application. Your notes likely have comparison examples.',
    'example': 'Concrete examples show how theoretical concepts apply in real-world scenarios. Check your notes for examples.',
    'help': 'I am here to help you study! Ask me about concepts from your uploaded notes, or request explanations on any topic.',
  };
  for (const [key, response] of Object.entries(responses)) {
    if (q.includes(key)) return { answer: response, source: 'ai', confidence: 'medium' };
  }
  return {
    answer: `That is an interesting question about "${question}". To get the most accurate answer, please upload your study notes first. I can then provide context-specific explanations. For now, I recommend reviewing your textbook for this topic.`,
    source: 'ai', confidence: 'low'
  };
}

// ─── API Routes ───────────────────────────────────────────────

// POST /upload
app.post('/upload', upload.single('file'), async (req, res) => {
  try {
    const { userId, title } = req.body;
    let content = '';
    console.log(`📥 Upload started for user: ${userId || 'anonymous'}, title: ${title}`);

    if (req.file) {
      const filePath = req.file.path;
      const ext = path.extname(req.file.originalname).toLowerCase();
      console.log(`📂 Processing file: ${req.file.originalname} (${ext})`);

      if (ext === '.pdf') {
        try {
          const pdfParse = require('pdf-parse');
          const dataBuffer = fs.readFileSync(filePath);
          const pdfData = await pdfParse(dataBuffer);
          content = pdfData.text;
          console.log(`✅ PDF extracted: ${content.length} characters`);
        } catch(e) {
          console.error(`❌ PDF Extraction failed:`, e.message);
          content = `PDF uploaded: ${req.file.originalname}. Processing complete.`;
        }
      } else if (ext === '.txt') {
        content = fs.readFileSync(filePath, 'utf8');
        console.log(`✅ Text extracted: ${content.length} characters`);
      } else {
        content = req.body.content || `File: ${req.file.originalname}`;
      }
      try { fs.unlinkSync(filePath); } catch(e) {}
    } else if (req.body.content) {
      content = req.body.content;
      console.log(`📝 Processed raw text input: ${content.length} characters`);
    }

    if (!content || content.length < 10) {
      console.warn('⚠️  Content is too short or empty.');
    }

    const cleanContent = extractTextFromContent(content);
    if (!cleanContent) {
      console.warn('⚠️  Extracted content is empty.');
    }

    const noteId = uuidv4();
    const wordsArray = cleanContent.split(/\s+/).filter(w => w.length > 0);
    const noteData = {
      id: noteId, userId: userId || 'anonymous',
      title: title || 'Untitled Note', content: cleanContent,
      wordCount: wordsArray.length,
      fileName: req.file ? req.file.originalname : 'text-input',
      uploadedAt: new Date().toISOString()
    };

    console.log(`💾 Saving note to ${useFirestore ? 'Firestore' : (useMongoDB ? 'MongoDB' : 'Memory')}: ${noteId}`);
    await dbSet('notes', noteId, noteData);
    
    try { 
      await dbIncrement('progress', userId || 'anonymous', 'notesUploaded'); 
    } catch(e) {
      console.error('❌ Failed to update progress:', e.message);
    }

    res.json({ success: true, noteId, message: 'Notes uploaded!', wordCount: noteData.wordCount });
  } catch(err) {
    console.error('❌ Upload error:', err);
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: err.message || 'Internal Server Error during upload' });
    }
  }
});

// POST /summarize
app.post('/summarize', async (req, res) => {
  try {
    const { noteId, userId } = req.body;
    let text = req.body.text;
    if (noteId) {
      const note = await dbGet('notes', noteId);
      if (note) text = note.content;
    }
    if (!text || text.trim().length < 20) {
      return res.status(400).json({ 
        success: false, 
        error: 'Note content is too short for AI analysis. Please upload more detailed notes.' 
      });
    }
    const summaryData = generateSummary(text);
    const summaryId = uuidv4();
    await dbSet('summaries', summaryId, { id: summaryId, noteId: noteId || null, userId: userId || 'anonymous', ...summaryData, createdAt: new Date().toISOString() });
    res.json({ success: true, summaryId, ...summaryData });
  } catch(err) {
    console.error('Summarize error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /generate-quiz
app.post('/generate-quiz', async (req, res) => {
  try {
    const { noteId, userId } = req.body;
    let text = req.body.text;
    if (noteId) {
      const note = await dbGet('notes', noteId);
      if (note) text = note.content;
    }
    if (!text || text.trim().length < 50) {
      return res.status(400).json({ 
        success: false, 
        error: 'Note content is too short to generate a quiz. Please provide at least 50 characters of text.' 
      });
    }
    const questions = generateQuizQuestions(text);
    if (questions.length === 0) return res.status(400).json({ success: false, error: 'Not enough content to generate quiz. Please add more text.' });
    const quizId = uuidv4();
    await dbSet('quizzes', quizId, { id: quizId, noteId: noteId || null, userId: userId || 'anonymous', questions, totalQuestions: questions.length, completed: false, score: null, createdAt: new Date().toISOString() });
    res.json({ success: true, quizId, questions, totalQuestions: questions.length });
  } catch(err) {
    console.error('Quiz error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /submit-quiz
app.post('/submit-quiz', async (req, res) => {
  try {
    const { quizId, answers, userId } = req.body;
    const quiz = await dbGet('quizzes', quizId);
    if (!quiz) return res.status(404).json({ success: false, error: 'Quiz not found' });
    let correct = 0;
    const results = quiz.questions.map((q, i) => {
      const isCorrect = answers[i] === q.correct;
      if (isCorrect) correct++;
      return { questionId: q.id, correct: isCorrect, correctAnswer: q.correctLabel, explanation: q.explanation };
    });
    const score = Math.round((correct / quiz.questions.length) * 100);
    await dbUpdate('quizzes', quizId, { completed: true, score, answers, results, completedAt: new Date().toISOString() });
    try { await dbIncrement('progress', userId || 'anonymous', 'quizzesCompleted'); } catch(e) {}
    res.json({ success: true, score, correct, total: quiz.questions.length, results });
  } catch(err) {
    console.error('Submit quiz error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /chat
app.post('/chat', async (req, res) => {
  try {
    const { message, userId, noteId } = req.body;
    if (!message) return res.status(400).json({ success: false, error: 'No message provided' });
    let context = '';
    if (noteId) {
      const note = await dbGet('notes', noteId);
      if (note) context = note.content;
    } else if (userId) {
      const notes = await dbQuery('notes', 'userId', userId, null, 1);
      if (notes.length > 0) context = notes[0].content || '';
    }
    const response = generateChatbotResponse(message, context);
    const chatId = uuidv4();
    await dbSet('chats', chatId, { id: chatId, userId: userId || 'anonymous', question: message, answer: response.answer, source: response.source, timestamp: new Date().toISOString() });
    res.json({ success: true, answer: response.answer, source: response.source, confidence: response.confidence });
  } catch(err) {
    console.error('Chat error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /progress
app.get('/progress', async (req, res) => {
  try {
    const userId = req.query.userId || 'anonymous';
    const [notes, quizzes] = await Promise.all([
      dbQuery('notes', 'userId', userId),
      dbQuery('quizzes', 'userId', userId)
    ]);
    const completedQuizzes = quizzes.filter(q => q.completed);
    const scores = completedQuizzes.map(q => q.score || 0);
    const avgScore = scores.length ? Math.round(scores.reduce((a,b) => a+b, 0) / scores.length) : 0;
    res.json({
      success: true,
      notesUploaded: notes.length,
      quizzesCompleted: completedQuizzes.length,
      averageScore: avgScore,
      studyStreak: 1,
      recentNotes: notes.slice(0, 5).map(n => ({ id: n.id, title: n.title, uploadedAt: n.uploadedAt })),
      recentQuizzes: completedQuizzes.slice(0, 5).map(q => ({ id: q.id, score: q.score, totalQuestions: q.totalQuestions }))
    });
  } catch(err) {
    console.error('Progress error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET /notes
app.get('/notes', async (req, res) => {
  try {
    const userId = req.query.userId || 'anonymous';
    const notes = await dbQuery('notes', 'userId', userId, 'uploadedAt', 20);
    res.json({ success: true, notes });
  } catch(err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /register
app.post('/register', async (req, res) => {
  try {
    const { name, email, uid } = req.body;
    await dbSet('users', uid, { uid, name, email, createdAt: new Date().toISOString(), role: 'student' });
    await dbSet('progress', uid, { userId: uid, notesUploaded: 0, quizzesCompleted: 0, totalScore: 0, studyStreak: 1, lastActive: new Date().toISOString() });
    res.json({ success: true, message: 'User registered!' });
  } catch(err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    mongodbConnected: useMongoDB, 
    firestoreConnected: useFirestore,
    memoryMode: (!useMongoDB && !useFirestore), 
    timestamp: new Date().toISOString() 
  });
});

// Serve all HTML pages
app.get('*', (req, res) => {
  const pagePath = path.join(__dirname, 'public', req.path.endsWith('.html') ? req.path : 'index.html');
  if (fs.existsSync(pagePath)) res.sendFile(pagePath);
  else res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server after DB init
initDatabases().then(() => {
  app.listen(PORT, () => {
    console.log(`\n🎓 AI Study Assistant Platform`);
    console.log(`🚀 Running at: http://localhost:${PORT}`);
    console.log(`📊 Firestore: ${useFirestore ? 'Connected ✅' : 'Disconnected ❌ (Add service-account.json to fix)'}`);
    console.log(`📊 MongoDB: ${useMongoDB ? 'Connected ✅' : 'Disconnected ❌'}`);
    console.log(`\n📄 Pages available:`);
    console.log(`   Landing  → http://localhost:${PORT}/`);
    console.log(`   Login    → http://localhost:${PORT}/login.html`);
    console.log(`   Register → http://localhost:${PORT}/register.html`);
    console.log(`   Upload   → http://localhost:${PORT}/upload.html`);
    console.log(`   Summary  → http://localhost:${PORT}/summary.html`);
    console.log(`   Quiz     → http://localhost:${PORT}/quiz.html`);
    console.log(`   Chatbot  → http://localhost:${PORT}/chatbot.html`);
    console.log(`   Dashboard→ http://localhost:${PORT}/dashboard.html\n`);
  });
});
