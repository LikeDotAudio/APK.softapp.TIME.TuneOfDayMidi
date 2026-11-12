// Part of the APK.audio project — http://APK.audio — made by Anthony Kuzub
// MIT Licence. Free, for everyone, for ever. Full text in LICENSE at the root.

/**
 * Tune Of Day — playArpeggiator(): one arpeggiator part over one bar, on its
 * engine and mirrored to MIDI. Split out of src/main.js (ROAD-3769), where it
 * was a top-level function; main.js calls this factory once with the `state`
 * it owns and its MIDI mirror, and the body is unchanged.
 */
export function createPlayArpeggiator(c) {
    const {
      midiOut, state,
    } = c;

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

    return {
      playArpeggiator,
    };
}
