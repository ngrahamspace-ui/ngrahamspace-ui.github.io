(() => {
    const entry = document.getElementById('invitationEntry');
    const content = document.getElementById('weddingContent');
    const card = document.getElementById('invitationCard');
    const button = document.getElementById('openInvitation');
    const status = document.getElementById('entryStatus');
    const returnButton = document.getElementById('viewInvitation');
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let opening = false;
    let timer;

    const finish = (focus = true) => {
        window.clearTimeout(timer);
        document.documentElement.classList.remove('invitation-pending');
        entry.hidden = true;
        entry.inert = true;
        content.inert = false;
        returnButton.hidden = false;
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

    const showInvitation = (focus = true) => {
        window.clearTimeout(timer);
        opening = false;
        card.disabled = false;
        button.disabled = false;
        entry.classList.remove('is-opening', 'is-leaving');
        status.textContent = 'A little something, just for you.';
        content.querySelector('.menu-toggle[aria-expanded="true"]')?.click();
        content.querySelectorAll('video').forEach(video => { if (!video.paused) video.pause(); });
        entry.hidden = false;
        entry.inert = false;
        content.inert = true;
        returnButton.hidden = true;
        document.documentElement.classList.add('invitation-pending');
        window.scrollTo?.(0, 0);
        if (focus) card.focus({ preventScroll: true });
    };
    card.addEventListener('click', open);
    button.addEventListener('click', open);
    returnButton.addEventListener('click', () => showInvitation());
    window.addEventListener('hashchange', () => {
        if (!entry.hidden && location.hash && location.hash !== '#home') finish(false);
    });
    reducedMotion?.addEventListener?.('change', event => {
        if (event.matches && opening) finish();
    });
    // Bind controls before handling deep links so the invitation can be revisited.
    if (location.hash && location.hash !== '#home') finish(false);
    else showInvitation(false);
})();
