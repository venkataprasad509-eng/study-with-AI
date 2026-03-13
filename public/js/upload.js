// ═══════════════════════════════════════════════════
//   Upload Page JavaScript
// ═══════════════════════════════════════════════════

let lastNoteId = null;

// Drag & Drop
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('file-input');
if (dropzone) {
  ['dragenter','dragover'].forEach(e => dropzone.addEventListener(e, ev => { ev.preventDefault(); dropzone.classList.add('drag-over'); }));
  ['dragleave','drop'].forEach(e => dropzone.addEventListener(e, ev => { ev.preventDefault(); dropzone.classList.remove('drag-over'); }));
  dropzone.addEventListener('drop', (e) => {
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  });
}

if (fileInput) {
  fileInput.addEventListener('change', () => {
    if (fileInput.files[0]) handleFileSelect(fileInput.files[0]);
  });
}

function handleFileSelect(file) {
  const preview = document.getElementById('file-preview');
  preview.classList.remove('hidden');
  preview.innerHTML = `
    <div style="display:flex;align-items:center;gap:0.75rem;padding:0.85rem;background:var(--violet-pale);border-radius:var(--radius-sm);border:1px solid rgba(124,58,237,0.25)">
      <span style="font-size:1.5rem">${file.name.endsWith('.pdf') ? '📕' : '📄'}</span>
      <div>
        <div style="font-weight:600;font-size:0.88rem">${file.name}</div>
        <div style="font-size:0.75rem;color:var(--text-muted)">${(file.size/1024).toFixed(1)} KB · ${file.type || 'text'}</div>
      </div>
      <button onclick="clearFile()" style="margin-left:auto;background:none;font-size:1rem">✕</button>
    </div>`;
  const titleInput = document.getElementById('file-title');
  if (!titleInput.value) titleInput.value = file.name.replace(/\.[^.]+$/, '');
}

function clearFile() {
  fileInput.value = '';
  document.getElementById('file-preview').classList.add('hidden');
}

// Word count
const textContent = document.getElementById('text-content');
const wordCount = document.getElementById('word-count');
if (textContent && wordCount) {
  textContent.addEventListener('input', () => {
    const words = textContent.value.trim() ? textContent.value.trim().split(/\s+/).length : 0;
    wordCount.textContent = `${words} word${words !== 1 ? 's' : ''}`;
    wordCount.style.color = words < 50 ? 'var(--warning)' : 'var(--success)';
  });
}

async function uploadFile() {
  const file = fileInput?.files[0];
  const title = document.getElementById('file-title').value.trim();
  const btn = document.getElementById('upload-file-btn');
  if (!file) { showToast('Please select a file first!', 'warning'); return; }
  
  btn.disabled = true;
  btn.innerHTML = '<div class="spinner spinner-sm" style="border-top-color:white"></div> Processing...';
  
  try {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('title', title || file.name);
    formData.append('userId', getCurrentUserId());

    const res = await fetch(`${window.API_BASE}/upload`, { method: 'POST', body: formData });
    
    let data;
    const contentType = res.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      data = await res.json();
    } else {
      const text = await res.text();
      console.error('Non-JSON response:', text);
      throw new Error('Server returned an unexpected format. Please check the console.');
    }

    if (data.success) {
      lastNoteId = data.noteId;
      localStorage.setItem('lastNoteId', data.noteId);
      showAlert(`✅ Notes uploaded successfully! (${data.wordCount} words processed)`, 'success');
      showToast('Notes uploaded! Ready for summarization.', 'success');
      clearFile();
      document.getElementById('file-title').value = '';
      loadNotes();
    } else {
      throw new Error(data.error || 'Upload failed on server');
    }
  } catch (err) {
    showAlert('Upload failed: ' + err.message, 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '📤 Upload & Process';
  }
}

async function uploadText() {
  const content = document.getElementById('text-content').value.trim();
  const title = document.getElementById('text-title').value.trim();
  const btn = document.getElementById('upload-text-btn');
  if (!content || content.length < 20) { showToast('Please enter at least 20 characters of content!', 'warning'); return; }

  btn.disabled = true;
  btn.innerHTML = '<div class="spinner spinner-sm" style="border-top-color:white"></div> Processing...';

  try {
    const res = await fetch(`${window.API_BASE}/upload`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content, title: title || 'My Notes', userId: getCurrentUserId() })
    });
    
    let data;
    const contentType = res.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      data = await res.json();
    } else {
      const text = await res.text();
      console.error('Non-JSON response:', text);
      throw new Error('Server returned an unexpected format. Please check the console.');
    }

    if (data.success) {
      lastNoteId = data.noteId;
      localStorage.setItem('lastNoteId', data.noteId);
      showAlert(`✅ Notes processed! (${data.wordCount} words)`, 'success');
      showToast('Notes saved! Click Summarize to get AI analysis.', 'success');
      document.getElementById('text-content').value = '';
      document.getElementById('text-title').value = '';
      wordCount.textContent = '0 words';
      loadNotes();
    } else throw new Error(data.error || 'Processing failed on server');
  } catch(err) {
    showAlert('Error: ' + err.message, 'danger');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '✨ Process Notes';
  }
}

async function loadNotes() {
  const list = document.getElementById('notes-list');
  if (!list) return;
  const userId = getCurrentUserId();
  try {
    const res = await fetch(`${window.API_BASE}/notes?userId=${userId}`);
    const data = await res.json();
    if (data.success && data.notes.length > 0) {
      list.innerHTML = data.notes.map(n => `
        <div class="note-item">
          <div class="note-info">
            <div class="note-icon">📝</div>
            <div>
              <div class="note-title">${n.title || 'Untitled Note'}</div>
              <div class="note-meta">📝 ${n.wordCount || 0} words · ${n.fileName || 'text'}</div>
            </div>
          </div>
          <div class="note-actions">
            <button onclick="goSummarize('${n.id}')" class="btn btn-outline-violet btn-sm">✨ Summarize</button>
            <button onclick="goQuiz('${n.id}')" class="btn btn-ghost btn-sm">🧠 Quiz</button>
          </div>
        </div>`).join('');
    } else {
      list.innerHTML = '<div class="text-center text-muted" style="padding:2rem;font-size:0.88rem">📭 No notes yet. Upload your first note above!</div>';
    }
  } catch(e) {
    list.innerHTML = '<div class="text-center text-muted" style="padding:2rem">Could not load notes (backend may not be running yet)</div>';
  }
}

function goSummarize(noteId) {
  localStorage.setItem('lastNoteId', noteId);
  window.location.href = 'summary.html';
}
function goQuiz(noteId) {
  localStorage.setItem('lastNoteId', noteId);
  window.location.href = 'quiz.html';
}

function showAlert(msg, type) {
  let area = document.getElementById('alert-area');
  if (!area) area = document.body;
  const existing = document.querySelector('.page-alert');
  if (existing) existing.remove();
  const el = document.createElement('div');
  el.className = `alert alert-${type} page-alert`;
  el.innerHTML = msg;
  area.parentNode.insertBefore(el, area.nextSibling);
  setTimeout(() => el.remove(), 5000);
}

document.addEventListener('DOMContentLoaded', loadNotes);
