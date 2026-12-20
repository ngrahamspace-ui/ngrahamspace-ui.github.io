(() => {
    const entry = document.getElementById('invitationEntry');
    const content = document.getElementById('weddingContent');
    const card = document.getElementById('invitationCard');
    const button = document.getElementById('openInvitation');
    const status = document.getElementById('entryStatus');
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let opening = false;
    let timer;

    const finish = (focus = true) => {
        window.clearTimeout(timer);
        document.documentElement.classList.remove('invitation-pending');
        entry.hidden = true;
        entry.inert = true;
        content.inert = false;
        if (focus) {
            const main = document.getElementById('main-content');
            main.setAttribute('tabindex', '-1');
            main.focus({ preventScroll: true });
            window.scrollTo?.(0, 0);
        }
    };
    const open = () => {
        if (opening) return;
        opening = true;
        card.disabled = true;
        button.disabled = true;
        status.textContent = 'Opening your invitation…';
        if (reducedMotion?.matches) { finish(); return; }
        entry.classList.add('is-opening');
        timer = window.setTimeout(() => {
            entry.classList.add('is-leaving');
            timer = window.setTimeout(finish, 350);
        }, 1900);
    };

    // Section links and private RSVP amendment links keep their destination.
    if (location.hash && location.hash !== '#home') { finish(false); return; }
    entry.hidden = false;
    content.inert = true;
    document.documentElement.classList.add('invitation-pending');
    card.addEventListener('click', open);
    button.addEventListener('click', open);
    window.addEventListener('hashchange', () => finish(false), { once: true });
    reducedMotion?.addEventListener?.('change', event => {
        if (event.matches && opening) finish();
    });
})();
