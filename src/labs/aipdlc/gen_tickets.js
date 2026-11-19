// Generates 500 synthetic support tickets for a commercial-insurance claims copilot. Seeded, so the output is repeatable.
// The tickets are invented for this lab; they only imitate the shape of real complaints.
const fs = require('fs');
let seed = 20261115; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const pick = a => a[Math.floor(rnd() * a.length)];
const themes = [
  { id: 'coverage-exclusion', weight: 0.22, sev: 'high', texts: [
    'Adjuster cannot tell whether the flood exclusion in the umbrella policy overrides the endorsement on the primary policy.',
    'Customer claims water damage is covered, but an exclusion in a different policy of the same account says otherwise.',
    'I spent an hour reading three policies to find out if the cyber exclusion applies to this business interruption claim.',
    'Endorsement 14 appears to modify the exclusion in the master policy, but search only shows the exclusion text.',
    'Unclear which policy wins when the property policy and the umbrella disagree about contractor liability.'] },
  { id: 'slow-lookup', weight: 0.18, sev: 'medium', texts: [
    'Finding the right policy clause takes ten minutes of searching through scanned PDFs.',
    'Search returns hundreds of documents and I cannot tell which version is current.',
    'The claims system takes forever to open the policy file for large accounts.',
    'I need the deductible schedule and keep switching between five screens.',
    'Policy lookup by account number is slow and often returns the wrong renewal year.'] },
  { id: 'missing-endorsement', weight: 0.14, sev: 'high', texts: [
    'The endorsement added in March does not appear in the policy file, so the coverage answer was wrong.',
    'Policy document is missing endorsements issued mid-term; customer called to complain about a denial.',
    'We denied a claim because an endorsement was not in the system. It had been issued by the broker.',
    'Mid-term changes are not reflected in the document store, so we quote outdated limits.',
    'The attached policy is the original; the amended limits are somewhere in an email.'] },
  { id: 'inconsistent-answers', weight: 0.13, sev: 'medium', texts: [
    'Two adjusters gave the customer different answers about the same waiting period.',
    'The knowledge base says 72 hours, the policy says 48. Which one is right?',
    'We keep getting different guidance from different teams about what counts as sudden damage.',
    'Same question, two different answers depending on who I ask.',
    'The internal guide and the policy wording do not match on the notice period.'] },
  { id: 'pii-concern', weight: 0.08, sev: 'high', texts: [
    'I found a claimant social security number in a document that is visible to the whole team.',
    'Scanned medical notes are included in the general claim folder.',
    'Customer asked who can see their bank details in the claims file.',
    'Personal data appears in the attachment index; can that be restricted?',
    'A broker pasted a driving licence into a free-text field.'] },
  { id: 'cannot-trust-ai', weight: 0.07, sev: 'medium', texts: [
    'I tried the pilot assistant, but it gave an answer with no source, so I did not use it.',
    'The summary sounded sure of itself but I could not find the clause it mentioned.',
    'I double-check everything the tool says, which takes as long as doing it myself.',
    'It cited a policy section that does not exist in this account.',
    'Not sure when to trust the suggested answer; there is no indication of how confident it is.'] },
  { id: 'status-updates', weight: 0.1, sev: 'low', texts: [
    'Customers keep calling for a claim status because we do not send updates.',
    'No automatic notification when the claim moves to review.',
    'I have to write the same status email every day for large claims.',
    'Customers do not know what documents are still missing.',
    'Status changes are only visible internally.'] },
  { id: 'data-entry', weight: 0.08, sev: 'low', texts: [
    'Re-keying details from the first notice of loss into three systems.',
    'Claim intake needs copy and paste between the portal and the policy system.',
    'The same loss date is typed in four places.',
    'Document names do not match across systems, so I rename files by hand.',
    'Intake forms do not prefill known policy data.'] }
];
const channels = ['email', 'phone note', 'chat', 'survey', 'broker call'];
const tickets = [];
for (let i = 0; i < 500; i++) {
  let r = rnd(), acc = 0, th = themes[0];
  for (const t of themes) { acc += t.weight; if (r <= acc) { th = t; break; } }
  tickets.push({ id: 'T-' + String(i + 1).padStart(3, '0'), channel: pick(channels), text: pick(th.texts), true_theme: th.id, severity: th.sev });
}
fs.writeFileSync('tickets.json', JSON.stringify(tickets, null, 1));
console.log('wrote tickets.json:', tickets.length, 'tickets');
