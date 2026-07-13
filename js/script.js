/* ==========================================================================
   Gurukrupa Furniture & Hardware — Site Script (vanilla JS, no dependencies)
   ========================================================================== */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    initHeaderScroll();
    initMobileNav();
    initScrollReveal();
    initBackToTop();
    initFaq();
    initGalleryFilter();
    initLightbox();
    initContactForm();
    setCurrentYear();
  });

  /* ---------- Sticky header shadow on scroll ---------- */
  function initHeaderScroll() {
    var header = document.querySelector('.site-header');
    if (!header) return;
    function onScroll() {
      if (window.scrollY > 8) header.classList.add('scrolled');
      else header.classList.remove('scrolled');
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- Mobile nav toggle ---------- */
  function initMobileNav() {
    var toggle = document.querySelector('.nav-toggle');
    var nav = document.querySelector('.main-nav');
    if (!toggle || !nav) return;

    function openMenu() {
      nav.classList.add('open');
      toggle.classList.add('is-active');
      toggle.setAttribute('aria-expanded', 'true');
      toggle.setAttribute('aria-label', 'मेनू बंद करा');
    }

    function closeMenu() {
      nav.classList.remove('open');
      toggle.classList.remove('is-active');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-label', 'मेनू उघडा');
    }

    function toggleMenu() {
      if (nav.classList.contains('open')) {
        closeMenu();
      } else {
        openMenu();
      }
    }

    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleMenu();
    });

    document.addEventListener('click', function (e) {
      if (nav.classList.contains('open') && !nav.contains(e.target) && !toggle.contains(e.target)) {
        closeMenu();
      }
    });

    document.addEventListener('scroll', function () {
      if (nav.classList.contains('open')) {
        closeMenu();
      }
    }, { passive: true });

    nav.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', closeMenu);
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('open')) {
        closeMenu();
        toggle.focus();
      }
    });
  }

  /* ---------- Scroll reveal effects ---------- */
  function initScrollReveal() {
    var items = document.querySelectorAll('.reveal');
    if (!items.length) return;
    if (!('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.15 });
    items.forEach(function (el) { observer.observe(el); });
  }

  /* ---------- Back to top button ---------- */
  function initBackToTop() {
    var btn = document.querySelector('.back-to-top');
    if (!btn) return;
    function onScroll() {
      if (window.scrollY > 100) btn.classList.add('show');
      else btn.classList.remove('show');
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    btn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ---------- FAQ accordion ---------- */
  function initFaq() {
    var items = document.querySelectorAll('.faq-item');
    items.forEach(function (item) {
      var q = item.querySelector('.faq-q');
      var a = item.querySelector('.faq-a');
      if (!q || !a) return;
      q.addEventListener('click', function () {
        var isOpen = item.classList.contains('open');
        items.forEach(function (other) {
          other.classList.remove('open');
          var otherA = other.querySelector('.faq-a');
          if (otherA) otherA.style.maxHeight = null;
          var otherQ = other.querySelector('.faq-q');
          if (otherQ) otherQ.setAttribute('aria-expanded', 'false');
        });
        if (!isOpen) {
          item.classList.add('open');
          a.style.maxHeight = a.scrollHeight + 'px';
          q.setAttribute('aria-expanded', 'true');
        }
      });
    });
  }

  /* ---------- Gallery category filter ---------- */
  function initGalleryFilter() {
    var filters = document.querySelectorAll('.filter-btn');
    var items = document.querySelectorAll('.gallery-item');
    if (!filters.length || !items.length) return;
    filters.forEach(function (btn) {
      if (btn.dataset.filterBound) return;
      btn.dataset.filterBound = 'true';
      btn.addEventListener('click', function () {
        filters.forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        var cat = btn.getAttribute('data-filter');
        
        // Query items dynamically here instead of relying on cached items array
        var currentItems = document.querySelectorAll('.gallery-item');
        currentItems.forEach(function (item) {
          var match = cat === 'all' || item.getAttribute('data-category') === cat;
          item.hidden = !match;
        });
      });
    });
  }

  /* ---------- Lightbox for gallery images ---------- */
  function initLightbox() {
    var lightbox = document.querySelector('.lightbox');
    if (!lightbox) return;
    var imgEl = lightbox.querySelector('img');
    var closeBtn = lightbox.querySelector('.lightbox-close');
    var prevBtn = lightbox.querySelector('.lightbox-nav.prev');
    var nextBtn = lightbox.querySelector('.lightbox-nav.next');
    var triggers = Array.prototype.slice.call(document.querySelectorAll('.gallery-item img'));
    var currentIndex = 0;

    function visibleTriggers() {
      return triggers.filter(function (img) {
        var item = img.closest('.gallery-item');
        return item && !item.hidden;
      });
    }

    function open(index) {
      var list = visibleTriggers();
      if (!list.length) return;
      currentIndex = index;
      imgEl.src = list[currentIndex].src;
      imgEl.alt = list[currentIndex].alt || '';
      lightbox.classList.add('open');
      lightbox.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    }
    function close() {
      lightbox.classList.remove('open');
      lightbox.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }
    function step(dir) {
      var list = visibleTriggers();
      if (!list.length) return;
      currentIndex = (currentIndex + dir + list.length) % list.length;
      imgEl.src = list[currentIndex].src;
      imgEl.alt = list[currentIndex].alt || '';
    }

    triggers.forEach(function (img) {
      img.addEventListener('click', function () {
        var list = visibleTriggers();
        var idx = list.indexOf(img);
        open(idx < 0 ? 0 : idx);
      });
    });
    if (closeBtn) closeBtn.addEventListener('click', close);
    if (prevBtn) prevBtn.addEventListener('click', function () { step(-1); });
    if (nextBtn) nextBtn.addEventListener('click', function () { step(1); });
    lightbox.addEventListener('click', function (e) {
      if (e.target === lightbox) close();
    });
    document.addEventListener('keydown', function (e) {
      if (!lightbox.classList.contains('open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    });
  }

  /* ---------- Contact form (client-side only, no backend) ---------- */
  function initContactForm() {
    var form = document.querySelector('#contact-form');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = form.querySelector('#name');
      var phone = form.querySelector('#phone');
      var message = form.querySelector('#message');
      var status = form.querySelector('.form-status');

      if (!name.value.trim() || !phone.value.trim() || !message.value.trim()) {
        if (status) {
          status.textContent = 'कृपया सर्व आवश्यक माहिती भरा.';
          status.style.color = '#b23b3b';
        }
        return;
      }

      var text = 'नमस्कार Gurukrupa Furniture, माझे नाव ' + name.value.trim() +
        ' आहे. फोन: ' + phone.value.trim() + '. संदेश: ' + message.value.trim();
      var waLink = 'https://wa.me/919764486957?text=' + encodeURIComponent(text);

      if (status) {
        status.textContent = 'धन्यवाद! तुमचा संदेश WhatsApp वर पाठवला जात आहे...';
        status.style.color = '#25923d';
      }
      window.open(waLink, '_blank');
      form.reset();
    });
  }

  /* ---------- Footer year ---------- */
  function setCurrentYear() {
    var el = document.querySelector('#current-year');
    if (el) el.textContent = new Date().getFullYear();
  }  // Expose specific initializers for dynamic content
  window.initGalleryFilter = initGalleryFilter;
  window.initLightbox = initLightbox;
  window.initScrollReveal = initScrollReveal;

})();
