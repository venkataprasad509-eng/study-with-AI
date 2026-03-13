// ═══════════════════════════════════════════════════
//   Firebase Client Configuration (Compat SDK)
//   Loaded via CDN script tags in HTML
// ═══════════════════════════════════════════════════

// This file is loaded AFTER the Firebase compat CDN scripts
// CDN scripts added in each HTML page via:
// <script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js"></script>
// <script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js"></script>
// <script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js"></script>

const firebaseConfig = {
  apiKey: "AIzaSyD0uEzCkLVoMewHu5kFcaow8v-gliIA4U0",
  authDomain: "learning-platform-d6fc2.firebaseapp.com",
  projectId: "learning-platform-d6fc2",
  storageBucket: "learning-platform-d6fc2.firebasestorage.app",
  messagingSenderId: "475959030734",
  appId: "1:475959030734:web:85d00c23bad17f902cf19f",
  measurementId: "G-ZZV1V6Q6E7"
};

// Initialize Firebase (compat version)
if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

window.firebaseApp = firebase.app();
window.firebaseAuth = firebase.auth();
window.firebaseDb = firebase.firestore();
window.firebaseRtdb = firebase.database();
window.firebaseAnalytics = firebase.analytics();

// Auth state listener
firebase.auth().onAuthStateChanged((user) => {
  window.currentUser = user;
  if (user) {
    window.userId = user.uid;
    localStorage.setItem('userId', user.uid);
    localStorage.setItem('userEmail', user.email);
  } else {
    window.userId = localStorage.getItem('userId') || 'anonymous';
  }
  if (window.onAuthReady) window.onAuthReady(user);
});

console.log(`✅ Firebase initialized (project: ${firebaseConfig.projectId})`);
