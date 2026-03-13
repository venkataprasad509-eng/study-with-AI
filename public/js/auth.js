// ═══════════════════════════════════════════════════
//   Auth Module
// ═══════════════════════════════════════════════════

window.registerUser = async (name, email, password) => {
  await new Promise(r => { if (window.firebaseAuth) r(); else setTimeout(r, 800); });
  const cred = await window.firebaseAuth.createUserWithEmailAndPassword(email, password);
  localStorage.setItem('userName', name);
  localStorage.setItem('userEmail', email);
  localStorage.setItem('userId', cred.user.uid);
  
  // Sync with backend
  try {
    await fetch(`${window.API_BASE}/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uid: cred.user.uid, email, name })
    });
  } catch(e) { console.error('Backend sync failed:', e); }

  return cred.user;
};

window.loginUser = async (email, password) => {
  await new Promise(r => { if (window.firebaseAuth) r(); else setTimeout(r, 800); });
  const cred = await window.firebaseAuth.signInWithEmailAndPassword(email, password);
  localStorage.setItem('userEmail', email);
  localStorage.setItem('userId', cred.user.uid);
  return cred.user;
};

window.logoutUser = async () => {
  try {
    await window.firebaseAuth.signOut();
  } catch(e) {}
  localStorage.removeItem('userId');
  localStorage.removeItem('userName');
  localStorage.removeItem('userEmail');
  localStorage.removeItem('guestMode');
  window.location.href = 'index.html';
};

window.getCurrentUserId = () => {
  if (window.currentUser) return window.currentUser.uid;
  return localStorage.getItem('userId') || 'anonymous';
};

window.getCurrentUserName = () => {
  if (window.currentUser?.displayName) return window.currentUser.displayName;
  return localStorage.getItem('userName') || 'Student';
};

window.getFirebaseError = (code) => {
  const errors = {
    'auth/user-not-found': 'No account found with this email. Please register first.',
    'auth/wrong-password': 'Incorrect password. Please try again.',
    'auth/email-already-in-use': 'This email is already registered. Try logging in.',
    'auth/invalid-email': 'Please enter a valid email address.',
    'auth/weak-password': 'Password should be at least 6 characters.',
    'auth/network-request-failed': 'Network error. Please check your connection.',
    'auth/too-many-requests': 'Too many attempts. Please try again later.',
    'auth/invalid-credential': 'Invalid credentials. Please check email and password.',
  };
  return errors[code] || 'An error occurred. Please try again.';
};

// Update nav based on auth state
function updateNav() {
  const userId = getCurrentUserId();
  const navActions = document.getElementById('nav-actions');
  const logoutBtn = document.getElementById('logout-btn');
  const loginLink = document.getElementById('login-link');
  const userAvatar = document.getElementById('user-avatar');
  
  if (userId && userId !== 'anonymous' && !userId.startsWith('guest-') && !window.location.pathname.includes('login') && !window.location.pathname.includes('register')) {
    if (logoutBtn) logoutBtn.style.display = 'inline-flex';
    if (loginLink) loginLink.style.display = 'none';
    if (userAvatar) {
      userAvatar.style.display = 'flex';
      const name = getCurrentUserName();
      userAvatar.textContent = name.charAt(0).toUpperCase();
    }
  }
  const sidebarName = document.getElementById('sidebar-name');
  const sidebarEmail = document.getElementById('sidebar-email');
  const sidebarAvatar = document.getElementById('sidebar-avatar');
  if (sidebarName) sidebarName.textContent = getCurrentUserName();
  if (sidebarEmail) sidebarEmail.textContent = localStorage.getItem('userEmail') || (window.currentUser?.email || 'Guest Mode');
  if (sidebarAvatar) sidebarAvatar.textContent = getCurrentUserName().charAt(0).toUpperCase();
}

// Toast Notification System
window.showToast = (message, type = 'info') => {
  const icons = { success: '✅', danger: '❌', warning: '⚠️', info: '💡' };
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `<span class="toast-icon">${icons[type]}</span><span class="toast-message">${message}</span><span class="toast-close" onclick="this.parentElement.remove()">✕</span>`;
  container.appendChild(toast);
  setTimeout(() => { if (toast.parentElement) toast.remove(); }, 4500);
};

// Initialize nav on page load
document.addEventListener('DOMContentLoaded', () => {
  updateNav();
  // Navbar scroll effect
  window.addEventListener('scroll', () => {
    const navbar = document.getElementById('navbar');
    if (navbar) {
      navbar.classList.toggle('scrolled', window.scrollY > 20);
    }
  });
});
