// Part of the APK.audio project — http://APK.audio — made by Anthony Kuzub
// MIT Licence. Free, for everyone, for ever. Full text in LICENSE at the root.
/* Is tuneofday.like.audio serving this app? A read-only GET of the page and of
   one module it loads; exit 1 when either is missing. Not part of `npm test`
   (it needs the network): `npm run smoke`, or SITE=<url> npm run smoke. */
const site = (process.env.SITE || 'https://tuneofday.like.audio/').replace(/\/?$/, '/');
let bad = 0;
for (const [path, must] of [['', /<html/i], ['src/chords.js', /export function computeChords/]]) {
    try {
        const res = await fetch(site + path, { redirect: 'follow' });
        const text = await res.text();
        const ok = res.ok && must.test(text);
        console.log(`${ok ? 'ok  ' : 'FAIL'} ${site}${path} — HTTP ${res.status}`);
        if (!ok) bad++;
    } catch (err) {
        console.log(`FAIL ${site}${path} — ${err.message}`);
        bad++;
    }
}
process.exit(bad ? 1 : 0);
