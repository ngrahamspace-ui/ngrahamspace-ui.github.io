import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const page = read('index.html');
const script = read('scripts/invitation.js');
assert(page.includes(script), 'Rebuild index.html after changing the entrance');
assert(page.includes(read('_preview/lock.html')), 'Rebuild after changing the card');
assert(page.includes('noindex, nofollow, noarchive'));
assert(!/ENCRYPTED_PREVIEW|PBKDF2|AES-GCM|lockPreview|unlockForm|id="password"/.test(page));

function screen({ reduced = false, hash = '', javascript = true } = {}) {
    const dom = new JSDOM(page, { url: 'https://nickandbelinda.com/' + hash, runScripts: 'outside-only' });
    const w = dom.window;
    let motionChange;
    w.matchMedia = () => ({ matches: reduced, addEventListener: (type, callback) => { motionChange = callback; } });
    w.scrollTo = () => {};
    const timers = new Map();
    const delays = [];
    let id = 0;
    w.setTimeout = (callback, delay) => { delays.push(delay); timers.set(++id, callback); return id; };
    w.clearTimeout = id => timers.delete(id);
    if (javascript) w.eval(script);
    return { dom, w, d: w.document, get: id => w.document.getElementById(id), delays,
        tick() { const callbacks = [...timers.values()]; timers.clear(); callbacks.forEach(callback => callback()); },
        reduce() { motionChange({ matches: true }); } };
}

for (const action of ['openInvitation', 'invitationCard']) {
    const s = screen();
    assert(!s.get('invitationEntry').hidden);
    assert(s.get('weddingContent').inert, 'Wedding controls must not be focusable behind the entrance');
    assert(s.d.documentElement.classList.contains('invitation-pending'));
    assert.equal(s.get(action).tagName, 'BUTTON', 'Entry must support native keyboard activation');
    s.get(action).click();
    s.get(action).click();
    assert(s.get('openInvitation').disabled && s.get('invitationCard').disabled);
    assert(s.get('invitationEntry').classList.contains('is-opening'));
    assert.deepEqual(s.delays, [1900], 'Repeated clicks must start only one reveal');
    s.tick(); s.tick();
    assert.deepEqual(s.delays, [1900, 350]);
    assert(s.get('invitationEntry').hidden);
    assert(!s.get('weddingContent').inert);
    assert.equal(s.d.activeElement.id, 'main-content');
    assert(!s.d.documentElement.classList.contains('invitation-pending'));
    assert(s.get('rsvp'), 'The full RSVP must remain in the destination');
    s.dom.window.close();
}

const reduced = screen({ reduced: true });
reduced.get('openInvitation').click();
assert(reduced.get('invitationEntry').hidden);
assert.equal(reduced.delays.length, 0, 'Reduced motion must enter immediately');
reduced.dom.window.close();

const changed = screen();
changed.get('openInvitation').click(); changed.reduce(); changed.tick();
assert(changed.get('invitationEntry').hidden, 'Motion preference changes should finish the reveal');
changed.dom.window.close();

for (const hash of ['#rsvp', '#rsvp-edit=example-private-link', '#accommodation']) {
    const s = screen({ hash });
    assert(s.get('invitationEntry').hidden);
    assert(!s.get('weddingContent').inert);
    assert.equal(s.w.location.hash, hash, 'Preserve deep links and private amendment links');
    s.get('householdEmail').value = 'preview@example.invalid';
    for (let repeat = 0; repeat < 3; repeat++) {
        assert(!s.get('viewInvitation').hidden);
        s.get('viewInvitation').click();
        assert(!s.get('invitationEntry').hidden);
        assert(s.get('viewInvitation').hidden);
        assert(s.get('weddingContent').inert);
        assert(!s.get('invitationEntry').inert);
        assert(!s.get('invitationCard').disabled && !s.get('openInvitation').disabled);
        assert(!s.get('invitationEntry').classList.contains('is-opening'));
        assert.equal(s.d.activeElement.id, 'invitationCard');
        s.get('openInvitation').click(); s.tick(); s.tick();
        assert(s.get('invitationEntry').hidden);
        assert(!s.get('weddingContent').inert);
        assert.equal(s.get('householdEmail').value, 'preview@example.invalid', 'Revisiting the invitation preserves unfinished form entries');
        assert.equal(s.w.location.hash, hash, 'Revisiting preserves amendment links');
    }
    s.dom.window.close();
}
const revisit = screen({ reduced: true });
revisit.get('openInvitation').click(); revisit.get('viewInvitation').click(); revisit.get('invitationCard').click();
assert(revisit.get('invitationEntry').hidden);
assert.equal(revisit.delays.length, 0);
revisit.dom.window.close();
const noJS = screen({ javascript: false });
assert(noJS.get('invitationEntry').hidden, 'Without JavaScript the site must be readable immediately');
assert(!noJS.get('weddingContent').hasAttribute('inert'));
assert(!noJS.d.documentElement.classList.contains('invitation-pending'));
assert(noJS.get('viewInvitation').hidden, 'Do not show an inactive return control without JavaScript');
const ids = [...noJS.d.querySelectorAll('[id]')].map(element => element.id);
assert.equal(ids.length, new Set(ids).size, 'No duplicate IDs');
for (const element of noJS.d.querySelectorAll('[aria-controls], [aria-labelledby]')) {
    for (const attribute of ['aria-controls', 'aria-labelledby']) {
        for (const id of (element.getAttribute(attribute) || '').split(/\s+/).filter(Boolean)) assert(noJS.get(id), `Missing ARIA target: ${id}`);
    }
}
for (const image of noJS.d.querySelectorAll('.invitation-entry img')) assert(existsSync(decodeURIComponent(image.getAttribute('src'))));
noJS.dom.window.close();
console.log('PASS: single-click card and button; repeated invitation return/reopening; form and amendment-link preservation; focus and inert state; reduced motion; deep links; no-JavaScript fallback; artwork and labels.');
