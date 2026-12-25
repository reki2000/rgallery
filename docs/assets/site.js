// Progressive enhancement: every project, locale and category works without JS.
const list = document.querySelector('.project-list');
if (list) {
  const search = document.querySelector('#search');
  const clear = document.querySelector('.clear-search');
  const rows = [...list.querySelectorAll('.project')];
  document.querySelector('.search').hidden = false;
  function update() {
    const query = search.value.trim().toLocaleLowerCase();
    let count = 0;
    for (const row of rows) {
      row.hidden = !row.dataset.search.includes(query);
      if (!row.hidden) count++;
    }
    document.querySelector('.result-count').textContent = `${count} ${list.dataset.works}`;
    document.querySelector('.empty-state').hidden = count > 0;
    clear.hidden = !search.value;
  }
  search.addEventListener('input', update);
  clear.addEventListener('click', () => { search.value = ''; update(); search.focus(); });
}

const phone = matchMedia('(max-width: 640px)');
const shots = [...document.querySelectorAll('.screenshot-link')];
const dialog = document.querySelector('.lightbox');

// On phones a tap on a screenshot opens the project instead of the lightbox.
const projectLink = shot => phone.matches ? shot.closest('.project').querySelector('.title-link') : null;
const enlargeLabels = new Map(shots.map(shot => [shot, shot.getAttribute('aria-label')]));
function labelShots() {
  for (const shot of shots) {
    const link = projectLink(shot);
    shot.setAttribute('aria-label', link ? `${link.firstChild.textContent.trim()}: ${shot.dataset.caption}` : enlargeLabels.get(shot));
  }
}
labelShots();
phone.addEventListener('change', labelShots);
shots.forEach(shot => shot.addEventListener('click', event => {
  const link = projectLink(shot);
  if (!link) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  link.click();
}));

if (dialog && typeof dialog.showModal === 'function' && shots.length) {
  let current = 0;
  let gallery = [];
  let trigger;
  function show(index) {
    current = (index + gallery.length) % gallery.length;
    const shot = gallery[current];
    const image = dialog.querySelector('img');
    image.src = shot.href;
    image.alt = shot.dataset.caption;
    dialog.querySelector('.lightbox-caption').textContent = shot.dataset.caption;
    dialog.querySelector('.lightbox-count').textContent = `${current + 1} / ${gallery.length}`;
    dialog.querySelector('.previous-shot').hidden = gallery.length < 2;
    dialog.querySelector('.next-shot').hidden = gallery.length < 2;
  }
  shots.forEach(shot => shot.addEventListener('click', event => {
    event.preventDefault();
    trigger = shot;
    gallery = shots.filter(item => item.dataset.gallery === shot.dataset.gallery);
    show(gallery.indexOf(shot));
    dialog.showModal();
  }));
  dialog.querySelector('.close-lightbox').addEventListener('click', () => dialog.close());
  dialog.querySelector('.previous-shot').addEventListener('click', () => show(current - 1));
  dialog.querySelector('.next-shot').addEventListener('click', () => show(current + 1));
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); show(current - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); show(current + 1); }
  });
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => trigger?.focus());
}

// Phones clamp each summary to two lines; the button or a tap on the text opens the rest.
document.querySelectorAll('.project').forEach(project => {
  const text = project.querySelector('.project-body > p');
  const button = project.querySelector('.more');
  const labels = [button.textContent, button.dataset.less];
  const extras = project.querySelector('.project-note, .repository-link');
  function toggle() {
    const open = project.classList.toggle('expanded');
    button.setAttribute('aria-expanded', open);
    button.textContent = labels[Number(open)];
  }
  button.addEventListener('click', toggle);
  text.addEventListener('click', () => {
    if (phone.matches && !button.hidden && getSelection().isCollapsed) toggle();
  });
  function measure() {
    if (!project.classList.contains('expanded')) button.hidden = !extras && text.scrollHeight <= text.clientHeight + 1;
  }
  measure();
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(text);
});

// Phones: the stylesheet turns each preview into a swipeable strip. Several are on screen
// at once, so those in view take turns and only one moves at a time.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const playing = []; // Strips in view, next to move first.
let turn;
function schedule() {
  clearTimeout(turn);
  if (playing.length) turn = setTimeout(takeTurn, Math.max(1500, 3500 / playing.length));
}
function leave(strip) {
  if (playing.includes(strip)) playing.splice(playing.indexOf(strip), 1);
}
async function takeTurn() {
  if (playing.length && phone.matches && !reducedMotion.matches && !document.hidden && !dialog?.open) {
    const strip = playing.shift();
    playing.push(strip);
    await strip.advance();
  }
  schedule();
}
document.querySelectorAll('.project-preview').forEach(element => {
  const slides = [...element.querySelectorAll('.preview-shot')];
  if (slides.length < 2 || !('IntersectionObserver' in window)) return;
  const dots = document.createElement('div');
  dots.className = 'carousel-dots';
  dots.setAttribute('aria-hidden', 'true');
  dots.append(...slides.map(() => document.createElement('i')));
  element.after(dots);

  let step = 1;
  let touching = false;
  let stopped = false;
  const position = () => Math.round(element.scrollLeft / (element.clientWidth || 1));
  function mark() {
    [...dots.children].forEach((dot, index) => dot.classList.toggle('on', index === position()));
  }
  const strip = {
    async advance() {
      // Go back and forth rather than rewinding past every slide.
      const current = position();
      if (current >= slides.length - 1) step = -1;
      if (current <= 0) step = 1;
      const next = current + step;
      const image = slides[next].querySelector('img');
      if (image) {
        image.loading = 'eager';
        // A slow image must not hold up the other strips; it gets its next turn.
        const ready = await Promise.race([
          image.decode().then(() => true, () => true),
          new Promise(resolve => setTimeout(resolve, 1500, false)),
        ]);
        if (!ready) return;
      }
      if (!touching && playing.includes(strip)) element.scrollTo({ left: next * element.clientWidth, behavior: 'smooth' });
    },
  };
  // Once someone swipes or focuses a strip, it is theirs: stop moving it.
  function stop() { stopped = true; leave(strip); }
  element.addEventListener('touchstart', () => { touching = true; }, { passive: true });
  for (const type of ['touchend', 'touchcancel']) element.addEventListener(type, () => { touching = false; });
  element.addEventListener('wheel', event => { if (event.deltaX) stop(); }, { passive: true });
  element.addEventListener('focusin', stop);
  element.addEventListener('scroll', () => { if (touching) stop(); mark(); }, { passive: true });
  new IntersectionObserver(entries => {
    const idle = !playing.length;
    leave(strip);
    if (entries.at(-1).isIntersecting && !stopped) playing.push(strip);
    if (idle) schedule();
  }, { threshold: .6 }).observe(element);
  mark();
});

// Failed remote captures remain explicit, rather than showing a broken image.
document.querySelectorAll('img').forEach(image => {
  function missing() {
    const fallback = document.createElement('div');
    fallback.className = 'missing-cover';
    const title = document.createElement('span');
    title.textContent = image.alt;
    const message = document.createElement('span');
    message.textContent = document.documentElement.lang === 'ja' ? '画像を読み込めませんでした' : 'Image could not be loaded';
    fallback.append(title, message);
    image.replaceWith(fallback);
  }
  // The dialog image has no src until a screenshot is opened.
  if (!image.closest('dialog')) {
    image.addEventListener('error', missing, { once: true });
    if (image.complete && image.getAttribute('src') && !image.naturalWidth) missing();
  }
});
