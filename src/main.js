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
import { createPlayArpeggiator } from './arpPlayer.js';
import { createPlaybackEngine } from './playbackEngine.js';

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

// One arpeggiator part over a bar: src/arpPlayer.js.
const {
    playArpeggiator,
} = createPlayArpeggiator({
    midiOut, state,
});

// The step scheduler and the loop buttons' start/stop: src/playbackEngine.js.
const {
    toggleEngine,
} = createPlaybackEngine({
    MODULATION_SEQUENCE, arpEngines, chordBus, chordEngine, drumEngine, midiOut, playArpeggiator,
    saveIt, state, styleController, tabKeyboard, tabMatrix, updateLoopButtonUI, updateMusicTheory,
});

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
