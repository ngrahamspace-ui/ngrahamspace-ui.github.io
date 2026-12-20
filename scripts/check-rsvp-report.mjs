import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const dom = new JSDOM(readFileSync('_preview/index.html', 'utf8'), {
    url: 'https://wedding.example/invitation?private=query-secret#rsvp-edit=private-token',
    runScripts: 'outside-only'
});
const w = dom.window;
await new Promise(resolve => w.addEventListener('load', resolve));
const d = w.document;
const get = id => d.getElementById(id);
const click = id => get(id).click();
const waitFor = async condition => {
    for (let i = 0; i < 50; i++) {
        if (condition()) return;
        await new Promise(resolve => setTimeout(resolve, 0));
    }
    assert.fail('RSVP lookup did not settle');
};
w.HTMLDialogElement.prototype.showModal = function() { this.open = true; };
w.HTMLDialogElement.prototype.close = function() { this.open = false; this.dispatchEvent(new w.Event('close')); };
w.WEDDING_CONFIG = { managedApi: 'https://api.example/' };
// Keep the token-shaped fragment out of automatic amendment handling while
// still checking that neither URL secrets nor a fragment enter the email.
w.history.replaceState(null, '', '/invitation?private=query-secret#private-token');
let found = false;
const calls = [];
const errorMessage = 'We could not find one confirmed invitation for that name. Please contact Nick or Belinda.';
w.testApi = { request: async (action, body) => {
    calls.push({ action, body });
    if (!found) throw Error(errorMessage);
    return { title: 'Example invitation', guests: [{ id: 'test-guest', name: 'Alex Example', event: 'day' }], token: 'private-token' };
} };
let networkRequests = 0;
w.fetch = () => { networkRequests++; throw Error('Report must only prepare a draft'); };
let copied = '';
Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied = text; } } });
w.eval(readFileSync('scripts/household-rsvp.js', 'utf8')
    .replace('import("./wedding-client.mjs").then(module => module.createClient(config))', 'Promise.resolve(window.testApi)'));
d.dispatchEvent(new w.Event('DOMContentLoaded'));

const reportButton = d.querySelector('.rsvp-issue-help button');
assert(reportButton.parentElement.hidden, 'Report link starts hidden');
get('invitationName').value = 'Françoise O’Neil & Family';
click('findInvitation');
await waitFor(() => !get('findInvitation').disabled);
assert.equal(get('formStatus').textContent, errorMessage);
assert(!reportButton.parentElement.hidden, 'Live lookup errors reveal the report action');
assert.equal(get('formStatus').nextElementSibling, reportButton.parentElement, 'Action sits below the error prompt');
reportButton.click();
assert(get('rsvpIssueDialog').open);
assert.equal(get('rsvpIssueName').value, 'Françoise O’Neil & Family');
assert.equal(get('rsvpIssueReason').value, 'Full name not working');
assert.equal(d.activeElement, get('rsvpIssueName'));
assert(d.body.classList.contains('dialog-open'));

const submit = () => get('rsvpIssueForm').dispatchEvent(new w.Event('submit', { cancelable: true, bubbles: true }));
get('rsvpIssueName').value = '   ';
submit();
assert(get('rsvpIssueReview').hidden, 'Whitespace-only names cannot proceed');
get('rsvpIssueName').value = 'Françoise O’Neil & Family';
get('rsvpIssueDetails').value = '<script>alert("test")</script> & 100% unsure\nThe invitation uses another surname.';
submit();
assert(!get('rsvpIssueReview').hidden);
assert.equal(d.activeElement, get('rsvpIssueReviewTitle'));
assert.equal(get('rsvpIssuePreview').querySelector('script'), null, 'User text never becomes HTML');
const mail = new URL(get('openRsvpIssueEmail').href);
assert.equal(mail.protocol, 'mailto:');
assert.equal(mail.pathname, 'n.graham.space+error@gmail.com');
assert.equal(mail.searchParams.get('subject'), 'RSVP issue: Full name not working');
const body = mail.searchParams.get('body');
assert(body.includes('Full name: Françoise O’Neil & Family'));
assert(body.includes(get('rsvpIssueDetails').value.replace(/\n/g, '\r\n')) || body.includes(get('rsvpIssueDetails').value));
assert(body.includes(`Website message: ${errorMessage}`));
assert(body.includes('Page: https://wedding.example/invitation'));
assert(!body.includes('query-secret') && !body.includes('private-token'), 'Private links are excluded');
get('openRsvpIssueEmail').addEventListener('click', event => event.preventDefault());
click('openRsvpIssueEmail');
assert(get('rsvpIssueStatus').textContent.includes('press Send there'), 'Opening an email app never claims delivery');
click('copyRsvpIssue');
await waitFor(() => get('rsvpIssueStatus').textContent.includes('copied'));
assert.equal(copied, get('rsvpIssuePreview').textContent);
Object.defineProperty(w.navigator, 'clipboard', { value: undefined });
click('copyRsvpIssue');
await waitFor(() => get('rsvpIssueStatus').textContent.includes("Copy isn't available"));

click('editRsvpIssue');
assert(!get('rsvpIssueForm').hidden);
assert.equal(get('rsvpIssueDetails').value, '<script>alert("test")</script> & 100% unsure\nThe invitation uses another surname.');
get('rsvpIssueReason').value = 'Another RSVP issue';
get('rsvpIssueReason').dispatchEvent(new w.Event('change'));
get('rsvpIssueDetails').value = '   ';
submit();
assert(get('rsvpIssueReview').hidden, 'Other issues require an explanation');
get('rsvpIssueDetails').value = 'The wrong household appears.';
submit();
assert.equal(new URL(get('openRsvpIssueEmail').href).searchParams.get('subject'), 'RSVP issue: Another RSVP issue');
click('closeRsvpIssue');
assert(!get('rsvpIssueDialog').open);
assert(!d.body.classList.contains('dialog-open'));
assert.equal(d.activeElement, reportButton);
reportButton.click();
assert.equal(get('rsvpIssueReason').value, 'Full name not working', 'Reopening restores the default reason');
assert.equal(get('rsvpIssueDetails').value, '');
assert(!get('rsvpIssueDetails').required);
click('cancelRsvpIssue');
assert(!get('rsvpIssueDialog').open);

found = true;
get('invitationName').value = 'Alex Example';
click('findInvitation');
assert(reportButton.parentElement.hidden, 'Retry clears the report action');
await waitFor(() => !get('partyStage').hidden);
assert(reportButton.parentElement.hidden, 'A successful lookup hides stale help');
assert.equal(calls.length, 2);
assert(calls.every(call => call.action === 'guest-lookup'), 'Reporting never submits an RSVP or sends email');
assert.equal(networkRequests, 0);
w.close();
console.log('PASS: live name-error reporting; prefilled name and reason; validation, review/edit/cancel; exact email recipient and encoding; safe text and private-link exclusion; clipboard success/fallback; no email or RSVP sent.');
