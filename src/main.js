// Part of the APK.audio project — http://APK.audio — made by Anthony Kuzub
// MIT Licence. Free, for everyone, for ever. Full text in LICENSE at the root.
/**
 * Tune Of Day — the state coordinator.
 * ---------------------------------------------------------------------------
 * Owns the single `state` object every other module reads and thirteen of them
 * write to. There is no store, no framework and no change event: `state` is a
 * plain object handed out by reference, so a module that receives it can edit
 * it in place, and two functions here recompute the music from it:
 * `updateMusicStateFromTime()` turns the seed into every seeded setting, then
 * calls `updateMusicTheory()`, which writes the derived block.
 *
 * THE SEEDING RULE, and it is the whole point of the app. `state.date`,
 * `state.hour` and `state.minute` are the seed: the same three values always
 * yield the same tune, and moving either clock hand or the calendar must go
 * through the handlers here so that `updateMusicStateFromTime()` runs. Nothing else may write
 * those three — a module that sets `state.hour` directly changes the seed
 * without recomputing, and the interface then shows one composition while the
 * engines play another.
 *
 * WHO MAY WRITE WHAT. The settings panels and tabs own their own keys (`arp1*`,
 * `drum*`, `volume*Boost`, `genre`, `chordSize`, …) and may set them freely;
 * they must then call back through `updateMusicTheory()` rather than touching the
 * derived block. The derived block — `derivedBpm`, `vibe`, `scaleMode`,
 * `activeKeyIndex`, `keyName`, `chords`, `dynamicArpStyles` — is written HERE
 * and nowhere else: it is the output of `computeChords()` and `getArpStyles()`,
 * and anything that assigns to it is overwritten on the next recompute.
 *
 * Not everything is seeded: rests in three of the rest modes, the
 * note picked from a chord and the ±2.5 ms humanize use Math.random() in
 * playArpeggiator(), so two plays of the same seed differ in detail.
 *
 * The interface is built procedurally by `layout.js`, so there is no markup to
 * read: this file plus that one are the whole surface.
 */
import { ClockController } from './clock.js';
import { SoundEngine } from './sound.js';
import { DrumEngine } from './drums.js';
import { computeChords, MODULATION_SEQUENCE, PROGRESSION_VARIANTS } from './chords.js';
import { getArpStyles } from './arpeggiator.js';
import { StyleController } from './style.js';
import { buildLayout, LISTS } from './layout.js';

// Import sub-tabs classes
import { TabMatrix } from './tabMatrix.js';
import { TabKeyboard } from './tabKeyboard.js';
import { TabSettings } from './tabSettings.js';
import { SaveItController } from './saveIt.js';
import { MidiOutController } from './midiOut.js';

/* What this app takes in, puts out and lets you control — the ? / F1 panel of
   the shared softapp client (vendor/apk-softapp), when the page loaded it. */
if (typeof window !== 'undefined' && window.APKSoftapp) window.APKSoftapp.describe({
    name: 'Tune Of Day',
    does: 'A tune seeded by the date and time: the same day, hour and minute always give the same chords, arpeggios and drums.',
    inputs: [
        { name: 'Seed', from: 'the clock hands (drag) and the calendar date; starts at now' },
        { name: 'Style settings', from: 'genre, progression, key, vibe, chord size/voicing, arpeggiator and drum pickers' }
    ],
    outputs: [
        { name: 'Sound', to: "this browser's audio output (Web Audio synth and drums)", kind: 'audio' },
        { name: 'MIDI', to: 'a Web MIDI output you pick, or all of them, per part channel', kind: 'midi' },
        { name: 'Chord now', to: 'the bench bus, each chord as it plays (the Guitar Chord Tab Maker follows it)', kind: 'bus', topic: 'APK.audio/Gui/Chords/TuneOfDay/Now' },
        { name: 'Settings file', to: 'tune-of-day-settings-<time>.json download (SAVE SETTINGS)', kind: 'file' },
        { name: 'Recreation text', to: 'the summary box under SAVE SETTINGS, with a Copy button' }
    ],
    controls: [
        { name: 'Engage', how: 'click the splash button to start (a browser needs a click before sound)' },
        { name: 'Clock hands', how: 'drag the hour or minute hand; AM/PM toggles; the calendar picks the date' },
        { name: 'Lock', how: 'the lock button freezes the seed so the clock stops moving it' },
        { name: '4 / 8 / 16 bars', how: 'start or stop the loop of that length' },
        { name: 'Tabs', how: 'Matrix, Keyboard and Settings (mixer channels, MIDI routing)' },
        { name: 'Enable MIDI / Panic', how: 'Settings > MIDI: turn Web MIDI on/off, pick the output; Panic sends all-notes-off' },
        { name: 'SAVE SETTINGS', how: 'locks the seed, shows the recreation text and downloads the settings .json' }
    ],
    problems: ['unsupported_browser', 'permission_denied', 'device_unreachable', 'script_error']
});

/* Each chord as it plays, on the bench bus — Gui/Chords/TuneOfDay/Now (live,
   not retained): { name, notes (MIDI), step, steps, key, bpm }. The Guitar Chord
   Tab Maker follows it. Off the bench (no APKBus, no broker) it sends nothing. */
const chordBus = (() => {
    const S = typeof window !== 'undefined' ? window.APKSoftapp : null;
    const C = typeof window !== 'undefined' ? window.APKContracts : null;
    let link = null;
    let topic = null;
    try { topic = C ? C.Topics.gui.topic(['Chords', 'TuneOfDay', 'Now']) : null; } catch (e) { topic = null; }
    if (S && typeof S.bus === 'function' && topic && window.APKBus) {
        S.bus({ clientId: 'tune-of-day-' + Math.random().toString(16).slice(2) }).then((l) => { link = l; });
    }
    return {
        send(st, loop, notes) {
            if (!link || !topic || !loop) return;
            link.publish(topic, JSON.stringify({
                name: (loop.preciseChords || [])[st.currentStepIndex] || null,
                notes: Array.isArray(notes) ? notes : [],
                step: st.currentStepIndex,
                steps: (loop.chords || []).length,
                key: st.keyName || null,
                bpm: st.derivedBpm
            }));
        }
    };
})();

// Central State Coordinator
const initialDate = new Date();
const initialYear = initialDate.getFullYear();
const initialMonth = String(initialDate.getMonth() + 1).padStart(2, '0');
const initialDay = String(initialDate.getDate()).padStart(2, '0');

const state = {
    hour: initialDate.getHours(),
    minute: initialDate.getMinutes(),
    date: `${initialYear}-${initialMonth}-${initialDay}`, // Current date seed
    activeEngineMode: '16',
    currentStepIndex: 0,
    rotationCounter: 0,
    currentModulationIndex: 0,
    accumulatedKeyOffset: 0,
    
    // Computed music theory state
    derivedBpm: 60,
    vibe: '',
    scaleMode: 'major',
    activeKeyIndex: 0,
    keyName: '',
    chords: {
        loop4: { chords: [], names: [], preciseChords: [] },
        loop8: { chords: [], names: [], preciseChords: [] },
        loop16: { chords: [], names: [], preciseChords: [] },
    },
    
    // Procedural arpeggiator patterns
    dynamicArpStyles: [],
    
    // Active UI configuration settings
    genre: 'pop',
    progressionVariant: 0,
    chordSize: 3,
    chordVoicingFlavor: '7th',
    hatGroove: 'straight_8',
    arrangementCutStyle: 'dead_stop',
    volumeBoost: 1.0,
    breakStatusText: 'Normal Loop Running',

    // Mixer Boost Levels
    volumeChordBoost: 2.0,
    volumeArp1Boost: 0.5,
    volumeArp2Boost: 0.5,
    volumeArp3Boost: 0.5,
    volumeArp4Boost: 0.5,
    volumeArp5Boost: 0.5,
    volumeArp6Boost: 0.5,
    volumeArp7Boost: 0.5,
    volumeArp8Boost: 0.5,
    volumeDrumBoost: 1.75,

    // Drum Custom Parameters
    kickPattern: 'four_on_floor',
    snarePattern: 'backbeat',
    drumKickVolume: 1.0,
    drumSnareVolume: 1.0,
    drumHatVolume: 1.0,

    // Arpeggiators 1 through 8 custom parameters
    arp1Voicing: 'single', arp1StyleIndex: 0, arp1Mode: 'up', arp1Pattern: 'straight', arp1Rest: 'none', arp1Latch: false, arp1Gate: 0.6, arp1Swing: 0, arp1NoteCount: 8,
    arp2Voicing: 'single', arp2StyleIndex: 0, arp2Mode: 'up', arp2Pattern: 'straight', arp2Rest: 'none', arp2Latch: false, arp2Gate: 0.6, arp2Swing: 0, arp2NoteCount: 8,
    arp3Voicing: 'single', arp3StyleIndex: 0, arp3Mode: 'up', arp3Pattern: 'straight', arp3Rest: 'none', arp3Latch: false, arp3Gate: 0.6, arp3Swing: 0, arp3NoteCount: 8,
    arp4Voicing: 'single', arp4StyleIndex: 0, arp4Mode: 'up', arp4Pattern: 'straight', arp4Rest: 'none', arp4Latch: false, arp4Gate: 0.6, arp4Swing: 0, arp4NoteCount: 8,
    arp5Voicing: 'single', arp5StyleIndex: 0, arp5Mode: 'up', arp5Pattern: 'straight', arp5Rest: 'none', arp5Latch: false, arp5Gate: 0.6, arp5Swing: 0, arp5NoteCount: 8,
    arp6Voicing: 'single', arp6StyleIndex: 0, arp6Mode: 'up', arp6Pattern: 'straight', arp6Rest: 'none', arp6Latch: false, arp6Gate: 0.6, arp6Swing: 0, arp6NoteCount: 8,
    arp7Voicing: 'single', arp7StyleIndex: 0, arp7Mode: 'up', arp7Pattern: 'straight', arp7Rest: 'none', arp7Latch: false, arp7Gate: 0.6, arp7Swing: 0, arp7NoteCount: 8,
    arp8Voicing: 'single', arp8StyleIndex: 0, arp8Mode: 'up', arp8Pattern: 'straight', arp8Rest: 'none', arp8Latch: false, arp8Gate: 0.6, arp8Swing: 0, arp8NoteCount: 8,

    isLocked: false,
    selectedKey: 'auto',
    selectedVibe: 'auto',
};

let playbackTimeout = null;
let keyboardPreviewTimeout = null;

// Render layout framework
buildLayout(document.getElementById('app'));

// MIDI output mirror. The AudioContext accessor is late-bound because the
// context is not created until the user starts playback.
const midiOut = new MidiOutController({
    getAudioContext: () => chordEngine.audioCtx
});

// Instantiate modular sub-tabs controllers
const tabMatrix = new TabMatrix(document.getElementById('tab-matrix-container'));
const tabKeyboard = new TabKeyboard(document.getElementById('tab-keyboard-container'));
const tabSettings = new TabSettings(document.getElementById('tab-settings-container'), midiOut);
const saveIt = new SaveItController(document.getElementById('save-it-container'));

// Bind sticky south footer SAVE SETTINGS button
const saveSettingsBtn = document.getElementById('save-settings-btn');
if (saveSettingsBtn) {
    saveSettingsBtn.addEventListener('click', () => {
        // 1. Lock settings so clock movements won't overwrite current state
        state.isLocked = true;
        clockController.setLocked(true);
        const lockBtn = document.getElementById('clock-lock-btn');
        if (lockBtn) {
            lockBtn.classList.add('active');
            lockBtn.setAttribute('aria-pressed', 'true');
        }
        if (calendarInput) calendarInput.disabled = true;

        // 2. Refresh text schema container
        saveIt.update(state);
        const container = document.getElementById('save-it-container');
        if (container) {
            container.style.display = 'block';
            container.setAttribute('aria-hidden', 'false');
            const title = document.getElementById('footer-title');
            if (title) title.setAttribute('aria-expanded', 'true');
            container.scrollIntoView({ behavior: 'smooth' });
        }

        // 3. Export timestamped JSON settings file download
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const filename = `tune-of-day-settings-${timestamp}.json`;
        const exportData = {
            timestamp: new Date().toISOString(),
            locked: true,
            state: Object.assign({}, state, { dynamicArpStyles: undefined }),
            midiStatus: midiOut.getStatus()
        };

        const jsonStr = JSON.stringify(exportData, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        // 4. UI visual feedback
        const origText = saveSettingsBtn.innerText;
        saveSettingsBtn.innerText = 'LOCKED & EXPORTED! ✓';
        saveSettingsBtn.style.background = '#34d399';
        setTimeout(() => {
            saveSettingsBtn.innerText = origText;
            saveSettingsBtn.style.background = '';
        }, 2500);
    });
}

// Bound after construction so the status callback never touches tabSettings
// while it is still in its temporal dead zone.
midiOut.onStatusChange = (status) => tabSettings.updateMidiStatus(status);

// Setup separate engines for Chords and 8 Arpeggiators
const chordEngine = new SoundEngine();
const arpEngines = {};
for (let i = 1; i <= 8; i++) {
    arpEngines[i] = new SoundEngine();
}
const drumEngine = new DrumEngine(chordEngine, midiOut);

// Select DOM display components (persistent top section)
const calendarInput = document.getElementById('calendar-input');
const btn4 = document.getElementById('loop-4-btn');
const btn8 = document.getElementById('loop-8-btn');
const btn16 = document.getElementById('loop-16-btn');

const styleController = new StyleController({
    genreSelectId: 'genre-select',
    progressionVariantSelectId: 'progression-variant-select',
    hatSelectId: 'hat-groove-select',
    arp1VoicingSelectId: 'arp1-voicing-select',
    arp2VoicingSelectId: 'arp2-voicing-select',
    arpStyleSelectId: 'arp-style-select',
    arpStyle2SelectId: 'arp-style-2-select',
    cutSelectId: 'structural-cut-select',
    chordSizeSelectId: 'chord-size-select',
    chordVoicingSelectId: 'chord-voicing-select',
    volumeBoostId: 'volume-boost',
    onChange: (key, val) => {
        state[key] = val;
        if (key === 'genre') {
            state.progressionVariant = 0;
            const variants = PROGRESSION_VARIANTS[state.genre] || [];
            styleController.updateProgressionVariantOptions(variants, state.progressionVariant);
            updateMusicTheory();
        } else {
            updateMusicTheory();
        }
    }
});

// Update initial settings values into central state
Object.assign(state, styleController.state);

const clockController = new ClockController({
    svgId: 'clock-svg',
    hourHandId: 'hour-hand',
    minuteHandId: 'minute-hand',
    digitalTimeId: 'digital-time',
    ampmBtnId: 'ampm-toggle-btn',
    initialHour: state.hour,
    initialMinute: state.minute,
    onTimeChange: (h, m) => {
        // Detect midnight carry over
        if (state.hour === 23 && h === 0) {
            changeDateByDays(1);
        } else if (state.hour === 0 && h === 23) {
            changeDateByDays(-1);
        }
        state.hour = h;
        state.minute = m;
        updateMusicStateFromTime();
    }
});

const lockBtn = document.getElementById('clock-lock-btn');
if (lockBtn) {
    lockBtn.addEventListener('click', () => {
        state.isLocked = !state.isLocked;
        clockController.setLocked(state.isLocked);
        lockBtn.setAttribute('aria-pressed', String(state.isLocked));
        if (state.isLocked) {
            lockBtn.classList.add('active');
            if (calendarInput) calendarInput.disabled = true;
        } else {
            lockBtn.classList.remove('active');
            if (calendarInput) calendarInput.disabled = false;
        }
    });
}

function changeDateByDays(days) {
    const d = new Date(state.date);
    d.setDate(d.getDate() + days);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    state.date = `${year}-${month}-${day}`;
    if (calendarInput) {
        calendarInput.value = state.date;
    }
}

function updateLoopButtonUI() {
    [btn4, btn8, btn16].forEach(b => { 
        if (b) {
            b.classList.remove('active'); 
            b.innerText = b.innerText.replace("Stop", "Loop");
        }
    });
    
    let activeBtn = btn16;
    if (state.activeEngineMode === '4') activeBtn = btn4;
    else if (state.activeEngineMode === '8') activeBtn = btn8;
    
    if (activeBtn) {
        activeBtn.classList.add('active');
        activeBtn.innerText = activeBtn.innerText.replace("Loop", "Stop");
    }
}

function updateMusicStateFromTime() {
    // If locked, preserve existing customized parameters
    if (state.isLocked) return;

    // 1. Rebuild date-seeded arp styles
    state.dynamicArpStyles = getArpStyles(state.date, state.minute);

    // 2. Compute seeds based on state.hour, state.minute, and state.date
    let dateSeed = 0;
    const sanitizedDate = state.date.replace(/-/g, "");
    for (let char of sanitizedDate) {
        dateSeed += parseInt(char) || 0;
    }
    const h = state.hour;
    const m = state.minute;

    const genreOptions = ['pop', 'rock', 'country', 'rap', 'blues', 'lofi'];
    const genreIdx = (h * 7 + m * 13 + dateSeed) % genreOptions.length;
    state.genre = genreOptions[genreIdx];

    // Rebuild variant dropdown options for the seeded genre
    const variants = PROGRESSION_VARIANTS[state.genre] || [];
    state.progressionVariant = (h * 11 + m * 17 + dateSeed) % variants.length;
    styleController.updateProgressionVariantOptions(variants, state.progressionVariant);

    const loopOptions = ['4', '8', '16'];
    const loopIdx = (h * 29 + m * 7 + dateSeed) % loopOptions.length;
    state.activeEngineMode = loopOptions[loopIdx];

    const hatOptions = ['straight_8', 'trap_rolls', 'offbeat_disco', 'shuffle', 'muted'];
    const hatIdx = (h * 13 + m * 31 + dateSeed) % hatOptions.length;
    state.hatGroove = hatOptions[hatIdx];

    const sizes = [3, 4, 5];
    state.chordSize = sizes[(h * 17 + m * 29 + dateSeed) % sizes.length];

    const flavors = ['7th', '6th'];
    state.chordVoicingFlavor = flavors[(h * 23 + m * 31 + dateSeed) % flavors.length];

    // Seed custom arpeggiator parameters dynamically from time
    const modes = LISTS.arpModes.map(mode => mode.value);
    const patterns = LISTS.arpPatternStyles.map(pat => pat.value);
    const rests = LISTS.arpRests.map(r => r.value);
    const kickPats = LISTS.kickPatterns.map(p => p.value);
    const snarePats = LISTS.snarePatterns.map(p => p.value);
    const voicings = LISTS.voicingModes.map(v => v.value);

    // Seed Arp 1 through Arp 8 styles and parameters
    for (let i = 1; i <= 8; i++) {
        const prime1 = 13 + i * 7;
        const prime2 = 17 + i * 11;
        state[`arpStyle${i}Index`] = (h * prime1 + m * prime2 + dateSeed) % state.dynamicArpStyles.length;
        state[`arp${i}Voicing`] = voicings[(h * (3 + i) + m * (5 + i) + dateSeed) % voicings.length];
        state[`arp${i}Mode`] = modes[(h * (7 + i) + m * (3 + i) + dateSeed) % modes.length];
        state[`arp${i}Pattern`] = patterns[(h * (11 + i) + m * (5 + i) + dateSeed) % patterns.length];
        state[`arp${i}Rest`] = rests[(h * (23 + i) + m * (11 + i) + dateSeed) % rests.length];
        state[`arp${i}Latch`] = ((h * (13 + i) + m * (17 + i) + dateSeed) % 5 === 0);
        state[`arp${i}Gate`] = parseFloat((0.3 + ((h * (17 + i) + m * (23 + i) + dateSeed) % 10) * 0.1).toFixed(2));
        state[`arp${i}Swing`] = ((h * (19 + i) + m * (29 + i) + dateSeed) % 4) * 15;
    }

    // Seed drum patterns dynamically
    state.kickPattern = kickPats[(h * 5 + m * 17 + dateSeed) % kickPats.length];
    state.snarePattern = snarePats[(h * 7 + m * 13 + dateSeed) % snarePats.length];

    // Sync all dropdown selections in StyleController
    styleController.syncStateToUI(state);

    // 3. Update music theory and chord loops
    updateMusicTheory();

    // 4. Update the Loop standard button active highlights
    updateLoopButtonUI();
}

function updateMusicTheory() {
    const musicInfo = computeChords(state);
    state.derivedBpm = musicInfo.derivedBpm;
    state.vibe = musicInfo.vibe;
    state.scaleMode = musicInfo.scaleMode;
    state.activeKeyIndex = musicInfo.activeKeyIndex;
    state.keyName = musicInfo.keyName;
    state.chords.loop4 = musicInfo.loop4;
    state.chords.loop8 = musicInfo.loop8;
    state.chords.loop16 = musicInfo.loop16;

    // Rebuild arpeggiator selectors with unique disabled options
    if (state.dynamicArpStyles && state.dynamicArpStyles.length > 0) {
        if (state.arpStyleIndex === state.arpStyle2Index) {
            state.arpStyle2Index = (state.arpStyleIndex + 1) % state.dynamicArpStyles.length;
        }
        if (styleController) {
            styleController.updateArpStyleOptions(state.dynamicArpStyles, state.arpStyleIndex, state.arpStyle2Index);
            styleController.updateArpStyle2Options(state.dynamicArpStyles, state.arpStyle2Index, state.arpStyleIndex);
        }
    }

    // Refresh sub-tabs displays
    tabMatrix.update(state);
    tabSettings.populate(state);
    saveIt.update(state);
}

function playArpeggiator(
    engine,
    targetNotes,
    mode,
    pattern,
    restMode,
    gate,
    swing,
    latch,
    isFinalBar,
    now,
    stepDuration,
    voicingMode,
    arpIndex,
    stylePattern = [],
    noteCount = 8,
    customPartKey = null
) {
    // Check arrangement cut skip (latch overrides cut mutes!)
    let skipArp = false;
    if (isFinalBar && state.arrangementCutStyle !== "none" && !latch) {
        if (state.arrangementCutStyle === "dead_stop" || state.arrangementCutStyle === "diamond_decay") {
            skipArp = true;
        }
    }
    if (skipArp || mode === 'off') return;

    engine.init(false); // Disable echo/delay feedback routing!

    // Helper voice player to assign distinct instruments
    const playVoice = (note, time, duration, vol) => {
        if (arpIndex % 2 === 1) {
            engine.playWurlitzerArp(note, time, duration, vol);
        } else {
            engine.playSynthPluckArp(note, time, duration, vol);
        }
        // Mirror to MIDI. Call sites pass vol in a 0.02..0.06 band, so it is
        // normalised against that top end to preserve relative dynamics.
        const partKey = customPartKey || `arp${arpIndex}`;
        midiOut.playNote(partKey, note, time, duration, vol / 0.06);
    };

    // Determine subdivision and active steps
    let stepsCount = noteCount;
    let stepActive = Array(stepsCount).fill(1);
    let isGlitch = false;

    if (pattern === 'triplets') {
        stepsCount = Math.round(noteCount * 0.75) || 3;
        stepActive = Array(stepsCount).fill(1);
    } else if (pattern === 'syncopated') {
        stepsCount = noteCount;
        if (stepsCount === 8) {
            stepActive = [1, 0, 1, 1, 0, 1, 0, 1];
        } else {
            stepActive = [];
            for (let i = 0; i < stepsCount; i++) {
                stepActive.push(i % 3 === 1 ? 0 : 1);
            }
        }
    } else if (pattern === 'glitch') {
        stepsCount = noteCount;
        stepActive = Array(stepsCount).fill(1);
        isGlitch = true;
    }

    let baseStepDuration = stepDuration / stepsCount;

    // Build the sorted/ordered notes cycle
    let sorted = [...targetNotes].sort((a, b) => a - b);
    let noteCycle = [];
    if (mode === 'up') {
        noteCycle = sorted;
    } else if (mode === 'down') {
        noteCycle = [...sorted].reverse();
    } else if (mode === 'updown') {
        noteCycle = [...sorted];
        for (let i = sorted.length - 2; i > 0; i--) {
            noteCycle.push(sorted[i]);
        }
        if (noteCycle.length === 0) noteCycle = sorted;
    } else if (mode === 'asplayed') {
        noteCycle = targetNotes;
    } else if (mode === 'random') {
        noteCycle = targetNotes;
    } else if (mode === 'chord') {
        noteCycle = [targetNotes];
    } else if (mode === 'root') {
        noteCycle = [sorted[0]];
    }

    // Determine loop length context for Call & Response
    let totalStepsInLoop = (state.activeEngineMode === '16') ? 16 : (state.activeEngineMode === '8' ? 8 : 4);

    // Schedule each step
    for (let step = 0; step < stepsCount; step++) {
        if (stepActive[step] === 0) continue;

        // Arrangement cut Gated Hitch
        if (state.arrangementCutStyle === "gated_hitch" && isFinalBar && !latch) {
            if (step >= Math.floor(stepsCount * 0.75)) continue;
        }

        // Apply rest mode calculations
        let isRest = false;
        let stepVolumeMultiplier = 1.0;

        if (restMode === 'sparse') {
            isRest = Math.random() > 0.70; // 30% chance of rest (70% probability gate)
        } else if (restMode === 'euclidean') {
            let activeRhythm = [1, 1, 1, 1, 1, 1, 1, 1];
            if (pattern === 'triplets') {
                activeRhythm = (arpIndex === 1) ? [1, 0, 1, 1, 0, 1] : [0, 1, 1, 0, 1, 1];
            } else {
                activeRhythm = (arpIndex === 1) ? [1, 0, 1, 1, 0, 1, 1, 0] : [0, 1, 1, 0, 1, 1, 0, 1];
            }
            isRest = activeRhythm[step % activeRhythm.length] === 0;
        } else if (restMode === 'velocity_lfo') {
            // Simulated LFO threshold gating (expressive volume changes + rests)
            let lfoVal = Math.sin((state.currentStepIndex * stepsCount + step) * 0.6);
            if (lfoVal < -0.3) {
                isRest = true; // Rest below threshold
            } else {
                // Map LFO value to expressive velocity volume modifier (0.5 to 1.2)
                stepVolumeMultiplier = 0.5 + ((lfoVal + 0.3) / 1.3) * 0.7;
            }
        } else if (restMode === 'human') {
            // Randomly deletes 45% of off-beat notes
            let isOffBeat = (stepsCount === 8) ? (step % 2 === 1) : (step % 3 !== 0);
            isRest = isOffBeat && (Math.random() < 0.45);
        } else if (restMode === 'call_response') {
            // Alternates Call (first half of loop - no rests) and Response (second half - sparse rests)
            let isResponse = (state.currentStepIndex >= totalStepsInLoop / 2);
            if (isResponse) {
                isRest = Math.random() > 0.40; // 60% chance of rest in Response section
            }
        }

        if (isRest) continue;

        // Timing calculations
        let delay = step * baseStepDuration;
        
        // Swing
        if (step % 2 === 1 && swing > 0) {
            let maxSwingDelay = baseStepDuration * 0.5; // Swing up to half step duration
            delay += (swing / 100) * maxSwingDelay;
        }

        // Humanize (micro-timing deviations)
        let humanizeOffset = (Math.random() - 0.5) * 0.005; // +/- 2.5ms
        let noteTime = now + delay + humanizeOffset;

        // Pitch selection
        let notesToPlay = [];
        if (mode === 'chord') {
            notesToPlay = targetNotes;
        } else if (mode === 'random') {
            notesToPlay = [targetNotes[Math.floor(Math.random() * targetNotes.length)]];
        } else {
            let noteIdx = step;
            if (stylePattern && stylePattern.length > 0) {
                noteIdx = stylePattern[step % stylePattern.length];
            }
            // Broken chord pattern scrambles indices
            if (pattern === 'broken') {
                let brokenIndices = [0, 2, 1, 3, 4, 6, 5, 7];
                noteIdx = brokenIndices[step % brokenIndices.length];
            }
            if (noteCycle.length > 0) {
                let primaryNote = noteCycle[noteIdx % noteCycle.length];
                notesToPlay = [primaryNote];
            } else {
                notesToPlay = [60]; // Fallback
            }
        }

        // Apply octave transpositions
        notesToPlay = notesToPlay.map(note => {
            let octOffset = 0;
            if (pattern === 'octave') {
                let octs = [0, 12, 24, 12];
                octOffset = octs[step % octs.length];
            }
            // Base transposition: Arp 1 gets +12, Arp 2 gets +24
            let baseTrans = (arpIndex === 1 ? 12 : 24);
            return note + baseTrans + octOffset;
        });

        // Gate calculations
        let stepGate = gate;
        if (isGlitch) {
            if (step === 2 || step === 5) {
                stepGate = gate * 0.2;
            } else if (step === 3 || step === 7) {
                // Double-trigger (stutter)
                let stutterTime1 = noteTime;
                let stutterTime2 = noteTime + (baseStepDuration * 0.5);
                let stutterGate = gate * 0.25;
                let stutterDur = (baseStepDuration * 0.5) * stutterGate;
                
                notesToPlay.forEach(note => {
                    playVoice(note, stutterTime1, stutterDur, 0.05 * stepVolumeMultiplier);
                    playVoice(note, stutterTime2, stutterDur, 0.04 * stepVolumeMultiplier);
                });
                continue;
            }
        }

        let noteDuration = baseStepDuration * stepGate;

        // Schedule arpeggiator sounds
        notesToPlay.forEach(note => {
            playVoice(note, noteTime, noteDuration, 0.06 * stepVolumeMultiplier);
            
            // Layer modes: doubles/triples
            if (voicingMode === "doubles" || voicingMode === "triples") {
                let offset = (arpIndex === 1 ? 12 : -12);
                playVoice(note + offset, noteTime, noteDuration * 0.8, 0.03 * stepVolumeMultiplier);
            }
            if (voicingMode === "triples") {
                playVoice(note + 7, noteTime, noteDuration, 0.02 * stepVolumeMultiplier);
            }
        });
    }
}

function processPlaybackEngine() {
    if (!state.activeEngineMode) return;

    const currentLoopData = (state.activeEngineMode === '16') 
        ? state.chords.loop16 
        : (state.activeEngineMode === '8' ? state.chords.loop8 : state.chords.loop4);
    
    let totalStepsInLoop = currentLoopData.chords.length;
    if (state.currentStepIndex >= totalStepsInLoop) state.currentStepIndex = 0;

    let isFinalBarInLoop = (state.currentStepIndex === totalStepsInLoop - 1);
    let secondsPerBeat = 60 / state.derivedBpm;
    let stepDuration = secondsPerBeat * 2; 
    
    let now = chordEngine.audioCtx.currentTime + 0.02;

    let targetNotes = currentLoopData.chords[state.currentStepIndex];

    // Set volumes on individual engines based on mixer boost levels
    chordEngine.setVolume(state.volumeChordBoost);
    for (let i = 1; i <= 8; i++) {
        arpEngines[i].setVolume(state[`volumeArp${i}Boost`]);
    }

    // Refresh sub-tabs indicators
    tabMatrix.update(state);
    saveIt.update(state);
    
    // Clear any pending keyboard preview timeout
    clearTimeout(keyboardPreviewTimeout);
    
    // Render current active keys immediately
    tabKeyboard.update(state, targetNotes, null, false);
    chordBus.send(state, currentLoopData, targetNotes);

    // Schedule next chord preview halfway through step duration
    let nextStepIdx = (state.currentStepIndex + 1) % totalStepsInLoop;
    let nextChordNotes = currentLoopData.chords[nextStepIdx];
    keyboardPreviewTimeout = setTimeout(() => {
        if (state.activeEngineMode) {
            tabKeyboard.update(state, targetNotes, nextChordNotes, true);
        }
    }, (stepDuration / 2) * 1000);

    let skipArpeggiator = false; 
    let skipDrumsForBreak = false;

    if (isFinalBarInLoop && state.arrangementCutStyle !== "none") {
        if (state.arrangementCutStyle === "dead_stop") {
            state.breakStatusText = "Dead Stop Active!";
            skipArpeggiator = true; 
            skipDrumsForBreak = true; 
            stepDuration = secondsPerBeat * 1.0; 
        } else if (state.arrangementCutStyle === "diamond_decay") {
            state.breakStatusText = "Diamond Decay!";
            skipArpeggiator = true; 
            skipDrumsForBreak = true; 
            stepDuration = secondsPerBeat * 4.0; 
        }
    }

    if (state.arrangementCutStyle === "gated_hitch" && isFinalBarInLoop) {
        state.breakStatusText = "Gated Hitch Mute";
    } else if (!isFinalBarInLoop) {
        state.breakStatusText = "Normal Loop Running";
    }

    // Hammond Leslie Chord Output (Chord Engine)
    chordEngine.init();
    targetNotes.forEach(note => {
        chordEngine.playHammondLeslieChord(note, now, stepDuration, 0.04);
        // Send chord voicing across 5 separate chord MIDI parts (Chords 1 through 5)
        midiOut.playNote('chords',  note - 12, now, stepDuration, 1.0);
        midiOut.playNote('chords2', note - 12, now, stepDuration, 0.9);
        midiOut.playNote('chords3', note,      now, stepDuration, 0.85);
        midiOut.playNote('chords4', note + 12, now, stepDuration, 0.8);
        midiOut.playNote('chords5', note - 24, now, stepDuration, 0.75);

        // Ambient Pad Layers (Pads 1 to 5)
        midiOut.playNote('pad1', note - 12, now, stepDuration, 0.8);
        midiOut.playNote('pad2', note,      now, stepDuration, 0.75);
        midiOut.playNote('pad3', note + 12, now, stepDuration, 0.7);
        midiOut.playNote('pad4', note - 24, now, stepDuration, 0.65);
        midiOut.playNote('pad5', note + 7,  now, stepDuration, 0.6);
    });

    // Bass Foundation & Sub-Bass Layers (Bass 1 to 5)
    if (targetNotes.length) {
        const rootNote = Math.min(...targetNotes);
        midiOut.playNote('bass1', rootNote - 24, now, stepDuration, 1.0);  // Bass 1 Root
        midiOut.playNote('bass2', rootNote - 12, now, stepDuration, 0.9);  // Bass 2 Octave
        midiOut.playNote('bass3', rootNote - 36, now, stepDuration, 0.95); // Bass 3 Sub
        midiOut.playNote('bass4', rootNote - 24, now, stepDuration, 0.85); // Bass 4 Drive
        midiOut.playNote('bass5', rootNote - 12 + 7, now, stepDuration, 0.8); // Bass 5 Pulse (5th)
    }

    // Lead Voices (High, Mid, Low, and Hit Leads)
    if (targetNotes.length) {
        const sortedNotes = [...targetNotes].sort((a, b) => a - b);
        const topNote = sortedNotes[sortedNotes.length - 1];
        const midNote = sortedNotes[Math.floor(sortedNotes.length / 2)] || topNote - 12;
        const lowNote = sortedNotes[0] - 12;

        midiOut.playNote('lead1', topNote,      now, stepDuration, 1.0);  // Lead 1 (High Lead)
        midiOut.playNote('lead2', midNote,      now, stepDuration, 0.9);  // Lead 2 (Mid Lead)
        midiOut.playNote('lead3', lowNote,      now, stepDuration, 0.95); // Lead 3 (Low Lead)
        midiOut.playNote('lead4', topNote + 12, now, 0.08,        1.0);  // Lead 4 (Hit Lead, stab)
    }

    // Arpeggiators Output (Separate Arp 1 to Arp 8 Engines)
    if (!skipArpeggiator) {
        for (let i = 1; i <= 8; i++) {
            playArpeggiator(
                arpEngines[i],
                targetNotes,
                state[`arp${i}Mode`],
                state[`arp${i}Pattern`],
                state[`arp${i}Rest`],
                state[`arp${i}Gate`],
                state[`arp${i}Swing`],
                state[`arp${i}Latch`],
                isFinalBarInLoop,
                now,
                stepDuration,
                state[`arp${i}Voicing`],
                i,
                state.dynamicArpStyles[state[`arpStyle${i}Index`]]?.pattern,
                state[`arp${i}NoteCount`]
            );
        }

        // Dedicated Bass Arpeggiators (Bass Arp 1 to 5)
        if (targetNotes.length) {
            const rootNote = Math.min(...targetNotes);
            const bassNotes = [rootNote - 24, rootNote - 12, rootNote - 24 + 7];
            for (let b = 1; b <= 5; b++) {
                const arpIdx = ((b - 1) % 8) + 1;
                playArpeggiator(
                    arpEngines[arpIdx],
                    bassNotes,
                    state[`arp${arpIdx}Mode`],
                    state[`arp${arpIdx}Pattern`],
                    state[`arp${arpIdx}Rest`],
                    state[`arp${arpIdx}Gate`],
                    state[`arp${arpIdx}Swing`],
                    false,
                    isFinalBarInLoop,
                    now,
                    stepDuration,
                    'single',
                    b,
                    state.dynamicArpStyles[state[`arpStyle${arpIdx}Index`]]?.pattern,
                    8,
                    `bass_arp${b}`
                );
            }
        }
    }

    // Drum Grooves Layer Output (Using Chord Engine Master Context)
    if (!skipDrumsForBreak) {
        chordEngine.init();
        let baseVel = (state.hour >= 12 && state.hour < 18) ? 0.35 : 0.2; 
        
        // Scale velocities by individual volumes and master drum boost level
        let kickVel = baseVel * state.drumKickVolume * state.volumeDrumBoost;
        let snareVel = baseVel * state.drumSnareVolume * state.volumeDrumBoost;
        let hatVel = baseVel * state.drumHatVolume * state.volumeDrumBoost;

        // Process kick pattern
        let kickTicks = [];
        if (state.kickPattern === "four_on_floor") {
            kickTicks = [0, 4];
        } else if (state.kickPattern === "downbeat") {
            kickTicks = [0];
        } else if (state.kickPattern === "syncopated") {
            kickTicks = [0, 3, 6];
        } else if (state.kickPattern === "boomboop") {
            kickTicks = [0, 1, 4];
        }
        
        kickTicks.forEach(t => {
            let kickTime = now + (t * (stepDuration / 8));
            drumEngine.playDrum("kick", kickTime, kickVel, 1.0, 1);
            // Polyrhythmic layering for secondary drum parts 2, 3, 4, 5
            drumEngine.playDrum("kick", kickTime, kickVel * 0.7, 0.8, 2);
            drumEngine.playDrum("kick", kickTime, kickVel * 0.6, 0.7, 5);
        });

        // Process snare pattern
        let snareTicks = [];
        if (state.snarePattern === "backbeat") {
            snareTicks = [4];
        } else if (state.snarePattern === "double_time") {
            snareTicks = [2, 6];
        } else if (state.snarePattern === "syncopated") {
            snareTicks = [3, 7];
        }

        snareTicks.forEach(t => {
            let snareTime = now + (t * (stepDuration / 8));
            drumEngine.playDrum("snare", snareTime, snareVel, 1.0, 1);
            drumEngine.playDrum("snare", snareTime, snareVel * 0.7, 0.8, 3);
            drumEngine.playDrum("snare", snareTime, snareVel * 0.6, 0.7, 5);
        });

        if (state.hatGroove !== "muted") {
            let ticksPerBar = 8; 
            let tickSpace = stepDuration / ticksPerBar;
            for (let t = 0; t < ticksPerBar; t++) {
                let hatTime = now + (t * tickSpace);
                if (state.hatGroove === "straight_8") {
                    drumEngine.playDrum("hat", hatTime, hatVel * 0.35, 0.35, 1);
                    drumEngine.playDrum("hat", hatTime, hatVel * 0.25, 0.25, 4);
                    drumEngine.playDrum("hat", hatTime, hatVel * 0.2, 0.2, 5);
                } else if (state.hatGroove === "trap_rolls") {
                    drumEngine.playDrum("hat", hatTime, hatVel * 0.35, 0.35, 1);
                    drumEngine.playDrum("hat", hatTime, hatVel * 0.25, 0.25, 4);
                    if (t === 2 || t === 6) {
                        drumEngine.playDrum("hat", hatTime + (tickSpace * 0.33), hatVel * 0.3, 0.3, 1);
                        drumEngine.playDrum("hat", hatTime + (tickSpace * 0.66), hatVel * 0.3, 0.3, 1);
                        drumEngine.playDrum("hat", hatTime + (tickSpace * 0.33), hatVel * 0.2, 0.2, 4);
                        drumEngine.playDrum("hat", hatTime + (tickSpace * 0.66), hatVel * 0.2, 0.2, 4);
                    }
                } else if (state.hatGroove === "offbeat_disco") {
                    if (t % 2 === 1) {
                        drumEngine.playDrum("hat", hatTime, hatVel * 0.5, 0.5, 1);
                        drumEngine.playDrum("hat", hatTime, hatVel * 0.3, 0.3, 4);
                    }
                } else if (state.hatGroove === "shuffle") {
                    if (t % 2 === 0) {
                        drumEngine.playDrum("hat", hatTime, hatVel * 0.35, 0.35, 1);
                        drumEngine.playDrum("hat", hatTime + (tickSpace * 0.66), hatVel * 0.2, 0.2, 1);
                        drumEngine.playDrum("hat", hatTime, hatVel * 0.25, 0.25, 4);
                    }
                }
            }
        }
    }

    state.currentStepIndex++;
    if (state.currentStepIndex >= totalStepsInLoop) {
        state.currentStepIndex = 0;
        state.rotationCounter++;

        // Change arrangement effect only on rotation!
        const cutOptions = ['none', 'dead_stop', 'gated_hitch', 'diamond_decay'];
        const cutIdx = (state.rotationCounter + state.minute) % cutOptions.length;
        state.arrangementCutStyle = cutOptions[cutIdx];
        if (styleController) {
            styleController.syncStateToUI(state);
        }

        if (state.rotationCounter >= 8) {
            state.rotationCounter = 0;
            if (state.currentModulationIndex < MODULATION_SEQUENCE.length) {
                let stepShift = MODULATION_SEQUENCE[state.currentModulationIndex];
                state.accumulatedKeyOffset += stepShift;
                state.currentModulationIndex++;
            } else {
                state.currentModulationIndex = 0; 
                state.accumulatedKeyOffset = 0;
            }
            updateMusicTheory();
        }
    }
    playbackTimeout = setTimeout(processPlaybackEngine, stepDuration * 1000);
}

function toggleEngine(mode, targetButton, forceStart = false) {
    chordEngine.init();
    // Every arpeggiator engine (they were arpEngine1/arpEngine2 once; those names
    // no longer exist, and the throw stopped every loop button before it started).
    for (let i = 1; i <= 8; i++) arpEngines[i].init(false);
    clearTimeout(playbackTimeout);
    clearTimeout(keyboardPreviewTimeout);

    if (state.activeEngineMode === mode && !forceStart) {
        state.activeEngineMode = null;
        // Drop any note-offs still queued ahead of us, or external notes hang.
        midiOut.panic();
        updateLoopButtonUI();
        tabKeyboard.update(state, null, null, false);
        return;
    }

    state.activeEngineMode = mode;
    if (!forceStart) state.currentStepIndex = 0;
    
    updateLoopButtonUI();
    updateMusicTheory(); 
    processPlaybackEngine();
}

// Bind engine controls to loop buttons
btn4.addEventListener('click', () => toggleEngine('4', btn4));
btn8.addEventListener('click', () => toggleEngine('8', btn8));
btn16.addEventListener('click', () => toggleEngine('16', btn16));

// Bind click event on the splash screen's engage button
const engageBtn = document.getElementById('engage-btn');
if (engageBtn) {
    engageBtn.addEventListener('click', () => {
        const splashLock = document.getElementById('splash-lock');
        if (splashLock) splashLock.style.display = 'none';
        toggleEngine('16', btn16, true);
    });
}

// Dynamic Tabs Navigation Selector Toggling
//
// `aria-selected` and `aria-hidden` are seeded by layout.js and updated HERE,
// in the same statement that moves the `active` class and the display style.
// They are the two attributes that carry state rather than identity, and a
// stale one is worse than an absent one: it tells a screen reader, confidently,
// about the tab that is not open.
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.tab-btn').forEach(b => {
            b.classList.remove('active');
            b.setAttribute('aria-selected', 'false');
        });
        e.target.classList.add('active');
        e.target.setAttribute('aria-selected', 'true');

        const activeTab = e.target.getAttribute('data-tab');

        // Hide all panes
        ['matrix', 'keyboard', 'settings'].forEach(name => {
            const pane = document.getElementById(`tab-${name}-container`);
            pane.style.display = 'none';
            pane.setAttribute('aria-hidden', 'true');
        });

        // Show the active pane
        const active = document.getElementById(`tab-${activeTab}-container`);
        active.style.display = 'flex';
        active.setAttribute('aria-hidden', 'false');
    });
});

// Toggle Save It panel when clicking "Tune Of Day" footer title
const footerTitle = document.getElementById('footer-title');
const saveItContainer = document.getElementById('save-it-container');
if (footerTitle && saveItContainer) {
    const toggleSaveIt = () => {
        const isHidden = saveItContainer.style.display === 'none';
        saveItContainer.style.display = isHidden ? 'block' : 'none';
        saveItContainer.setAttribute('aria-hidden', String(!isHidden));
        footerTitle.setAttribute('aria-expanded', String(isHidden));
        if (isHidden) {
            saveIt.update(state);
            saveItContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    };
    footerTitle.addEventListener('click', toggleSaveIt);
    // role="button" without a key handler is a control a keyboard cannot reach.
    footerTitle.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggleSaveIt();
        }
    });
}

calendarInput.addEventListener('input', () => {
    if (state.isLocked) return;
    state.date = calendarInput.value;
    updateMusicStateFromTime();
});

// Setup background timer to advance time every minute
let lastSystemMinute = new Date().getMinutes();
setInterval(() => {
    const currentSystemMinute = new Date().getMinutes();
    if (currentSystemMinute !== lastSystemMinute) {
        lastSystemMinute = currentSystemMinute;
        
        // Only tick if user is not currently dragging the clock hands and clock is not locked
        if (!clockController.activeHand && !state.isLocked) {
            let nextMin = state.minute + 1;
            let nextHr = state.hour;
            if (nextMin >= 60) {
                nextMin = 0;
                nextHr = (nextHr + 1) % 24;
            }
            
            // Check if date changed as well
            const now = new Date();
            const year = now.getFullYear();
            const month = String(now.getMonth() + 1).padStart(2, '0');
            const day = String(now.getDate()).padStart(2, '0');
            const curDate = `${year}-${month}-${day}`;
            if (state.date !== curDate) {
                state.date = curDate;
                if (calendarInput) {
                    calendarInput.value = state.date;
                }
            }
            
            // Updates clock state and UI and triggers rebuild & updateMusicTheory (via onTimeChange)
            clockController.setTime(nextHr, nextMin);
        }
    }
}, 1000);

// Initialize on load
if (calendarInput) {
    calendarInput.value = state.date;
}
clockController.updateUI();
updateMusicStateFromTime();

// Never leave an external device with notes stuck on.
window.addEventListener('pagehide', () => midiOut.panic());
