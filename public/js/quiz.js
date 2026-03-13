// ═══════════════════════════════════════════════════
//   Quiz Page JavaScript
// ═══════════════════════════════════════════════════

let currentQuiz = null;
let userAnswers = [];
let quizId = null;

document.addEventListener('DOMContentLoaded', async () => {
  await loadNotesList();
  const saved = localStorage.getItem('lastNoteId');
  if (saved) {
    const sel = document.getElementById('note-select');
    if (sel) sel.value = saved;
  }
});

async function loadNotesList() {
  const sel = document.getElementById('note-select');
  if (!sel) return;
  try {
    const res = await fetch(`${window.API_BASE}/notes?userId=${getCurrentUserId()}`);
    const data = await res.json();
    if (data.success) {
      sel.innerHTML = '<option value="">-- Select a saved note --</option>';
      data.notes.forEach(n => { sel.innerHTML += `<option value="${n.id}">${n.title} (${n.wordCount || 0} words)</option>`; });
    }
  } catch(e) {}
}

async function generateQuiz() {
  const noteId = document.getElementById('note-select').value;
  const text = document.getElementById('text-input').value.trim();
  const btn = document.getElementById('gen-btn');
  if (!noteId && !text) { showToast('Please select a note or enter text!', 'warning'); return; }
  
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner spinner-sm" style="border-top-color:white"></div> Generating Quiz...';
  
  try {
    const body = { userId: getCurrentUserId() };
    if (noteId) body.noteId = noteId;
    if (text) body.text = text;
    const res = await fetch(`${window.API_BASE}/generate-quiz`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await res.json();
    if (data.success && data.questions.length > 0) {
      currentQuiz = data.questions;
      quizId = data.quizId;
      userAnswers = new Array(data.questions.length).fill(-1);
      renderQuiz();
      document.getElementById('quiz-setup').classList.add('hidden');
      document.getElementById('quiz-area').classList.remove('hidden');
      document.getElementById('submit-btn').style.display = 'inline-flex';
      showToast(`Quiz ready! ${data.questions.length} questions generated.`, 'success');
    } else throw new Error(data.error || 'Not enough content to generate quiz');
  } catch(err) {
    showToast('Error: ' + err.message, 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '🧠 Generate Quiz';
  }
}

function renderQuiz() {
  const container = document.getElementById('questions-container');
  container.innerHTML = '';
  document.getElementById('quiz-progress-info').textContent = `${currentQuiz.length} Questions`;
  document.getElementById('quiz-progress').style.width = '0%';

  currentQuiz.forEach((q, qi) => {
    const card = document.createElement('div');
    card.className = 'question-card';
    card.id = `q-${qi}`;
    const optionsHTML = q.options.map((opt, oi) => `
      <button class="option-btn" id="opt-${qi}-${oi}" onclick="selectOption(${qi}, ${oi})">
        <div class="option-label">${opt.label}</div>
        <span>${opt.text}</span>
      </button>`).join('');
    card.innerHTML = `
      <div class="question-num">Question ${qi + 1} of ${currentQuiz.length}</div>
      <div class="question-text">${q.question}</div>
      <div class="option-grid">${optionsHTML}</div>
      <div class="explanation-box" id="exp-${qi}">💡 ${q.explanation}</div>`;
    container.appendChild(card);
  });
}

function selectOption(qIdx, optIdx) {
  // Clear previous selection
  currentQuiz[qIdx].options.forEach((_, oi) => {
    const btn = document.getElementById(`opt-${qIdx}-${oi}`);
    if (btn) btn.classList.remove('selected');
  });
  document.getElementById(`opt-${qIdx}-${optIdx}`)?.classList.add('selected');
  userAnswers[qIdx] = optIdx;
  document.getElementById(`q-${qIdx}`)?.classList.add('answered');
  const answered = userAnswers.filter(a => a !== -1).length;
  const pct = Math.round((answered / currentQuiz.length) * 100);
  document.getElementById('quiz-progress').style.width = pct + '%';
  document.getElementById('quiz-progress-info').textContent = `${answered} of ${currentQuiz.length} answered`;
}

async function submitQuiz() {
  const unanswered = userAnswers.filter(a => a === -1).length;
  if (unanswered > 0) {
    if (!confirm(`You have ${unanswered} unanswered question(s). Submit anyway?`)) return;
  }
  const btn = document.getElementById('submit-btn');
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner spinner-sm" style="border-top-color:white"></div> Submitting...';
  try {
    const res = await fetch(`${window.API_BASE}/submit-quiz`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quizId, answers: userAnswers, userId: getCurrentUserId() })
    });
    const data = await res.json();
    if (data.success) {
      showResults(data);
      // Show explanations
      currentQuiz.forEach((q, qi) => {
        const exp = document.getElementById(`exp-${qi}`);
        if (exp) exp.style.display = 'block';
        currentQuiz[qi].options.forEach((_, oi) => {
          const btn = document.getElementById(`opt-${qi}-${oi}`);
          if (!btn) return;
          btn.disabled = true;
          if (oi === q.correct) btn.classList.add('correct');
          else if (oi === userAnswers[qi]) btn.classList.add('wrong');
        });
      });
    } else throw new Error(data.error);
  } catch(err) {
    showToast('Error submitting quiz: ' + err.message, 'danger');
    btn.disabled = false;
    btn.innerHTML = '✅ Submit Quiz';
  }
}

function showResults(data) {
  document.getElementById('quiz-area').classList.add('hidden');
  const rPanel = document.getElementById('quiz-results');
  rPanel.classList.remove('hidden');
  rPanel.scrollIntoView({ behavior: 'smooth' });
  
  const emojis = { 90: '🏆', 75: '🌟', 60: '👍', 50: '📚', 0: '💪' };
  const emoji = Object.entries(emojis).find(([k]) => data.score >= +k)?.[1] || '💪';
  const msgs = { 90: 'Outstanding! You\'re a star student! 🌟', 75: 'Great job! Keep it up!', 60: 'Good work! A bit more practice will help.', 50: 'Not bad! Review the topics and try again.', 0: 'Keep practicing! Every attempt makes you better!' };
  const msg = Object.entries(msgs).find(([k]) => data.score >= +k)?.[1] || 'Keep going!';

  document.getElementById('result-emoji').textContent = emoji;
  document.getElementById('result-score').textContent = `${data.score}%`;
  document.getElementById('result-msg').textContent = msg;
  document.getElementById('correct-count').textContent = data.correct;
  document.getElementById('wrong-count').textContent = data.total - data.correct;
  document.getElementById('total-count').textContent = data.total;

  const details = document.getElementById('result-details');
  details.innerHTML = '<h4 style="font-weight:700;margin-bottom:1rem;color:var(--text-primary)">📋 Detailed Results</h4>';
  (data.results || []).forEach((r, i) => {
    const div = document.createElement('div');
    div.className = `result-detail-item ${r.correct ? 'correct-item' : 'wrong-item'}`;
    div.innerHTML = `<div style="font-weight:600;font-size:0.88rem">${r.correct ? '✅' : '❌'} Question ${i+1}</div><div style="font-size:0.82rem;color:var(--text-muted);margin-top:0.3rem">Correct answer: <strong>${r.correctAnswer}</strong> · ${r.explanation || ''}</div>`;
    details.appendChild(div);
  });
}

function restartQuiz() {
  document.getElementById('quiz-results').classList.add('hidden');
  document.getElementById('quiz-setup').classList.remove('hidden');
  currentQuiz = null; userAnswers = []; quizId = null;
}
