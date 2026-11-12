// Part of the APK.audio project — http://APK.audio — made by Anthony Kuzub
// MIT Licence. Free, for everyone, for ever. Full text in LICENSE at the root.

/**
 * Tune Of Day — the playback engine: processPlaybackEngine(), the step
 * scheduler that plays chords, drums and the eight arpeggiators one step at a
 * time and re-arms itself, and toggleEngine(), which the loop buttons start and
 * stop it with. Its two timers live here with it. Split out of src/main.js
 * (ROAD-3769): main.js calls this factory once with what the code reads of it,
 * and the bodies are unchanged.
 */
export function createPlaybackEngine(c) {
    const {
      MODULATION_SEQUENCE, arpEngines, chordBus, chordEngine, drumEngine, midiOut, playArpeggiator,
      saveIt, state, styleController, tabKeyboard, tabMatrix, updateLoopButtonUI,
      updateMusicTheory,
    } = c;

    let playbackTimeout = null;
    let keyboardPreviewTimeout = null;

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

    return {
      toggleEngine,
    };
}
