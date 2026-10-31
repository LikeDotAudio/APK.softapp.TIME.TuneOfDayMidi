// Part of the APK.audio project — http://APK.audio — made by Anthony Kuzub
// MIT Licence. Free, for everyone, for ever. Full text in LICENSE at the root.
/**
 * Web MIDI Output Module
 * ---------------------------------------------------------------------------
 * Mirrors everything the internal Web Audio engine plays out to an external
 * MIDI device, each part on the channel set for it in the MIDI panel.
 *
 * Parts and their default channels (MIDI_PARTS below is the source of truth):
 *   47 parts in seven layers, one MIDI channel per layer: Chords 1-5 on 1,
 *   Lead 1-4 on 2, Arp 1-8 on 3, Bass 1-5 on 4, Bass Arp 1-5 on 5, Pad 1-5 on
 *   6; Drum kits 1-5 (kick, snare, hat) all on 10, the GM percussion channel.
 *   Within a melodic layer only the first part is enabled by default
 *   (defaultEnabled), so each channel carries one voice and one program until
 *   the user enables more in the MIDI panel (setPartEnabled); every drum part
 *   is enabled. Program changes are sent only for enabled parts, and enabling
 *   a part sends its program, so a channel keeps the voice of the part that
 *   plays on it. The per-part channel is changed in the MIDI panel
 *   (setPartChannel).
 *
 * Drums send General MIDI percussion KEY numbers (GM_DRUM_NOTES: 36 / 38 / 42),
 * which a GM device only plays as drums on channel 10 -- hence their default
 * there; a part on channel 10 is never sent a program change
 * (sendProgramChangeFor), because on 10 a program selects the kit, not a voice.
 *
 * TIMING
 * The audio engine schedules everything against AudioContext.currentTime,
 * whereas MIDIOutput.send() timestamps live in the performance.now() domain.
 * Those are two different clocks, so every event is converted through
 * toPerformanceTime() below. Getting this wrong is the classic cause of MIDI
 * drifting against the internal synth, so the conversion prefers
 * AudioContext.getOutputTimestamp() — it reports the context time actually
 * being heard right now, which is the correct anchor for lining MIDI up with
 * what comes out of the speakers.
 *
 * WITH NO DEVICE PRESENT, NOTHING FAILS. `enable()` returns a status string
 * rather than throwing when Web MIDI is unsupported, when the page is not a
 * secure context, or when access is granted and the output list is empty
 * ("MIDI on, but no output device found"). Every send resolves its targets
 * first and sends to an empty list, and `sendToOutputs` swallows a per-device
 * failure with a console warning — one unplugged device must not stop the other
 * four. The app is fully playable with no MIDI hardware at all; this module is
 * a mirror of the internal engine, never the thing that makes sound.
 *
 * THE NOTE-OFF GUARANTEE, which is the only thing here that can damage a real
 * instrument. Every NOTE_ON is queued with its matching NOTE_OFF in the same
 * call, at a timestamp the MIDI subsystem holds — so a note ends even if this
 * page is closed mid-bar. That is not enough on its own: a queued note-off is
 * lost when the device is switched, so `activeNotes` tracks every sounding note
 * per channel and `panicChannel()` sends explicit note-offs for them BEFORE the
 * CC 123 / CC 120 pair, because some hardware ignores the CCs. `panic()` calls
 * `MIDIOutput.clear()` first to drop the future events already queued, then
 * panics every channel in MIDI_PARTS plus any channel with a tracked note.
 * It runs on disable, on device change and on part reassignment. A stuck note
 * on somebody's synth is this module's failure and nothing else's.
 */

export const MIDI_PARTS = [
    // 5 Chord Layers -> Channel 1 (Chords 1 enabled by default)
    { key: 'chords',  label: 'Chords 1', defaultChannel: 1, defaultEnabled: true,  gmProgram: 16, color: '#10b981' },
    { key: 'chords2', label: 'Chords 2', defaultChannel: 1, defaultEnabled: false,  gmProgram: 17, color: '#059669' },
    { key: 'chords3', label: 'Chords 3', defaultChannel: 1, defaultEnabled: false,  gmProgram: 18, color: '#047857' },
    { key: 'chords4', label: 'Chords 4', defaultChannel: 1, defaultEnabled: false,  gmProgram: 19, color: '#065f46' },
    { key: 'chords5', label: 'Chords 5', defaultChannel: 1, defaultEnabled: false,  gmProgram: 20, color: '#022c22' },

    // Dedicated Lead Voices -> Channel 2 (Lead 1 enabled by default)
    { key: 'lead1',   label: 'Lead 1 (High Lead)', defaultChannel: 2, defaultEnabled: true, gmProgram: 81, color: '#eab308' },
    { key: 'lead2',   label: 'Lead 2 (Mid Lead)',  defaultChannel: 2, defaultEnabled: false, gmProgram: 82, color: '#ca8a04' },
    { key: 'lead3',   label: 'Lead 3 (Low Lead)',  defaultChannel: 2, defaultEnabled: false, gmProgram: 83, color: '#a16207' },
    { key: 'lead4',   label: 'Lead 4 (Hit Lead)',  defaultChannel: 2, defaultEnabled: false, gmProgram: 88, color: '#854d0e' },

    // 8 Melodic Arps -> Channel 3 (Arp 1 enabled by default)
    { key: 'arp1',   label: 'Arp 1',  defaultChannel: 3, defaultEnabled: true,  gmProgram: 4,  color: '#6366f1' },
    { key: 'arp2',   label: 'Arp 2',  defaultChannel: 3, defaultEnabled: false,  gmProgram: 80, color: '#f97316' },
    { key: 'arp3',   label: 'Arp 3',  defaultChannel: 3, defaultEnabled: false,  gmProgram: 5,  color: '#a855f7' },
    { key: 'arp4',   label: 'Arp 4',  defaultChannel: 3, defaultEnabled: false,  gmProgram: 6,  color: '#ec4899' },
    { key: 'arp5',   label: 'Arp 5',  defaultChannel: 3, defaultEnabled: false,  gmProgram: 11, color: '#06b6d4' },
    { key: 'arp6',   label: 'Arp 6',  defaultChannel: 3, defaultEnabled: false,  gmProgram: 12, color: '#84cc16' },
    { key: 'arp7',   label: 'Arp 7',  defaultChannel: 3, defaultEnabled: false,  gmProgram: 13, color: '#e11d48' },
    { key: 'arp8',   label: 'Arp 8',  defaultChannel: 3, defaultEnabled: false,  gmProgram: 14, color: '#3b82f6' },

    // 5 Bass Foundation Tracks -> Channel 4 (Bass 1 enabled by default)
    { key: 'bass1',     label: 'Bass 1 (Root)',    defaultChannel: 4, defaultEnabled: true,  gmProgram: 33, color: '#f59e0b' },
    { key: 'bass2',     label: 'Bass 2 (Octave)',  defaultChannel: 4, defaultEnabled: false,  gmProgram: 34, color: '#d97706' },
    { key: 'bass3',     label: 'Bass 3 (Sub)',     defaultChannel: 4, defaultEnabled: false,  gmProgram: 38, color: '#b45309' },
    { key: 'bass4',     label: 'Bass 4 (Drive)',   defaultChannel: 4, defaultEnabled: false,  gmProgram: 39, color: '#92400e' },
    { key: 'bass5',     label: 'Bass 5 (Pulse)',   defaultChannel: 4, defaultEnabled: false,  gmProgram: 40, color: '#78350f' },

    // 5 Bass Arpeggiator Tracks -> Channel 5 (Bass Arp 1 enabled by default)
    { key: 'bass_arp1', label: 'Bass Arp 1', defaultChannel: 5, defaultEnabled: true,  gmProgram: 38, color: '#8b5cf6' },
    { key: 'bass_arp2', label: 'Bass Arp 2', defaultChannel: 5, defaultEnabled: false,  gmProgram: 39, color: '#7c3aed' },
    { key: 'bass_arp3', label: 'Bass Arp 3', defaultChannel: 5, defaultEnabled: false,  gmProgram: 35, color: '#6d28d9' },
    { key: 'bass_arp4', label: 'Bass Arp 4', defaultChannel: 5, defaultEnabled: false,  gmProgram: 36, color: '#5b21b6' },
    { key: 'bass_arp5', label: 'Bass Arp 5', defaultChannel: 5, defaultEnabled: false,  gmProgram: 37, color: '#4c1d95' },

    // 5 Ambient Pads -> Channel 6 (Pad 1 enabled by default)
    { key: 'pad1',      label: 'Pad 1 (Warm)',    defaultChannel: 6, defaultEnabled: true,  gmProgram: 89, color: '#14b8a6' },
    { key: 'pad2',      label: 'Pad 2 (Sweep)',   defaultChannel: 6, defaultEnabled: false,  gmProgram: 90, color: '#0d9488' },
    { key: 'pad3',      label: 'Pad 3 (Choir)',   defaultChannel: 6, defaultEnabled: false,  gmProgram: 91, color: '#0f766e' },
    { key: 'pad4',      label: 'Pad 4 (Poly)',    defaultChannel: 6, defaultEnabled: false,  gmProgram: 92, color: '#115e59' },
    { key: 'pad5',      label: 'Pad 5 (Halo)',    defaultChannel: 6, defaultEnabled: false,  gmProgram: 95, color: '#134e4a' },

    // 5 Drum Kits, all on channel 10: they send GM percussion KEYS
    // (GM_DRUM_NOTES), which a GM device plays as drums only there.
    { key: 'drum1_kick',  label: 'Drum 1 Kick',  defaultChannel: 10, defaultEnabled: true, gmProgram: 0, color: '#f43f5e' },
    { key: 'drum1_snare', label: 'Drum 1 Snare', defaultChannel: 10, defaultEnabled: true, gmProgram: 0, color: '#f43f5e' },
    { key: 'drum1_hat',   label: 'Drum 1 Hat',   defaultChannel: 10, defaultEnabled: true, gmProgram: 0, color: '#f43f5e' },

    { key: 'drum2_kick',  label: 'Drum 2 Kick',  defaultChannel: 10, defaultEnabled: true, gmProgram: 0, color: '#fb7185' },
    { key: 'drum2_snare', label: 'Drum 2 Snare', defaultChannel: 10, defaultEnabled: true, gmProgram: 0, color: '#fb7185' },
    { key: 'drum2_hat',   label: 'Drum 2 Hat',   defaultChannel: 10, defaultEnabled: true, gmProgram: 0, color: '#fb7185' },

    { key: 'drum3_kick',  label: 'Drum 3 Kick',  defaultChannel: 10, defaultEnabled: true, gmProgram: 0, color: '#fda4af' },
    { key: 'drum3_snare', label: 'Drum 3 Snare', defaultChannel: 10, defaultEnabled: true, gmProgram: 0, color: '#fda4af' },
    { key: 'drum3_hat',   label: 'Drum 3 Hat',   defaultChannel: 10, defaultEnabled: true, gmProgram: 0, color: '#fda4af' },

    { key: 'drum4_kick',  label: 'Drum 4 Kick',  defaultChannel: 10, defaultEnabled: true, gmProgram: 0, color: '#fecdd3' },
    { key: 'drum4_snare', label: 'Drum 4 Snare', defaultChannel: 10, defaultEnabled: true, gmProgram: 0, color: '#fecdd3' },
    { key: 'drum4_hat',   label: 'Drum 4 Hat',   defaultChannel: 10, defaultEnabled: true, gmProgram: 0, color: '#fecdd3' },

    { key: 'drum5_kick',  label: 'Drum 5 Kick',  defaultChannel: 10, defaultEnabled: true, gmProgram: 0, color: '#ffe4e6' },
    { key: 'drum5_snare', label: 'Drum 5 Snare', defaultChannel: 10, defaultEnabled: true, gmProgram: 0, color: '#ffe4e6' },
    { key: 'drum5_hat',   label: 'Drum 5 Hat',   defaultChannel: 10, defaultEnabled: true, gmProgram: 0, color: '#ffe4e6' }
];

// General MIDI percussion key map (GM plays these as drums on channel 10)
export const GM_DRUM_NOTES = {
    kick:  36, // C1  Bass Drum 1
    snare: 38, // D1  Acoustic Snare
    hat:   42  // F#1 Closed Hi-Hat
};

const NOTE_ON = 0x90;
const NOTE_OFF = 0x80;
const PROGRAM_CHANGE = 0xC0;
const CONTROL_CHANGE = 0xB0;
const CC_ALL_SOUND_OFF = 120;
const CC_ALL_NOTES_OFF = 123;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export class MidiOutController {
    /**
     * @param {object} opts
     * @param {() => (AudioContext|null)} opts.getAudioContext - late-bound accessor,
     *        because the AudioContext does not exist until the user starts playback.
     * @param {(status: object) => void} [opts.onStatusChange] - UI refresh callback.
     */
    constructor({ getAudioContext, onStatusChange } = {}) {
        this.getAudioContext = getAudioContext || (() => null);
        this.onStatusChange = onStatusChange || (() => {});

        this.access = null;
        this.output = null;
        this.outputId = null; // 'all', specific device ID, or null
        this.enabled = false;
        this.statusText = 'MIDI off';
        this.sendProgramChanges = true;

        // Per-part routing config
        this.parts = {};
        MIDI_PARTS.forEach(p => {
            this.parts[p.key] = {
                channel: p.defaultChannel,
                enabled: p.defaultEnabled,
                velocity: 100,
                outputId: 'default' // 'default' (uses global device selection), 'all', or specific output device ID
            };
        });

        // channel -> Set of note numbers currently sounding, for a reliable panic
        this.activeNotes = new Map();
    }

    static isSupported() {
        return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
    }

    /**
     * Web MIDI needs a secure context. localhost counts as secure, so the bundled
     * run.py server works; a plain http:// LAN address will not.
     */
    static isSecureContextOk() {
        return typeof window === 'undefined' ? true : window.isSecureContext !== false;
    }

    async enable() {
        if (!MidiOutController.isSupported()) {
            this.statusText = 'Web MIDI not supported in this browser';
            this.onStatusChange(this.getStatus());
            return false;
        }
        if (!MidiOutController.isSecureContextOk()) {
            this.statusText = 'Web MIDI needs https or localhost';
            this.onStatusChange(this.getStatus());
            return false;
        }

        try {
            this.access = await navigator.requestMIDIAccess({ sysex: false });
        } catch (err) {
            this.statusText = `MIDI access denied (${err && err.name ? err.name : 'error'})`;
            this.onStatusChange(this.getStatus());
            return false;
        }

        // Re-scan on hot-plug so devices appearing later are picked up.
        this.access.onstatechange = () => this.refreshOutputs();

        this.enabled = true;
        this.refreshOutputs();

        const outputs = this.getAvailableOutputs();
        if (outputs.length === 0) {
            this.statusText = 'MIDI on, but no output device found';
            this.onStatusChange(this.getStatus());
            return true;
        }

        this.updateStatusText();
        if (this.sendProgramChanges) this.sendAllProgramChanges();
        this.onStatusChange(this.getStatus());
        return true;
    }

    disable() {
        this.panic();
        this.enabled = false;
        if (this.access) this.access.onstatechange = null;
        this.output = null;
        this.statusText = 'MIDI off';
        this.onStatusChange(this.getStatus());
    }

    getAvailableOutputs() {
        if (!this.access) return [];
        return Array.from(this.access.outputs.values());
    }

    listOutputs() {
        return this.getAvailableOutputs()
            .map(o => ({ id: o.id, name: o.name || o.id, manufacturer: o.manufacturer || '' }));
    }

    updateStatusText() {
        const outputs = this.getAvailableOutputs();
        if (!this.enabled) {
            this.statusText = 'MIDI off';
        } else if (outputs.length === 0) {
            this.statusText = 'MIDI on, but no output device found';
        } else if (this.outputId === 'all') {
            this.statusText = `MIDI on: All outputs (${outputs.length})`;
        } else if (this.output) {
            this.statusText = `MIDI on: ${this.output.name}`;
        } else {
            this.statusText = 'MIDI on (custom routing)';
        }
    }

    refreshOutputs() {
        if (!this.access) return;
        const outputs = this.getAvailableOutputs();

        if (this.outputId === 'all') {
            this.output = null;
        } else {
            let next = outputs.find(o => o.id === this.outputId) || outputs[0] || null;
            this.output = next;
            if (next && this.outputId !== next.id) {
                this.outputId = next.id;
            }
        }

        this.updateStatusText();
        if (this.enabled && outputs.length > 0 && this.sendProgramChanges) {
            this.sendAllProgramChanges();
        }
        this.onStatusChange(this.getStatus());
    }

    setOutput(id) {
        if (!this.access) return;
        this.panic();
        this.outputId = id;
        const outputs = this.getAvailableOutputs();
        if (id === 'all') {
            this.output = null;
        } else {
            this.output = outputs.find(o => o.id === id) || null;
            if (this.output) this.outputId = this.output.id;
        }
        this.updateStatusText();
        if (this.enabled && this.sendProgramChanges) this.sendAllProgramChanges();
        this.onStatusChange(this.getStatus());
    }

    setPartOutput(partKey, outputId) {
        const part = this.parts[partKey];
        if (!part) return;
        this.panicChannel(part.channel);
        part.outputId = outputId;
        if (this.sendProgramChanges) this.sendProgramChangeFor(partKey);
        this.onStatusChange(this.getStatus());
    }

    setPartChannel(partKey, channel) {
        const part = this.parts[partKey];
        if (!part) return;
        this.panicChannel(part.channel);
        part.channel = clamp(parseInt(channel, 10) || 1, 1, 16);
        if (this.sendProgramChanges) this.sendProgramChangeFor(partKey);
        this.onStatusChange(this.getStatus());
    }

    setPartEnabled(partKey, isEnabled) {
        const part = this.parts[partKey];
        if (!part) return;
        if (!isEnabled) this.panicChannel(part.channel);
        part.enabled = !!isEnabled;
        // A part switched on takes its channel's program, so the device plays
        // the voice of the part now sounding rather than the last one walked.
        if (part.enabled && this.sendProgramChanges) this.sendProgramChangeFor(partKey);
        this.onStatusChange(this.getStatus());
    }

    setPartVelocity(partKey, velocity) {
        const part = this.parts[partKey];
        if (!part) return;
        part.velocity = clamp(parseInt(velocity, 10) || 0, 1, 127);
    }

    setSendProgramChanges(flag) {
        this.sendProgramChanges = !!flag;
        if (this.sendProgramChanges) this.sendAllProgramChanges();
    }

    getStatus() {
        return {
            supported: MidiOutController.isSupported(),
            enabled: this.enabled,
            statusText: this.statusText,
            outputs: this.listOutputs(),
            outputId: this.outputId,
            parts: this.parts,
            sendProgramChanges: this.sendProgramChanges
        };
    }

    /**
     * Bridge AudioContext.currentTime -> performance.now() domain.
     * getOutputTimestamp() gives a matched pair of the two clocks and is the
     * accurate route; the fallback assumes they are sampled closely enough
     * together, which is true within a millisecond or so.
     */
    toPerformanceTime(audioTime) {
        const ctx = this.getAudioContext();
        if (!ctx) return performance.now();

        if (typeof ctx.getOutputTimestamp === 'function') {
            const ts = ctx.getOutputTimestamp();
            if (ts && typeof ts.contextTime === 'number' && typeof ts.performanceTime === 'number') {
                return ts.performanceTime + (audioTime - ts.contextTime) * 1000;
            }
        }
        return performance.now() + (audioTime - ctx.currentTime) * 1000;
    }

    isLive() {
        return this.enabled && this.getAvailableOutputs().length > 0;
    }

    getTargetOutputsForPart(partKey) {
        const allOutputs = this.getAvailableOutputs();
        if (!this.enabled || allOutputs.length === 0) return [];

        const part = partKey ? this.parts[partKey] : null;
        const targetId = (part && part.outputId !== 'default') ? part.outputId : this.outputId;

        if (targetId === 'all') {
            return allOutputs;
        }
        if (targetId) {
            const found = allOutputs.find(o => o.id === targetId);
            if (found) return [found];
        }
        // Fallback to default output or first output
        if (this.output) return [this.output];
        return allOutputs.slice(0, 1);
    }

    sendToOutputs(outputs, bytes, timeMs) {
        outputs.forEach(out => {
            try {
                out.send(bytes, timeMs);
            } catch (err) {
                console.warn('[midiOut] send failed for device', out.name, err, bytes);
            }
        });
    }

    send(bytes, timeMs, partKey = null) {
        const targets = this.getTargetOutputsForPart(partKey);
        this.sendToOutputs(targets, bytes, timeMs);
    }

    trackNote(channel, note) {
        if (!this.activeNotes.has(channel)) this.activeNotes.set(channel, new Set());
        this.activeNotes.get(channel).add(note);
    }

    /**
     * Play a pitched note on a named part.
     *
     * @param {string} partKey  - one of MIDI_PARTS keys
     * @param {number} midiNote - MIDI note number
     * @param {number} audioTime - AudioContext time the audio voice starts
     * @param {number} durationSec
     * @param {number} [accent=1] - 0..1 relative dynamics, scales the part velocity
     */
    playNote(partKey, midiNote, audioTime, durationSec, accent = 1) {
        if (!this.isLive()) return;
        const part = this.parts[partKey];
        if (!part || !part.enabled) return;

        // The voicing cleaner can push notes above the MIDI range by stacking
        // octaves; sending a byte > 127 throws and would kill the playback step.
        const note = Math.round(midiNote);
        if (note < 0 || note > 127) return;

        const velocity = clamp(Math.round(part.velocity * clamp(accent, 0, 1)), 1, 127);
        const ch = part.channel - 1;
        const onAt = this.toPerformanceTime(audioTime);
        const offAt = onAt + Math.max(10, durationSec * 1000);

        this.send([NOTE_ON | ch, note, velocity], onAt, partKey);
        this.send([NOTE_OFF | ch, note, 0], offAt, partKey);
        this.trackNote(part.channel, note);
    }

    /**
     * Play a drum hit on a specific drum kit (1..5), mapped to GM percussion notes.
     */
    playDrum(type, audioTime, accent = 1, kitNum = 1) {
        const note = GM_DRUM_NOTES[type];
        if (note === undefined) return;
        const partKey = `drum${kitNum}_${type}`;
        this.playNote(partKey, note, audioTime, 0.04, accent);
    }

    sendProgramChangeFor(partKey) {
        if (!this.isLive()) return;
        const part = this.parts[partKey];
        const meta = MIDI_PARTS.find(p => p.key === partKey);
        if (!part || !meta || !part.enabled) return;
        // Channel 10 is percussion; a program change there selects a kit, which
        // we leave alone so the user's own kit choice survives.
        if (part.channel === 10) return;
        this.send([PROGRAM_CHANGE | (part.channel - 1), meta.gmProgram], performance.now(), partKey);
    }

    sendAllProgramChanges() {
        MIDI_PARTS.forEach(p => this.sendProgramChangeFor(p.key));
    }

    panicChannel(channel) {
        const allOutputs = this.getAvailableOutputs();
        if (allOutputs.length === 0) return;
        const now = performance.now();
        const ch = channel - 1;

        // Explicit note-offs first: some hardware ignores the CC messages.
        const sounding = this.activeNotes.get(channel);
        if (sounding) {
            sounding.forEach(note => this.sendToOutputs(allOutputs, [NOTE_OFF | ch, note, 0], now));
            sounding.clear();
        }
        this.sendToOutputs(allOutputs, [CONTROL_CHANGE | ch, CC_ALL_NOTES_OFF, 0], now);
        this.sendToOutputs(allOutputs, [CONTROL_CHANGE | ch, CC_ALL_SOUND_OFF, 0], now);
    }

    /**
     * Stop everything immediately on ALL connected outputs, including note-offs
     * already queued in the MIDI subsystem for the future.
     */
    panic() {
        const allOutputs = this.getAvailableOutputs();
        if (allOutputs.length === 0) return;
        allOutputs.forEach(out => {
            if (typeof out.clear === 'function') {
                try { out.clear(); } catch (err) { /* not implemented everywhere */ }
            }
        });

        const channels = new Set(MIDI_PARTS.map(p => this.parts[p.key].channel));
        this.activeNotes.forEach((_notes, ch) => channels.add(ch));
        channels.forEach(ch => this.panicChannel(ch));
        this.activeNotes.clear();
    }
}

