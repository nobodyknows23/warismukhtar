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
compact.addEventListener('change', () => setMenu(false));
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

const subtitle = document.getElementById('rotating-profession');
const roles = ['Med Student', 'Web Developer', 'AI Expert', 'UI/UX Enthusiast', 'Problem Solver', 'Tech Innovator'];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let timer;
function animateRoles() {
    clearTimeout(timer);
    subtitle.textContent = 'Web Developer';
    if (reduced.matches) return;

    let role = 0;
    let count = 0;
    let deleting = false;
    const cursor = document.createElement('span');
    cursor.className = 'cursor';
    cursor.textContent = '|';
    function type() {
        const name = roles[role];
        count += deleting ? -1 : 1;
        subtitle.replaceChildren(name.slice(0, count), cursor);
        if (count === name.length) deleting = true;
        if (count === 0) {
            deleting = false;
            role = (role + 1) % roles.length;
        }
        timer = setTimeout(type, count === name.length ? 2000 : deleting ? 65 : 110);
    }
    type();
}
reduced.addEventListener('change', animateRoles);
animateRoles();
