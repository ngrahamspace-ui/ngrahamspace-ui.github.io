import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { MAINS } from './wedding-model.mjs';

const html = readFileSync('_preview/index.html', 'utf8');
const staticMains=JSDOM.fragment(html).querySelector('#guestMealTemplate').content.querySelector('[data-guest-field="main"]');
assert.deepEqual([...staticMains.options].slice(1).map(option=>option.value), MAINS);
const legacyHtml=html.replaceAll('Slow cooked blade of beef','10-hour slow-braised shin of beef').replaceAll('Pan roasted salmon fillet','Sea bass fillet').replaceAll('Smoked tofu Katsu curry','Chargrilled cauliflower steak').replace('Creamed potatoes, savoy cabbage, mushrooms and braising jus','Previous beef description').replace('Crushed new potatoes, fine green beans, lemon and chive cream sauce','Previous fish description').replace('Steamed sticky rice, sesame and Asian greens','Previous vegetarian description');
const dom = new JSDOM(legacyHtml, { url: 'https://nickandbelinda.com/', runScripts: 'outside-only' });
const w = dom.window;
await new Promise(resolve => w.addEventListener('load', resolve));
let requests = 0;
w.fetch = () => { requests++; throw new Error('Trial must never send requests'); };
w.eval(readFileSync('scripts/household-rsvp.js', 'utf8'));
w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
const d = w.document;
const updatedMains=d.getElementById('guestMealTemplate').content.querySelector('[data-guest-field="main"]');
assert.deepEqual([...updatedMains.options].slice(1).map(option=>option.value), MAINS, 'Previously generated pages must receive the current main courses');
assert.equal(updatedMains.options[1].dataset.description,'Creamed potatoes, savoy cabbage, mushrooms and braising jus');
assert.equal(updatedMains.options[2].dataset.description,'Crushed new potatoes, fine green beans, lemon and chive cream sauce');
assert.equal(updatedMains.options[3].dataset.description,'Steamed sticky rice, sesame and Asian greens');
const click = id => d.getElementById(id).click();
const change = control => control.dispatchEvent(new w.Event('change', { bubbles: true }));
const cards = () => [...d.querySelectorAll('.household-guest')];
const attend = (card, accepting) => {
    const radio = [...card.querySelectorAll('input[type="radio"]')].find(control => control.value === (accepting ? 'Joyfully accept' : 'Regretfully decline'));
    radio.checked = true; change(radio);
};
const choose = (card, starterIndex = 1, mainIndex = 1) => {
    const starter = card.querySelector('[data-guest-field="starter"]');
    const main = card.querySelector('[data-guest-field="main"]');
    starter.selectedIndex = starterIndex; main.selectedIndex = mainIndex;
    change(starter); change(main);
    return [starter.value, main.value];
};
const validEmail = () => { d.getElementById('householdEmail').value = 'trial@example.invalid'; };
const reviewText = () => d.getElementById('householdReview').textContent;

assert(!d.getElementById('lookupStage').hidden);
assert.equal(d.getElementById('invitationCode'), null, 'RSVP must not require an invitation code');
d.getElementById('invitationName').value = 'Unknown';
click('findInvitation');
assert(!d.getElementById('lookupStage').hidden);
assert(d.getElementById('formStatus').textContent.includes('couldn’t match'));

// Any named household member can look up their group without a code.
for (const [name, size] of [['  aLeX   eXaMpLe  ', 2], ['Jamie Example', 2], ['Taylor Example', 4], ['Casey Example', 4], ['Rowan Example', 4], ['Ellis Example', 4]]) {
    d.getElementById('invitationName').value = name;
    d.getElementById('rsvpForm').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
    assert(!d.getElementById('partyStage').hidden);
    assert.equal(cards().length, size);
    click('changeInvitation');
}
for (const name of ['', '   ', 'Example', 'Alex', 'Alex Examples']) {
    d.getElementById('invitationName').value = name;
    click('findInvitation');
    assert(!d.getElementById('lookupStage').hidden, 'Incomplete or unmatched names must not open a household');
}
for (const [name, match, size] of [['Alex','Alex Example',2],['Alex Examples','Alex Example',2],['Sample','Morgan Sample',1],['Morgan','Morgan Sample',1]]) {
    d.getElementById('invitationName').value=name;click('findInvitation');
    assert(!d.getElementById('nameConfirmation').hidden);assert.equal(d.getElementById('matchedGuestName').textContent,match);assert(d.getElementById('partyStage').hidden,'Partial names need confirmation before opening an invitation');
    click('confirmGuestName');assert(!d.getElementById('partyStage').hidden);assert.equal(cards().length,size);
    if(size===1){assert(d.querySelector('.party-bulk-actions').hidden);assert.equal(d.getElementById('partyTitle').textContent,'Your RSVP');assert.equal(cards()[0].querySelector('.attendance-field legend').textContent,'Will you join us?');}
    click('changeInvitation');
}
d.getElementById('invitationName').value='Morgan';click('findInvitation');click('rejectGuestName');assert(d.getElementById('nameConfirmation').hidden);assert.equal(d.activeElement.id,'invitationName');
d.getElementById('invitationName').value='Morgan';click('findInvitation');d.getElementById('invitationName').value='Example';d.getElementById('invitationName').dispatchEvent(new w.Event('input',{bubbles:true}));assert(d.getElementById('nameConfirmation').hidden,'Editing a name cancels a pending match');click('confirmGuestName');assert(d.getElementById('partyStage').hidden);

// All menu combinations in a mixed-attendance couple.
for (let starterIndex = 1; starterIndex <= 3; starterIndex++) {
    for (let mainIndex = 1; mainIndex <= 3; mainIndex++) {
        d.querySelector('[data-demo-name="Alex Example"]').click();
        assert.equal(cards().length, 2);
        const [first, second] = cards();
        assert(first.querySelector('.household-guest-meals').disabled);
        assert(d.getElementById('householdExtras').hidden);
        attend(first, true); attend(second, false);
        assert(!first.querySelector('.household-guest-meals').hidden);
        assert(second.querySelector('.household-guest-meals').disabled);
        validEmail(); first.open = false;
        click('reviewResponse');
        assert(!d.getElementById('partyStage').hidden, 'Incomplete meals must block review');
        assert(first.open, 'Validation must reveal the incomplete guest');
        const [starter, main] = choose(first, starterIndex, mainIndex);
        first.querySelector('[data-guest-field="wine"][value="Red"]').checked = true;
        first.querySelector('[data-guest-field="wine"][value="Rosé"]').checked = true;
        first.querySelector('[data-guest-field="diet"]').value = 'Dietary note for Alex';
        d.getElementById('songRequest').value = 'Our shared song';
        click('reviewResponse');
        assert(!d.getElementById('reviewStage').hidden);
        for (const value of [starter, main, 'Red, Rosé', 'Dietary note for Alex', 'Our shared song', 'trial@example.invalid', '1 attending · 1 declining']) assert(reviewText().includes(value), value);
        assert.equal(d.querySelectorAll('.guest-review').length, 2);
        click('editResponse');
        assert.equal(first.querySelector('[data-guest-field="main"]').value, main);
        click('reviewResponse'); click('finishTrial');
        assert(!d.getElementById('completeStage').hidden);
        click('restartTrial');
    }
}

// Four-person family: independent choices, two declines, and hidden data exclusion.
d.querySelector('[data-demo-name="Taylor Example"]').click();
assert.equal(cards().length, 4);
click('acceptParty');
assert(cards().every(card => !card.querySelector('.household-guest-meals').disabled));
cards().forEach((card, index) => choose(card, index % 3 + 1, (index + 1) % 3 + 1));
cards()[2].querySelector('[data-guest-field="diet"]').value = 'Do not include declined guest note';
attend(cards()[2], false); attend(cards()[3], false);
validEmail(); click('reviewResponse');
assert(reviewText().includes('2 attending · 2 declining'));
assert(!reviewText().includes('Do not include declined guest note'));
assert.equal(d.querySelectorAll('.guest-review').length, 4);
click('editResponse'); click('declineParty');
assert(d.getElementById('householdExtras').hidden && d.getElementById('householdExtras').disabled);
validEmail(); click('reviewResponse');
assert(reviewText().includes('0 attending · 4 declining'));
assert(!reviewText().includes('Starter:'));
assert(!reviewText().includes('Song suggestion:'));
assert.equal(requests, 0);
assert.equal(d.querySelector('#our-story'), null);
assert.equal(d.querySelectorAll('#our-adventures [data-adventure-photo]').length, 10);
assert(html.includes('park at Eastington Park and leave your car there for the celebrations'));
console.log('PASS: exact and unique first/surname lookup; explicit name confirmation, rejection and cancellation; individual solo RSVP; ambiguous names blocked; all 9 meal combinations; couple/family mixed attendance; validation; review/edit/reset; no real submissions.');
dom.window.close();

const burgerDom=new JSDOM(html.replaceAll('Smoked tofu Katsu curry','Falafel and polenta burger'),{url:'https://nickandbelinda.com/',runScripts:'outside-only'});
await new Promise(resolve=>burgerDom.window.addEventListener('load',resolve));
burgerDom.window.eval(readFileSync('scripts/household-rsvp.js','utf8'));
burgerDom.window.document.dispatchEvent(new burgerDom.window.Event('DOMContentLoaded'));
assert.equal(burgerDom.window.document.getElementById('guestMealTemplate').content.querySelector('[data-guest-field="main"]').options[3].value,MAINS[2],'Previously published burger options upgrade to tofu curry');
burgerDom.window.close();

const {RSVP_CLOSES_AT}=await import('./wedding-model.mjs');
const closedDom=new JSDOM(html,{url:'https://nickandbelinda.com/#rsvp-edit=old-link',runScripts:'outside-only'}),cw=closedDom.window;
await new Promise(resolve=>cw.addEventListener('load',resolve));cw.Date.now=()=>RSVP_CLOSES_AT;cw.eval(readFileSync('scripts/household-rsvp.js','utf8'));cw.document.dispatchEvent(new cw.Event('DOMContentLoaded'));
assert(cw.document.getElementById('findInvitation').disabled);assert(cw.document.getElementById('formStatus').textContent.includes('closed'));assert.equal(cw.document.querySelector('.rsvp-deadline time').dateTime,'2027-02-28');closedDom.window.close();
