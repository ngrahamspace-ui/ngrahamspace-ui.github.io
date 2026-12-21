// Build the public single-click invitation from the current wedding-page source.
// The historic filename keeps existing local build commands working.
import { readFileSync, writeFileSync } from 'node:fs';
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const source = read('_preview/index.html')
    .replace('<head>', '<head>\n    <meta name="robots" content="noindex, nofollow, noarchive">')
    .replace('</head>', '    <link rel="stylesheet" href="styles/invitation.css?v=2">\n    <link href="https://fonts.googleapis.com/css2?family=Mrs+Saint+Delafield&amp;display=swap" rel="stylesheet">\n</head>')
    .replace('<body>', '<body>\n' + read('_preview/lock.html') + '\n<div id="weddingContent">')
    .replace('</body>', '</div>\n<script>\n' + read('scripts/invitation.js') + '\n</script>\n</body>');
writeFileSync(new URL('../index.html', import.meta.url), source);
console.log('Built single-click invitation and wedding page.');
