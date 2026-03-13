// ═══════════════════════════════════════════════════
//   Landing Page JavaScript
// ═══════════════════════════════════════════════════

// Navbar scroll effect
window.addEventListener('scroll', () => {
  const nav = document.getElementById('navbar');
  if (nav) nav.classList.toggle('scrolled', window.scrollY > 20);
});

// Smooth scroll for anchor links
document.querySelectorAll('a[href^="#"]').forEach(a => {
  a.addEventListener('click', e => {
    const id = a.getAttribute('href').slice(1);
    const target = document.getElementById(id);
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
});

// Active nav link on scroll
const sections = ['home', 'features', 'how-it-works'];
window.addEventListener('scroll', () => {
  const scrollPos = window.scrollY + 100;
  sections.forEach(id => {
    const el = document.getElementById(id);
    const link = document.querySelector(`.nav-links a[href="#${id}"]`);
    if (el && link) {
      const top = el.offsetTop;
      const bottom = top + el.offsetHeight;
      link.classList.toggle('active', scrollPos >= top && scrollPos < bottom);
    }
  });
});

// Mobile menu toggle
window.toggleMobile = function() {
  const menu = document.getElementById('mobile-menu');
  if (menu) {
    const isOpen = menu.style.display === 'flex';
    menu.style.display = isOpen ? 'none' : 'flex';
  }
};

// Intersection Observer for animations
const observer = new IntersectionObserver((entries) => {
  entries.forEach(e => {
    if (e.isIntersecting) {
      e.target.style.opacity = '1';
      e.target.style.transform = 'translateY(0)';
    }
  });
}, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

document.querySelectorAll('.feature-card, .step-card, .benefit-item').forEach(el => {
  el.style.opacity = '0';
  el.style.transform = 'translateY(30px)';
  el.style.transition = 'opacity 0.6s ease, transform 0.6s ease';
  observer.observe(el);
});

// Animate stats on hero
function animateHeroStats() {
  const stats = [
    { id: 'stat-10k', target: 10000, suffix: 'K+', divisor: 1000 },
    { id: 'stat-50k', target: 50000, suffix: 'K+', divisor: 1000 }
  ];
}

// Check auth state and update buttons
window.onAuthReady = function(user) {
  if (user) {
    const loginBtn = document.getElementById('btn-login');
    const registerBtn = document.getElementById('btn-register');
    if (loginBtn) { loginBtn.textContent = '📊 Dashboard'; loginBtn.href = 'dashboard.html'; }
    if (registerBtn) { registerBtn.textContent = '👤 ' + (user.displayName || user.email?.split('@')[0] || 'Account'); registerBtn.href = 'dashboard.html'; }
  }
};

console.log('🎓 StudyAI Landing Page loaded!');
