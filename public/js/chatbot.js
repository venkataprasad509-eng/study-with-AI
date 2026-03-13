// ═══════════════════════════════════════════════════
//   Chatbot Page JavaScript
// ═══════════════════════════════════════════════════

document.addEventListener('DOMContentLoaded', async () => {
  await loadContextNotes();
  // Restore saved context note
  const savedNote = localStorage.getItem('lastNoteId');
  if (savedNote) {
    const sel = document.getElementById('context-note');
    if (sel) sel.value = savedNote;
  }
});

async function loadContextNotes() {
  const sel = document.getElementById('context-note');
  if (!sel) return;
  try {
    const res = await fetch(`${window.API_BASE}/notes?userId=${getCurrentUserId()}`);
    const data = await res.json();
    if (data.success) {
      sel.innerHTML = '<option value="">No note selected (general Q&A)</option>';
      data.notes.forEach(n => { sel.innerHTML += `<option value="${n.id}">${n.title}</option>`; });
    }
  } catch(e) {}
}

async function sendMessage() {
  const input = document.getElementById('chat-input');
  const msg = input.value.trim();
  if (!msg) return;
  const noteId = document.getElementById('context-note')?.value;
  input.value = '';
  input.style.height = 'auto';

  appendMessage(msg, 'user');
  const typingEl = appendTyping();
  document.getElementById('send-btn').disabled = true;

  try {
    const res = await fetch(`${window.API_BASE}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: msg, userId: getCurrentUserId(), noteId: noteId || undefined })
    });
    const data = await res.json();
    typingEl.remove();
    if (data.success) {
      appendMessage(data.answer, 'ai', data.source);
    } else throw new Error(data.error);
  } catch (err) {
    typingEl.remove();
    appendMessage('Sorry, I encountered an issue. Please make sure the server is running and try again!', 'ai');
  } finally {
    document.getElementById('send-btn').disabled = false;
    input.focus();
  }
}

function appendMessage(text, sender, source) {
  const chatWindow = document.getElementById('chat-window');
  const isAI = sender === 'ai';
  const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  
  const row = document.createElement('div');
  row.className = `msg-row ${isAI ? 'ai-row' : 'user-row'}`;
  
  const sourceTag = (isAI && source) ? `<span class="source-badge ${source === 'notes' ? 'source-notes' : 'source-ai'}">${source === 'notes' ? '📚 From your notes' : '🤖 AI response'}</span>` : '';
  
  row.innerHTML = `
    <div class="msg-avatar ${isAI ? '' : 'user-avatar'}">${isAI ? '🤖' : '👤'}</div>
    <div>
      <div class="msg-bubble ${isAI ? 'ai-bubble' : 'user-bubble'}">${text.replace(/\n/g, '<br/>')}</div>
      ${sourceTag}
      <div class="msg-time">${now}</div>
    </div>`;
  chatWindow.appendChild(row);
  chatWindow.scrollTop = chatWindow.scrollHeight;
  return row;
}

function appendTyping() {
  const chatWindow = document.getElementById('chat-window');
  const row = document.createElement('div');
  row.className = 'msg-row ai-row';
  row.innerHTML = `
    <div class="msg-avatar">🤖</div>
    <div class="msg-bubble ai-bubble">
      <div class="typing-indicator">
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
      </div>
    </div>`;
  chatWindow.appendChild(row);
  chatWindow.scrollTop = chatWindow.scrollHeight;
  return row;
}

function handleChatKey(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
}

function autoResize(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 130) + 'px';
}

function askQuick(btn) {
  const input = document.getElementById('chat-input');
  input.value = btn.textContent.trim();
  sendMessage();
}
