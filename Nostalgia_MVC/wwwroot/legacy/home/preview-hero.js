(function () {
  'use strict';
  var header = document.getElementById('site-header');
  if (header && document.querySelector('.home > .nh')) {
    var syncHeaderHeight = function () {
      document.documentElement.style.setProperty('--home-header-height', header.offsetHeight + 'px');
    };
    syncHeaderHeight();
    if ('ResizeObserver' in window) new ResizeObserver(syncHeaderHeight).observe(header);
    else window.addEventListener('resize', syncHeaderHeight);
  }
  document.querySelectorAll('.nh-video-stage').forEach(function (stage) {
    var video = stage.querySelector('video'), button = stage.querySelector('button');
    var reduced = matchMedia('(prefers-reduced-motion: reduce)');
    function sync() {
      button.textContent = video.paused ? '▶' : 'Ⅱ';
      button.setAttribute('aria-label', video.paused ? 'Play background video' : 'Pause background video');
      button.setAttribute('aria-pressed', String(video.paused));
    }
    var slides = Array.from(stage.querySelectorAll('.nh-hero-slide'));
    var active = 0;
    var typingTimer;
    var words = slides.map(function (slide) {
      var word = slide.querySelector('.nh-hero-word');
      var full = word.textContent.trim();
      word.setAttribute('aria-label', full);
      word.dataset.fullText = full;
      var visible = document.createElement('span');
      visible.setAttribute('aria-hidden', 'true');
      visible.textContent = full;
      word.replaceChildren(visible);
      return { visible: visible, letters: Array.from(full) };
    });
    function typeWord(index) {
      clearInterval(typingTimer);
      if (!words.length) return;
      words.forEach(function (word, i) {
        word.visible.textContent = word.letters.join('');
      });
      if (reduced.matches) return;
      var word = words[index], count = 0;
      word.visible.textContent = '';
      typingTimer = setInterval(function () {
        count += 1;
        word.visible.textContent = word.letters.slice(0, count).join('');
        if (count >= word.letters.length) clearInterval(typingTimer);
      }, 75);
    }
    typeWord(active);
    function syncSlide() {
      if (!slides.length) return;
      var duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;
      var next = reduced.matches ? 0 : Math.min(slides.length - 1, Math.floor((video.currentTime || 0) / duration * slides.length));
      if (next === active) return;
      slides[active].classList.remove('is-active');
      slides[active].setAttribute('aria-hidden', 'true');
      slides[next].classList.add('is-active');
      slides[next].setAttribute('aria-hidden', 'false');
      active = next;
      typeWord(active);
    }
    video.addEventListener('timeupdate', syncSlide);
    video.addEventListener('seeked', syncSlide);
    reduced.addEventListener('change', function () { syncSlide(); typeWord(active); });
    if (reduced.matches) { video.autoplay = false; video.pause(); }
    reduced.addEventListener('change', function () { if (reduced.matches) video.pause(); });
    button.addEventListener('click', function () {
      if (video.paused) video.play().catch(sync); else video.pause();
    });
    video.addEventListener('play', sync);
    video.addEventListener('pause', sync);
    sync();
  });
})();

