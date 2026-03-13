// ═══════════════════════════════════════════════════
//   Summary Page JavaScript
// ═══════════════════════════════════════════════════

let currentSummary = '';

document.addEventListener('DOMContentLoaded', async () => {
  await loadNotesList();
  const saved = localStorage.getItem('lastNoteId');
  if (saved) {
    const sel = document.getElementById('note-select');
    if (sel) { sel.value = saved; }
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
      data.notes.forEach(n => {
        sel.innerHTML += `<option value="${n.id}">${n.title} (${n.wordCount || 0} words)</option>`;
      });
    }
  } catch(e) { console.log('Could not load notes:', e.message); }
}

async function loadNoteContent() {
  const noteId = document.getElementById('note-select').value;
  if (!noteId) return;
  localStorage.setItem('lastNoteId', noteId);
}

async function generateSummary() {
  const noteId = document.getElementById('note-select').value;
  const text = document.getElementById('text-input').value.trim();
  const btn = document.getElementById('summarize-btn');

  if (!noteId && !text) {
    showToast('Please select a note or enter text to summarize!', 'warning');
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<div class="spinner spinner-sm" style="border-top-color:white"></div> Generating AI Summary...';
  document.getElementById('summary-output').classList.add('hidden');

  try {
    const body = { userId: getCurrentUserId() };
    if (noteId) body.noteId = noteId;
    if (text) body.text = text;

    const res = await fetch(`${window.API_BASE}/summarize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json();

    if (data.success) {
      displaySummary(data);
      showToast('Summary generated successfully!', 'success');
    } else throw new Error(data.error);
  } catch (err) {
    showToast('Error generating summary: ' + err.message, 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '✨ Generate AI Summary';
  }
}

function displaySummary(data) {
  currentSummary = data.summary;
  document.getElementById('summary-text').textContent = data.summary;
  document.getElementById('word-badge').textContent = `${data.wordCount || 0} words`;
  document.getElementById('time-badge').textContent = data.readingTime || '1 min read';
  
  const kpContainer = document.getElementById('key-points');
  kpContainer.innerHTML = '';
  (data.keyPoints || []).forEach(pt => {
    const div = document.createElement('div');
    div.style.cssText = 'padding:0.5rem 0.75rem;background:var(--violet-pale);border-radius:var(--radius-sm);font-size:0.85rem;color:var(--text-secondary);line-height:1.6;border-left:3px solid var(--violet-primary)';
    div.textContent = pt;
    kpContainer.appendChild(div);
  });

  const topicsContainer = document.getElementById('topics-container');
  topicsContainer.innerHTML = '';
  (data.topics || []).forEach(topic => {
    const span = document.createElement('span');
    span.className = 'badge badge-violet';
    span.textContent = '🏷️ ' + topic;
    topicsContainer.appendChild(span);
  });

  document.getElementById('summary-output').classList.remove('hidden');
  document.getElementById('summary-output').scrollIntoView({ behavior: 'smooth' });
}

function copySummary() {
  if (!currentSummary) { showToast('No summary to copy!', 'warning'); return; }
  navigator.clipboard.writeText(currentSummary).then(() => {
    showToast('Summary copied to clipboard!', 'success');
  });
}
