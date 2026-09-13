// Part of the APK.audio project — http://APK.audio — made by Anthony Kuzub
// MIT Licence. Free, for everyone, for ever. Full text in LICENSE at the root.
/**
 * Music Theory & Mathematical System Specifications
 * ---------------------------------------------------------------------------
 * Music functions as a mathematical system because it is fundamentally based 
 * on the physics of frequency, ratios, and periodic waveforms. Our brains 
 * perceive "harmony" when these frequencies align in ways that are mathematically simple.
 *
 * 1. The Mathematical Foundation: Frequency Ratios
 *    Music relies on the Harmonic Series. When a string or air column vibrates, 
 *    it produces a fundamental frequency (f) and integer multiples (2f, 3f, 4f...).
 *    The most stable/consonant intervals are defined by the simplest ratios:
 *      - Octave (2:1): e.g., 440 Hz to 880 Hz.
 *      - Perfect Fifth (3:2): Most consonant interval after the octave.
 *      - Perfect Fourth (4:3): Highly stable interval.
 *
 *    While these ratios define Just Intonation, moving between different keys 
 *    requires Equal Temperament (12 equal logarithmic divisions of an octave):
 *      Formula: f_n = f_0 * 2^(n / 12)
 *      Where f_n is the frequency n semitones away from reference frequency f_0.
 *
 * 2. Algorithmic Dimensions
 *    - Pitch Vector (Melody): M = {(p_1, t_1), (p_2, t_2), ..., (p_n, t_n)}
 *      governed by transition probabilities P(note_n | note_n-1) via Markov Chains.
 *    - Chords: Set-theoretic groupings defined by semitone offsets from root (e.g. Major = {0, 4, 7}).
 *    - Rhythm: E(k, n) Euclidean rhythms distribute k pulses into n steps as evenly as possible.
 */

export const MUSIC_MATHEMATICS = {
    RATIOS: {
        OCTAVE: 2 / 1,
        PERFECT_FIFTH: 3 / 2,
        PERFECT_FOURTH: 4 / 3
    },
    
    /**
     * Calculates equal temperament frequency for n semitones away from f0.
     * Formula: f_n = f0 * 2^(n/12)
     */
    getFrequency: (f0, n) => f0 * Math.pow(2, n / 12),

    /**
     * Generates a Euclidean rhythm E(k, n) using a Bresenham-like spacing algorithm.
     * Distributes k active pulses into n step slots as evenly as possible.
     */
    generateEuclideanRhythm: (k, n) => {
        let rhythm = [];
        let bucket = 0;
        for (let i = 0; i < n; i++) {
            bucket += k;
            if (bucket >= n) {
                bucket -= n;
                rhythm.push(1);
            } else {
                rhythm.push(0);
            }
        }
        return rhythm;
    }
};

/**
 * Style Settings Controller Module
 * Handles dropdowns, sliders, options, and event bindings for musical styles
 * (genre profiles, hat groove matrices, playback layering, volume boost, structural cuts).
 */
export class StyleController {
    constructor({
        genreSelectId,
        progressionVariantSelectId,
        hatSelectId,
        arp1VoicingSelectId,
        arp2VoicingSelectId,
        arpStyleSelectId,
        arpStyle2SelectId,
        cutSelectId,
        chordSizeSelectId,
        chordVoicingSelectId,
        volumeBoostId,
        onChange
    }) {
        this.genreSelect = document.getElementById(genreSelectId);
        this.progressionVariantSelect = document.getElementById(progressionVariantSelectId);
        this.hatSelect = document.getElementById(hatSelectId);
        this.arp1VoicingSelect = document.getElementById(arp1VoicingSelectId);
        this.arp2VoicingSelect = document.getElementById(arp2VoicingSelectId);
        this.arpStyleSelect = document.getElementById(arpStyleSelectId);
        this.arpStyle2Select = document.getElementById(arpStyle2SelectId);
        this.cutSelect = document.getElementById(cutSelectId);
        this.chordSizeSelect = document.getElementById(chordSizeSelectId);
        this.chordVoicingSelect = document.getElementById(chordVoicingSelectId);
        this.volumeBoostInput = document.getElementById(volumeBoostId) || null;
        this.keySelect = document.getElementById('key-select');
        this.vibeSelect = document.getElementById('vibe-select');
        this.onChange = onChange;

        // Mixer volume inputs
        this.volumeChordBoostInput = document.getElementById('volume-chord-boost');
        this.volumeArp1BoostInput = document.getElementById('volume-arp1-boost');
        this.volumeArp2BoostInput = document.getElementById('volume-arp2-boost');
        this.volumeDrumBoostInput = document.getElementById('volume-drum-boost');

        // Drum inputs
        this.kickPatternSelect = document.getElementById('kick-pattern-select');
        this.snarePatternSelect = document.getElementById('snare-pattern-select');
        this.drumKickVolumeInput = document.getElementById('drum-kick-volume');
        this.drumSnareVolumeInput = document.getElementById('drum-snare-volume');
        this.drumHatVolumeInput = document.getElementById('drum-hat-volume');

        // Additional Arpeggiator inputs (Arp 1 .. Arp 8)
        this.arpControls = {};
        for (let i = 1; i <= 8; i++) {
            this.arpControls[i] = {
                modeSelect: document.getElementById(`arp${i}-mode-select`),
                patternSelect: document.getElementById(`arp${i}-pattern-select`),
                restSelect: document.getElementById(`arp${i}-rest-select`),
                latchCheckbox: document.getElementById(`arp${i}-latch-checkbox`),
                gateSlider: document.getElementById(`arp${i}-gate-slider`),
                swingSlider: document.getElementById(`arp${i}-swing-slider`),
                noteCountSelect: document.getElementById(`arp${i}-note-count-select`),
                voicingSelect: document.getElementById(`arp${i}-voicing-select`),
                styleSelect: document.getElementById(`arp-style-${i}-select`),
                volumeBoostInput: document.getElementById(`volume-arp${i}-boost`)
            };
        }

        this.state = {
            genre: this.genreSelect.value,
            progressionVariant: parseInt(this.progressionVariantSelect.value) || 0,
            hatGroove: this.hatSelect.value,
            arrangementCutStyle: this.cutSelect.value,
            chordSize: this.chordSizeSelect ? parseInt(this.chordSizeSelect.value) : 3,
            chordVoicingFlavor: this.chordVoicingSelect ? this.chordVoicingSelect.value : '7th',
            selectedKey: this.keySelect ? this.keySelect.value : 'auto',
            selectedVibe: this.vibeSelect ? this.vibeSelect.value : 'auto',
            volumeBoost: this.volumeBoostInput ? parseFloat(this.volumeBoostInput.value) : 1.0,

            // Mixer volume boosts
            volumeChordBoost: this.volumeChordBoostInput ? parseFloat(this.volumeChordBoostInput.value) : 1.0,
            volumeDrumBoost: this.volumeDrumBoostInput ? parseFloat(this.volumeDrumBoostInput.value) : 1.0,

            // Drum controls
            kickPattern: this.kickPatternSelect ? this.kickPatternSelect.value : 'four_on_floor',
            snarePattern: this.snarePatternSelect ? this.snarePatternSelect.value : 'backbeat',
            drumKickVolume: this.drumKickVolumeInput ? parseFloat(this.drumKickVolumeInput.value) : 1.0,
            drumSnareVolume: this.drumSnareVolumeInput ? parseFloat(this.drumSnareVolumeInput.value) : 1.0,
            drumHatVolume: this.drumHatVolumeInput ? parseFloat(this.drumHatVolumeInput.value) : 1.0,
        };

        // Populate state for all 8 Arps
        for (let i = 1; i <= 8; i++) {
            const ctrl = this.arpControls[i];
            this.state[`arp${i}Voicing`] = ctrl.voicingSelect ? ctrl.voicingSelect.value : 'single';
            this.state[`arpStyle${i}Index`] = ctrl.styleSelect ? (parseInt(ctrl.styleSelect.value) || 0) : 0;
            this.state[`volumeArp${i}Boost`] = ctrl.volumeBoostInput ? parseFloat(ctrl.volumeBoostInput.value) : 0.5;
            this.state[`arp${i}Mode`] = ctrl.modeSelect ? ctrl.modeSelect.value : 'up';
            this.state[`arp${i}Pattern`] = ctrl.patternSelect ? ctrl.patternSelect.value : 'straight';
            this.state[`arp${i}Rest`] = ctrl.restSelect ? ctrl.restSelect.value : 'none';
            this.state[`arp${i}Latch`] = ctrl.latchCheckbox ? ctrl.latchCheckbox.checked : false;
            this.state[`arp${i}Gate`] = ctrl.gateSlider ? parseFloat(ctrl.gateSlider.value) : 0.6;
            this.state[`arp${i}Swing`] = ctrl.swingSlider ? parseFloat(ctrl.swingSlider.value) : 0;
            this.state[`arp${i}NoteCount`] = ctrl.noteCountSelect ? parseInt(ctrl.noteCountSelect.value) : 8;
        }

        this.initEvents();
    }

    initEvents() {
        const updateStateAndTrigger = (key, val) => {
            this.state[key] = val;
            if (this.onChange) {
                this.onChange(key, val);
            }
        };

        this.genreSelect.addEventListener('change', (e) => {
            updateStateAndTrigger('genre', e.target.value);
        });

        this.progressionVariantSelect.addEventListener('change', (e) => {
            updateStateAndTrigger('progressionVariant', parseInt(e.target.value) || 0);
        });

        this.hatSelect.addEventListener('change', (e) => {
            updateStateAndTrigger('hatGroove', e.target.value);
        });

        if (this.chordSizeSelect) {
            this.chordSizeSelect.addEventListener('change', (e) => {
                updateStateAndTrigger('chordSize', parseInt(e.target.value) || 3);
            });
        }

        if (this.chordVoicingSelect) {
            this.chordVoicingSelect.addEventListener('change', (e) => {
                updateStateAndTrigger('chordVoicingFlavor', e.target.value);
            });
        }

        if (this.keySelect) {
            this.keySelect.addEventListener('change', (e) => {
                updateStateAndTrigger('selectedKey', e.target.value);
            });
        }

        if (this.vibeSelect) {
            this.vibeSelect.addEventListener('change', (e) => {
                updateStateAndTrigger('selectedVibe', e.target.value);
            });
        }

        this.cutSelect.addEventListener('change', (e) => {
            updateStateAndTrigger('arrangementCutStyle', e.target.value);
        });

        if (this.volumeBoostInput) {
            this.volumeBoostInput.addEventListener('input', (e) => {
                updateStateAndTrigger('volumeBoost', parseFloat(e.target.value) || 1.0);
            });
        }

        // Helper for input events
        const addControlListener = (el, key, isCheckbox = false, isFloat = false) => {
            if (!el) return;
            const eventName = el.type === 'range' ? 'input' : 'change';
            el.addEventListener(eventName, (e) => {
                let val;
                if (isCheckbox) {
                    val = e.target.checked;
                } else if (isFloat) {
                    val = parseFloat(e.target.value) || 0;
                } else {
                    val = e.target.value;
                }

                // Update readout if present
                const readout = document.getElementById(`${el.id}-readout`);
                if (readout) {
                    readout.innerText = isFloat ? val.toFixed(1) : val;
                }

                updateStateAndTrigger(key, val);
            });
        };

        addControlListener(this.volumeChordBoostInput, 'volumeChordBoost', false, true);
        addControlListener(this.volumeDrumBoostInput, 'volumeDrumBoost', false, true);

        addControlListener(this.kickPatternSelect, 'kickPattern');
        addControlListener(this.snarePatternSelect, 'snarePattern');
        addControlListener(this.drumKickVolumeInput, 'drumKickVolume', false, true);
        addControlListener(this.drumSnareVolumeInput, 'drumSnareVolume', false, true);
        addControlListener(this.drumHatVolumeInput, 'drumHatVolume', false, true);

        // Bind events for Arp 1 .. Arp 8
        for (let i = 1; i <= 8; i++) {
            const ctrl = this.arpControls[i];
            addControlListener(ctrl.volumeBoostInput, `volumeArp${i}Boost`, false, true);
            addControlListener(ctrl.voicingSelect, `arp${i}Voicing`);
            if (ctrl.styleSelect) {
                ctrl.styleSelect.addEventListener('change', (e) => {
                    updateStateAndTrigger(`arpStyle${i}Index`, parseInt(e.target.value) || 0);
                });
            }
            addControlListener(ctrl.modeSelect, `arp${i}Mode`);
            addControlListener(ctrl.patternSelect, `arp${i}Pattern`);
            addControlListener(ctrl.restSelect, `arp${i}Rest`);
            addControlListener(ctrl.latchCheckbox, `arp${i}Latch`, true);
            addControlListener(ctrl.gateSlider, `arp${i}Gate`, false, true);
            addControlListener(ctrl.swingSlider, `arp${i}Swing`, false, true);
            if (ctrl.noteCountSelect) {
                ctrl.noteCountSelect.addEventListener('change', (e) => {
                    updateStateAndTrigger(`arp${i}NoteCount`, parseInt(e.target.value) || 8);
                });
            }
        }
    }

    updateArpStyleOptions(dynamicArpStyles, selectedIndex, disabledIndex = null) {
        if (!this.arpStyleSelect) return;
        this.arpStyleSelect.innerHTML = "";
        dynamicArpStyles.forEach((style, idx) => {
            let opt = document.createElement('option');
            opt.value = idx; 
            opt.innerText = style.name;
            if (idx === selectedIndex) {
                opt.selected = true;
            } else if (idx === disabledIndex) {
                opt.disabled = true;
                opt.innerText += " (In Use)";
            }
            this.arpStyleSelect.appendChild(opt);
        });
        this.state.arpStyleIndex = selectedIndex;
    }

    updateArpStyle2Options(dynamicArpStyles, selectedIndex, disabledIndex = null) {
        if (!this.arpStyle2Select) return;
        this.arpStyle2Select.innerHTML = "";
        dynamicArpStyles.forEach((style, idx) => {
            let opt = document.createElement('option');
            opt.value = idx; 
            opt.innerText = style.name;
            if (idx === selectedIndex) {
                opt.selected = true;
            } else if (idx === disabledIndex) {
                opt.disabled = true;
                opt.innerText += " (In Use)";
            }
            this.arpStyle2Select.appendChild(opt);
        });
        this.state.arpStyle2Index = selectedIndex;
    }

    updateProgressionVariantOptions(variants, selectedIndex) {
        this.progressionVariantSelect.innerHTML = "";
        variants.forEach((variant, idx) => {
            let opt = document.createElement('option');
            opt.value = idx; 
            opt.innerText = variant.name;
            if (idx === selectedIndex) opt.selected = true;
            this.progressionVariantSelect.appendChild(opt);
        });
        this.state.progressionVariant = selectedIndex;
    }

    syncStateToUI(state) {
        this.state.genre = state.genre;
        this.genreSelect.value = state.genre;

        this.state.progressionVariant = state.progressionVariant;
        if (this.progressionVariantSelect) {
            this.progressionVariantSelect.value = state.progressionVariant;
        }

        this.state.chordSize = state.chordSize;
        if (this.chordSizeSelect) {
            this.chordSizeSelect.value = state.chordSize;
        }

        this.state.chordVoicingFlavor = state.chordVoicingFlavor;
        if (this.chordVoicingSelect) {
            this.chordVoicingSelect.value = state.chordVoicingFlavor;
        }

        this.state.selectedKey = state.selectedKey;
        if (this.keySelect) {
            this.keySelect.value = state.selectedKey;
        }

        this.state.selectedVibe = state.selectedVibe;
        if (this.vibeSelect) {
            this.vibeSelect.value = state.selectedVibe;
        }

        this.state.hatGroove = state.hatGroove;
        this.hatSelect.value = state.hatGroove;

        this.state.arrangementCutStyle = state.arrangementCutStyle;
        this.cutSelect.value = state.arrangementCutStyle;

        if (this.volumeBoostInput) {
            this.state.volumeBoost = state.volumeBoost;
            this.volumeBoostInput.value = state.volumeBoost;
        }

        // Helper to sync and update readout
        const syncValueAndReadout = (el, val) => {
            if (!el) return;
            if (el.type === 'checkbox') {
                el.checked = !!val;
            } else {
                el.value = val;
                const readout = document.getElementById(`${el.id}-readout`);
                if (readout) {
                    readout.innerText = typeof val === 'number' ? val.toFixed(1) : val;
                }
            }
        };

        this.state.volumeChordBoost = state.volumeChordBoost;
        syncValueAndReadout(this.volumeChordBoostInput, state.volumeChordBoost);

        this.state.volumeDrumBoost = state.volumeDrumBoost;
        syncValueAndReadout(this.volumeDrumBoostInput, state.volumeDrumBoost);

        this.state.kickPattern = state.kickPattern;
        if (this.kickPatternSelect) this.kickPatternSelect.value = state.kickPattern;

        this.state.snarePattern = state.snarePattern;
        if (this.snarePatternSelect) this.snarePatternSelect.value = state.snarePattern;

        this.state.drumKickVolume = state.drumKickVolume;
        syncValueAndReadout(this.drumKickVolumeInput, state.drumKickVolume);

        this.state.drumSnareVolume = state.drumSnareVolume;
        syncValueAndReadout(this.drumSnareVolumeInput, state.drumSnareVolume);

        this.state.drumHatVolume = state.drumHatVolume;
        syncValueAndReadout(this.drumHatVolumeInput, state.drumHatVolume);

        // Sync Arp 1 .. Arp 8
        for (let i = 1; i <= 8; i++) {
            const ctrl = this.arpControls[i];
            if (state[`volumeArp${i}Boost`] !== undefined) {
                this.state[`volumeArp${i}Boost`] = state[`volumeArp${i}Boost`];
                syncValueAndReadout(ctrl.volumeBoostInput, state[`volumeArp${i}Boost`]);
            }
            if (ctrl.voicingSelect && state[`arp${i}Voicing`]) ctrl.voicingSelect.value = state[`arp${i}Voicing`];
            if (ctrl.styleSelect && state[`arpStyle${i}Index`] !== undefined) ctrl.styleSelect.value = state[`arpStyle${i}Index`];
            if (ctrl.modeSelect && state[`arp${i}Mode`]) ctrl.modeSelect.value = state[`arp${i}Mode`];
            if (ctrl.patternSelect && state[`arp${i}Pattern`]) ctrl.patternSelect.value = state[`arp${i}Pattern`];
            if (ctrl.restSelect && state[`arp${i}Rest`]) ctrl.restSelect.value = state[`arp${i}Rest`];
            if (ctrl.noteCountSelect && state[`arp${i}NoteCount`]) ctrl.noteCountSelect.value = state[`arp${i}NoteCount`];
            if (ctrl.latchCheckbox && state[`arp${i}Latch`] !== undefined) ctrl.latchCheckbox.checked = !!state[`arp${i}Latch`];
            if (ctrl.gateSlider && state[`arp${i}Gate`] !== undefined) ctrl.gateSlider.value = state[`arp${i}Gate`];
            if (ctrl.swingSlider && state[`arp${i}Swing`] !== undefined) ctrl.swingSlider.value = state[`arp${i}Swing`];
        }
    }
}
