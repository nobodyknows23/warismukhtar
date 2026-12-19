const header = document.querySelector('header');
const toggle = document.querySelector('.hamburger');
const menu = document.querySelector('.nav-menu');
const links = [...menu.querySelectorAll('a')];
const sections = links.map(link => document.getElementById(link.hash.slice(1)));
const compact = matchMedia('(max-width: 68rem)');

function setMenu(open) {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.classList.toggle('active', open);
    menu.classList.toggle('active', open);
}

toggle.addEventListener('click', () => setMenu(!menu.classList.contains('active')));
document.addEventListener('click', event => {
    if (!toggle.contains(event.target)) setMenu(false);
});
document.addEventListener('focusin', event => {
    if (!header.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', event => {
    if (!menu.classList.contains('active')) return;
    if (event.key === 'Escape') {
        setMenu(false);
        toggle.focus();
    } else if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
        event.preventDefault();
        const index = links.indexOf(document.activeElement);
        const next = event.key === 'ArrowDown' ? index + 1 : (index <= 0 ? links.length - 1 : index - 1);
        links[next % links.length].focus();
    }
});
function watchMedia(query, listener) {
    if (query.addEventListener) query.addEventListener('change', listener);
    else query.addListener(listener);
}
watchMedia(compact, () => setMenu(false));
window.addEventListener('hashchange', () => setMenu(false));

// Native anchors handle history, deep links and scrolling.
function syncSection() {
    header.classList.toggle('scrolled', window.scrollY > 50);
    const threshold = Math.max(header.offsetHeight, parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0) + 4;
    let current = 0;
    sections.forEach((section, index) => {
        if (section.getBoundingClientRect().top <= threshold) current = index;
    });
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
        current = sections.length - 1;
    }
    links.forEach((link, index) => {
        link.classList.toggle('active', index === current);
        if (index === current) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
    });
}
window.addEventListener('scroll', syncSection, { passive: true });
window.addEventListener('resize', syncSection);
window.addEventListener('pageshow', syncSection);
syncSection();

// Keep the complete heading available to screen readers and without JavaScript.
const titleText = document.getElementById('typed-name');
const film = document.getElementById('studio-film');
const control = document.getElementById('motion');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
if (titleText && film && control) {
    const fullName = titleText.textContent;
    let typingTimer;
    function stopTyping() {
        clearInterval(typingTimer);
        titleText.textContent = fullName;
        titleText.parentElement.classList.remove('typing');
    }
    function playFilm() {
        film.muted = true;
        film.play().catch(() => { control.textContent = 'Play'; });
    }
    film.addEventListener('play', () => { control.textContent = 'Pause'; });
    film.addEventListener('pause', () => { control.textContent = 'Play'; });
    film.querySelector('source').addEventListener('error', () => {
        control.hidden = true;
    });
    control.hidden = false;
    let userControlled = false;
    control.addEventListener('click', () => {
        userControlled = true;
        if (film.paused) playFilm();
        else film.pause();
    });
    if (!reducedMotion.matches) {
        let letters = 1;
        titleText.parentElement.classList.add('typing');
        titleText.textContent = fullName[0];
        typingTimer = setInterval(() => {
            titleText.textContent = fullName.slice(0, ++letters);
            if (letters >= fullName.length) stopTyping();
        }, 95);
        const network = navigator.connection;
        const limited = network && (network.saveData || /^(slow-2g|2g|3g)$/.test(network.effectiveType));
        control.textContent = 'Play';
        if (!limited) {
            // Give the heading and poster a chance to paint before fetching video.
            requestAnimationFrame(() => requestAnimationFrame(() => {
                if (!reducedMotion.matches && !userControlled) playFilm();
            }));
        }
    }
    watchMedia(reducedMotion, () => {
        if (reducedMotion.matches) {
            stopTyping();
            film.pause();
        }
    });
}
