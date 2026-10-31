// MidiOutController against a fake Web MIDI: enable() must send each enabled
// part's program change exactly once (LOOSE-tuneofday-double-pc).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MidiOutController } from '../src/midiOut.js';

const PROGRAM_CHANGE = 0xC0;

function fakeMidi(outputCount) {
    const sent = [];
    const outputs = new Map();
    for (let i = 0; i < outputCount; i++) {
        const id = `out${i}`;
        outputs.set(id, { id, name: id, send: (data) => sent.push([id, ...data]) });
    }
    Object.defineProperty(globalThis, 'navigator', {
        value: { requestMIDIAccess: async () => ({ outputs, onstatechange: null }) },
        configurable: true, writable: true,
    });
    return sent;
}

test('enable() sends each program change once', async () => {
    const sent = fakeMidi(1);
    const statuses = [];
    const midi = new MidiOutController({ onStatusChange: (s) => statuses.push(s) });
    assert.equal(await midi.enable(), true);
    const pcs = sent.filter(m => (m[1] & 0xF0) === PROGRAM_CHANGE).map(m => m.join(','));
    assert.ok(pcs.length > 0, 'program changes were sent');
    assert.equal(new Set(pcs).size, pcs.length, `duplicate program changes: ${pcs}`);
    assert.match(midi.statusText, /^MIDI on: out0/);
    assert.ok(statuses.length >= 1);
});

test('enable() with no outputs reports it and sends nothing', async () => {
    const sent = fakeMidi(0);
    const midi = new MidiOutController();
    assert.equal(await midi.enable(), true);
    assert.equal(sent.length, 0);
    assert.equal(midi.statusText, 'MIDI on, but no output device found');
});
