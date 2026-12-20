import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const html = readFileSync('_preview/index.html', 'utf8');
const source = readFileSync('scripts/accommodation.js', 'utf8');
const guide = source.match(/const accommodationGuideHTML = `([\s\S]*?)`;/u)[1];
for (const id of ['accommodation', 'travel', 'questions']) assert(html.includes(`id="${id}"`));
assert(!/32 guest rooms|groomsmen|The Lazy Goose/.test(html));
assert(!html.includes('12:45') && !html.includes('Time TBC'));
for (const time of ['12:15', '12:30', '14:00', '16:15', '18:45', '19:15', '21:00', '2027-06-10T01:00:00+01:00']) {
    assert(html.includes(`datetime="${time}"`));
}
for (const match of html.matchAll(/<img[^>]*src="([^"]+)"/g)) assert(existsSync(decodeURIComponent(match[1])), `Missing image: ${match[1]}`);

async function screen(markup) {
    const dom = new JSDOM(markup, { url: 'https://wedding.example/', runScripts: 'outside-only' });
    const w = dom.window;
    await new Promise(resolve => w.addEventListener('load', resolve));
    const opened = [];
    w.open = (...args) => opened.push(args);
    w.matchMedia = () => ({ matches: false });
    let requests = 0;
    w.fetch = () => { requests++; throw Error('Tests must not contact booking providers'); };
    w.eval(source);
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
    return { w, d: w.document, opened, requests: () => requests };
}

const { w, d, opened, requests } = await screen(html);
const get = id => d.getElementById(id);
const expected = JSDOM.fragment(`<section>${guide}</section>`).firstElementChild.innerHTML.trim();
assert.equal(JSDOM.fragment(html).querySelector('#accommodation').innerHTML.trim(), expected, 'Static guide and unlocked-page guide must stay in sync');
const renderedGuide = get('accommodation').innerHTML.trim();
assert.equal(get('accommodation').querySelectorAll('form, input, select').length, 0, 'Booking providers handle dates and guest counts');
assert(get('accommodation').textContent.includes('allocating Eastington Park'));
assert(get('accommodation').textContent.includes('Checked 20 December 2026'));
assert.equal(d.querySelector('.stay-card h3').textContent, 'Airbnb & village stays');
assert.equal(d.querySelectorAll('[data-stay-booking]').length, 1);
assert.equal(d.querySelectorAll('[data-stay-airbnb]').length, 1, 'The Airbnb search must appear only once');
const booking = get('staySearch').querySelector('a');
assert.equal(new URL(booking.href).hostname, 'www.booking.com');
assert(booking.textContent.includes('Booking.com'));
const airbnb = d.querySelector('[data-stay-airbnb]');
assert.equal(new URL(airbnb.href).hostname, 'www.airbnb.co.uk');
assert.equal(new URL(airbnb.href).pathname, '/s/homes');
for (const link of [booking, airbnb]) {
    const url = new URL(link.href);
    assert.equal(url.searchParams.get('checkin'), '2027-06-08');
    assert.equal(url.searchParams.get('checkout'), '2027-06-09');
    assert.equal(link.target, '_blank'); assert(link.relList.contains('noopener'));
}
assert.equal(new URL(booking.href).searchParams.get('group_adults'), '2');
assert.equal(new URL(airbnb.href).searchParams.get('adults'), '2');
assert.equal(d.querySelectorAll('.stay-examples, a[href*="/rooms/"]').length, 0);
assert(!/backup|couple of nearby starting points/i.test(get('accommodation').textContent));
assert(!/backup options/i.test(d.querySelector('#questions').textContent));
assert.equal(d.querySelectorAll('.stay-group-heading').length, 1);
assert.equal(d.querySelector('.stay-group-heading h3').textContent, 'Hotels & inns nearby');
const hotelCards = [...d.querySelectorAll('.stay-card:not(.stay-card--featured)')];
assert.equal(hotelCards.length, 4);
assert(hotelCards.every(card => card.parentElement === d.querySelector('.stay-cards')), 'All hotels and inns must share one list');
assert.deepEqual(hotelCards.map(card => new URL(card.querySelector('.button').href).hostname), [
    'www.stonehousecourt.co.uk', 'thestroudcotswolds.co.uk', 'www.ihg.com', 'www.premierinn.com'
]);

for (const button of d.querySelectorAll('[data-stay-map]')) {
    button.click();
    assert.equal(new URL(get('stayMap').src).searchParams.get('q'), button.dataset.stayMap);
    assert.equal(get('stayMapHeading').textContent, button.dataset.stayName);
    assert.equal(d.querySelectorAll('[data-stay-map][aria-pressed="true"]').length, 1);
}
get('showAllStays').click();
assert.equal(d.querySelectorAll('[data-stay-map][aria-pressed="true"]').length, 0);
assert.equal(new URL(get('openStayMap').href).searchParams.get('query'), 'accommodation near Eastington Park Gloucestershire');

assert.equal(requests(), 0);
w.close();

// Older encrypted pages load the shared script after a normal unlock. Verify
// that the guide upgrades without needing the password or changing the lock.
const legacy = await screen('<section id="accommodation">Previous guide</section><section id="questions"><details><summary>Where can I stay?</summary><p>Previous advice</p></details></section>');
assert.equal(legacy.d.getElementById('accommodation').innerHTML.trim(), renderedGuide);
assert.equal(legacy.d.querySelectorAll('#accommodation input, #accommodation select').length, 0);
assert(legacy.d.querySelector('#questions p').textContent.includes('Tuesday 8 June'));
assert(legacy.d.querySelector('#questions p').textContent.includes('allocating Eastington Park’s rooms separately'));
assert.equal(legacy.requests(), 0);
legacy.w.close();
const previous = await screen('<section id="accommodation" data-stay-guide="night-before-2027"><form id="staySearch"><input id="stayCheckin"></form></section>');
assert.equal(previous.d.getElementById('accommodation').innerHTML.trim(), renderedGuide);
assert.equal(previous.d.getElementById('stayCheckin'), null);
assert.equal(previous.requests(), 0); previous.w.close();
console.log('PASS: one Booking.com action and one Airbnb action; no date/adult controls or rental examples; hotels/inns in one list; direct links, defaults, maps and older unlocked-page upgrades. No provider requests or bookings made.');
