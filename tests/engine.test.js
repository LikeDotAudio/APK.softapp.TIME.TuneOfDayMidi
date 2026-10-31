// Part of the APK.audio project — http://APK.audio — made by Anthony Kuzub
// MIT Licence. Free, for everyone, for ever. Full text in LICENSE at the root.
/* The tune is a function of the date and the clock: same inputs, same tune.
   These pin the seeded engine (src/chords.js, src/arpeggiator.js) the page
   plays from. Run: npm test */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    computeChords, constructChord, getChordInversion, cleanDissonance,
    KEYS, PROGRESSION_VARIANTS, CHORD_PROFILES,
} from '../src/chords.js';
import { getArpStyles } from '../src/arpeggiator.js';

const base = { hour: 14, minute: 37, genre: 'pop', accumulatedKeyOffset: 0, progressionVariant: 0 };

test('same date and time ⇒ the same chords (deterministic)', () => {
    assert.deepEqual(computeChords({ ...base }), computeChords({ ...base }));
});

test('a different minute changes the tune', () => {
    const a = computeChords({ ...base, minute: 37 });
    const b = computeChords({ ...base, minute: 38 });
    assert.notDeepEqual(a.loop8.chords, b.loop8.chords);
});

test('time of day picks the vibe and tempo', () => {
    assert.equal(computeChords({ ...base, hour: 9 }).derivedBpm, 65);
    assert.equal(computeChords({ ...base, hour: 14 }).derivedBpm, 126);
    assert.equal(computeChords({ ...base, hour: 23 }).derivedBpm, 80);
    assert.equal(computeChords({ ...base, hour: 2 }).derivedBpm, 80);
    assert.equal(computeChords({ ...base, hour: 14, selectedVibe: 'morning' }).derivedBpm, 65);
});

test('key comes from hour + minute, mod 12, and honours a picked key and offset', () => {
    const r = computeChords({ ...base });
    assert.equal(r.activeKeyIndex, (14 + 37) % 12);
    assert.equal(r.keyName, KEYS[r.activeKeyIndex] + ' Major');
    assert.equal(computeChords({ ...base, selectedKey: '2', accumulatedKeyOffset: -3 }).activeKeyIndex, 11);
    assert.equal(computeChords({ ...base, genre: 'lofi' }).scaleMode, 'minor');
});

test('loops have 4, 8 and 16 chords, all MIDI notes in range, names alongside', () => {
    for (const genre of Object.keys(PROGRESSION_VARIANTS)) {
        for (const flavor of Object.keys(CHORD_PROFILES)) {
            const r = computeChords({ ...base, genre, chordVoicingFlavor: flavor });
            for (const [len, loop] of [[4, r.loop4], [8, r.loop8], [16, r.loop16]]) {
                assert.equal(loop.chords.length, len, `${genre}/${flavor} loop${len}`);
                assert.equal(loop.names.length, len);
                assert.equal(loop.preciseChords.length, len);
                for (const chord of loop.chords) {
                    assert.ok(chord.length >= 1);
                    for (const n of chord) assert.ok(Number.isInteger(n) && n >= 0 && n <= 127, `${n}`);
                }
            }
        }
    }
});

test('inversions shift the lowest note up an octave', () => {
    assert.deepEqual(getChordInversion([0, 4, 7], 0), [0, 4, 7]);
    assert.deepEqual(getChordInversion([0, 4, 7], 1), [4, 7, 12]);
    assert.deepEqual(getChordInversion([0, 4, 7], 2), [7, 12, 16]);
    assert.ok(Array.isArray(constructChord(60, 'major', 0)));
});

test('cleanDissonance never returns a semitone cluster', () => {
    const out = cleanDissonance([60, 61, 64, 67]);
    const sorted = [...out].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) assert.notEqual(sorted[i] - sorted[i - 1], 1, JSON.stringify(out));
});

test('arp styles: deterministic, minute-shifted, every step in a triad', () => {
    assert.deepEqual(getArpStyles('2026-10-30', 37), getArpStyles('2026-10-30', 37));
    const a = getArpStyles('2026-10-30', 0)[0].pattern;
    const b = getArpStyles('2026-10-30', 1)[0].pattern;
    assert.notDeepEqual(a, b);
    for (const style of getArpStyles('2026-10-30', 2)) {
        assert.ok(style.name && style.pattern.length >= 4);
        for (const step of style.pattern) assert.ok(step >= 0 && step <= 4);
    }
});
