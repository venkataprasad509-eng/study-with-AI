// ═══════════════════════════════════════════════════
//   Dashboard Page JavaScript
// ═══════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', () => {
  const name = window.getCurrentUserName ? getCurrentUserName() : (localStorage.getItem('userName') || 'Student');
  const welcomeEl = document.getElementById('welcome-msg');
  if (welcomeEl) welcomeEl.textContent = `Welcome back, ${name}! 👋 Here's your study progress.`;
  loadDashboard();
});

async function loadDashboard() {
  const userId = window.getCurrentUserId ? getCurrentUserId() : (localStorage.getItem('userId') || 'anonymous');
  try {
    const res = await fetch(`${window.API_BASE}/progress?userId=${userId}`);
    const data = await res.json();
    if (data.success) renderDashboard(data);
    else throw new Error(data.error);
  } catch(err) {
    console.log('Dashboard load error:', err.message);
    renderDashboard({ notesUploaded: 0, quizzesCompleted: 0, averageScore: 0, studyStreak: 1, recentNotes: [], recentQuizzes: [] });
  }
}

function renderDashboard(data) {
  // Update stats
  animateNumber('stat-notes', data.notesUploaded || 0);
  animateNumber('stat-quizzes', data.quizzesCompleted || 0);
  document.getElementById('stat-score').textContent = (data.averageScore || 0) + '%';
  document.getElementById('stat-streak').textContent = (data.studyStreak || 1) + ' 🔥';

  // Progress calculation
  const progress = Math.min(100, Math.round(((data.notesUploaded || 0) * 10 + (data.quizzesCompleted || 0) * 15 + (data.averageScore || 0) * 0.5) / 3));
  document.getElementById('overall-progress').style.width = progress + '%';
  document.getElementById('progress-pct').textContent = progress + '%';
  
  const msgs = [
    ['80', '🚀 Excellent progress! You are crushing it!'],
    ['50', '📚 Great going! Keep the momentum!'],
    ['20', '🌱 Good start! More notes and quizzes will boost your score.'],
    ['0', '👋 Start by uploading your first study notes!']
  ];
  const msg = msgs.find(([k]) => progress >= +k)?.[1] || msgs[3][1];
  document.getElementById('progress-msg').textContent = msg;

  // Recent Notes
  const notesEl = document.getElementById('recent-notes');
  if (data.recentNotes && data.recentNotes.length > 0) {
    notesEl.innerHTML = data.recentNotes.map(n => `
      <div class="recent-note-item">
        <div>
          <div class="rni-title">📝 ${n.title || 'Untitled Note'}</div>
          <div class="rni-meta">Uploaded recently</div>
        </div>
        <div class="d-flex gap-1">
          <a href="summary.html" onclick="localStorage.setItem('lastNoteId','${n.id}')" class="btn btn-outline-violet btn-sm">✨</a>
          <a href="quiz.html" onclick="localStorage.setItem('lastNoteId','${n.id}')" class="btn btn-ghost btn-sm">🧠</a>
        </div>
      </div>`).join('');
  } else {
    notesEl.innerHTML = `<div class="text-center" style="padding:1.5rem;font-size:0.88rem">
      <div style="font-size:2rem;margin-bottom:0.5rem">📤</div>
      No notes yet. <a href="upload.html" class="text-violet fw-bold">Upload your first note →</a>
    </div>`;
  }

  // Recent Quizzes
  const quizzesEl = document.getElementById('recent-quizzes');
  if (data.recentQuizzes && data.recentQuizzes.length > 0) {
    quizzesEl.innerHTML = data.recentQuizzes.map(q => {
      const color = q.score >= 80 ? 'success' : q.score >= 60 ? 'violet' : 'danger';
      return `
        <div class="recent-quiz-item">
          <div>
            <div class="rni-title">🧠 Quiz (${q.totalQuestions || 0} questions)</div>
            <div class="rni-meta">Completed</div>
          </div>
          <span class="badge badge-${color}">${q.score || 0}%</span>
        </div>`;
    }).join('');
  } else {
    quizzesEl.innerHTML = `<div class="text-center" style="padding:1.5rem;font-size:0.88rem">
      <div style="font-size:2rem;margin-bottom:0.5rem">🧠</div>
      No quizzes yet. <a href="quiz.html" class="text-violet fw-bold">Take your first quiz →</a>
    </div>`;
  }
}

function animateNumber(id, target) {
  const el = document.getElementById(id);
  if (!el) return;
  let current = 0;
  const step = Math.ceil(target / 30);
  const interval = setInterval(() => {
    current = Math.min(current + step, target);
    el.textContent = current;
    if (current >= target) clearInterval(interval);
  }, 40);
}
