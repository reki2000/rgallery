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

// On phones a tap anywhere on a project opens a panel with its full text and screenshots.
const panel = document.querySelector('.panel');
const usesPanel = () => phone.matches && typeof panel?.showModal === 'function';
const projectTitle = project => project.querySelector('h2').firstElementChild?.firstChild.textContent.trim() || project.querySelector('h2').textContent.trim();
const enlargeLabels = new Map(shots.map(shot => [shot, shot.getAttribute('aria-label')]));
function labelLinks() {
  for (const shot of shots) {
    shot.setAttribute('aria-label', usesPanel() ? `${projectTitle(shot.closest('.project'))}: ${shot.dataset.caption}` : enlargeLabels.get(shot));
  }
  for (const link of document.querySelectorAll('.project .title-link, .project .preview-shot')) {
    if (usesPanel()) link.setAttribute('aria-haspopup', 'dialog');
    else link.removeAttribute('aria-haspopup');
  }
}
labelLinks();
phone.addEventListener('change', labelLinks);

function makeDots(count) {
  const dots = document.createElement('div');
  dots.className = 'carousel-dots';
  dots.setAttribute('aria-hidden', 'true');
  dots.append(...Array.from({ length: count }, () => document.createElement('i')));
  return dots;
}
const slidePosition = strip => Math.round(strip.scrollLeft / (strip.clientWidth || 1));
function markDots(dots, strip) {
  [...dots.children].forEach((dot, index) => dot.classList.toggle('on', index === slidePosition(strip)));
}

if (typeof panel?.showModal === 'function') {
  const holder = panel.querySelector('.panel-shots');
  const siteLink = panel.querySelector('.panel-open');
  function fill(project, index) {
    const url = project.querySelector('.title-link')?.href;
    const title = project.querySelector('h2').cloneNode(true);
    title.querySelector('a')?.removeAttribute('aria-haspopup');
    panel.querySelector('h2').replaceChildren(...title.childNodes);
    panel.querySelector('.panel-tags').replaceChildren(...[...project.querySelectorAll('.tag')].map(tag => tag.cloneNode(true)));
    panel.querySelector('.panel-body').replaceChildren(...[...project.querySelector('.project-body').children].map(part => part.cloneNode(true)));
    siteLink.hidden = !url;
    if (url) siteLink.href = url;

    const strip = document.createElement('div');
    strip.className = 'panel-strip';
    strip.append(...[...project.querySelectorAll('.preview-shot')].map(shot => {
      // A tap on a screenshot goes to the site, like the title and the button.
      const slide = document.createElement(url ? 'a' : 'div');
      if (url) Object.assign(slide, { href: url, target: '_blank', rel: 'noopener noreferrer' });
      const image = shot.querySelector('img').cloneNode();
      slide.append(image);
      return slide;
    }));
    const count = strip.children.length;
    holder.replaceChildren(strip);
    holder.hidden = !count;
    panel.showModal();
    panel.querySelector('.panel-scroll').scrollTop = 0;
    strip.scrollLeft = index * strip.clientWidth;
    if (count > 1) {
      const dots = makeDots(count);
      holder.append(dots);
      strip.addEventListener('scroll', () => markDots(dots, strip), { passive: true });
      markDots(dots, strip);
    }
  }
  // An entry in the history lets the back button or gesture close the panel.
  if (history.state?.panel) history.replaceState(null, '');
  document.querySelectorAll('.project').forEach(project => project.addEventListener('click', event => {
    if (!usesPanel() || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    event.stopPropagation();
    const slides = [...project.querySelectorAll('.preview-shot')];
    fill(project, Math.max(0, slides.indexOf(event.target.closest('.preview-shot'))));
    history.pushState({ panel: project.id }, '');
  }, true));
  addEventListener('popstate', () => {
    const project = history.state?.panel && document.getElementById(history.state.panel);
    if (project && !panel.open) fill(project, 0);
    else if (!project && panel.open) panel.close();
  });
  panel.addEventListener('close', () => { if (history.state?.panel) history.back(); });
  panel.querySelector('.close-panel').addEventListener('click', () => panel.close());
  panel.addEventListener('click', event => { if (event.target === panel) panel.close(); });
}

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
  if (playing.length && phone.matches && !reducedMotion.matches && !document.hidden && !dialog?.open && !panel?.open) {
    const strip = playing.shift();
    playing.push(strip);
    await strip.advance();
  }
  schedule();
}
document.querySelectorAll('.project-preview').forEach(element => {
  const slides = [...element.querySelectorAll('.preview-shot')];
  if (slides.length < 2 || !('IntersectionObserver' in window)) return;
  const dots = makeDots(slides.length);
  element.after(dots);

  let step = 1;
  let touching = false;
  let stopped = false;
  const strip = {
    async advance() {
      // Go back and forth rather than rewinding past every slide.
      const current = slidePosition(element);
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
  element.addEventListener('scroll', () => { if (touching) stop(); markDots(dots, element); }, { passive: true });
  new IntersectionObserver(entries => {
    const idle = !playing.length;
    leave(strip);
    if (entries.at(-1).isIntersecting && !stopped) playing.push(strip);
    if (idle) schedule();
  }, { threshold: .6 }).observe(element);
  markDots(dots, element);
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
