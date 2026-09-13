// Part of the APK.audio project — http://APK.audio — made by Anthony Kuzub
// MIT Licence. Free, for everyone, for ever. Full text in LICENSE at the root.
/**
 * Dynamic Layout Builder
 * ---------------------------------------------------------------------------
 * Keeps index.htm minimal (17 lines: one div and one module script) and builds
 * every DOM element and selector list programmatically.
 *
 * ACCESSIBILITY IS DECLARED HERE, AT THE POINT OF GENERATION, and that is not a
 * style choice. A procedurally-built interface has no static markup for a
 * reviewer to read, so whatever this template and the five settings*.js modules
 * emit IS the entire accessible surface — there is nowhere else to add a label
 * after the fact. Roles and names therefore live in the template string below
 * rather than being sprayed on afterwards, which also means one edit covers
 * every panel at once.
 *
 * The two attributes that carry STATE rather than identity — `aria-selected` on
 * the tab buttons and `aria-hidden` on the panes — are seeded here and then
 * owned by the tab handler in main.js. Seeding one without updating it on
 * switch is worse than omitting it: a screen reader would be told, confidently,
 * about the wrong tab.
 */

export const LISTS = {
    genres: [
        { value: "pop", label: "Pop (Four-Chord Magic)" },
        { value: "rock", label: "Rock (Power & Flat-VII Roots)" },
        { value: "country", label: "Country (Three Chords & Truth)" },
        { value: "rap", label: "Rap/Hip-Hop (Hypnotic Minor Loops)" },
        { value: "blues", label: "Blues (I-IV-V Compression)" },
        { value: "lofi", label: "Lo-Fi (Melancholy v-i loops)" }
    ],
    chordSizes: [
        { value: "3", label: "3 Notes (Triads)" },
        { value: "4", label: "4 Notes (7th Chords)" },
        { value: "5", label: "5 Notes (9th Chords)" }
    ],
    chordVoicings: [
        { value: "7th", label: "7th / 9th Extensions" },
        { value: "6th", label: "6th / 6/9 Extensions" }
    ],
    arpModes: [
        { value: "off", label: "Off (Deactivated)" },
        { value: "up", label: "Up (Ascending)" },
        { value: "down", label: "Down (Descending)" },
        { value: "updown", label: "Up/Down (Alternate)" },
        { value: "asplayed", label: "As Played (Sequential)" },
        { value: "random", label: "Random (Generative)" },
        { value: "chord", label: "Chord (Rhythmic Stabs)" },
        { value: "root", label: "Root (Chord Bass)" }
    ],
    arpPatternStyles: [
        { value: "straight", label: "Straight (Consistent Motorik)" },
        { value: "triplets", label: "Triplets (Swinging Tri-Beat)" },
        { value: "syncopated", label: "Syncopated (Groove Holes)" },
        { value: "octave", label: "Octave Jump (Sweeping Range)" },
        { value: "broken", label: "Broken Chords (Harmonic Jumps)" },
        { value: "glitch", label: "Glitch/Stutter (Rapid Chops)" }
    ],
    hatGrooves: [
        { value: "straight_8", label: "Straight 8th Notes Drive" },
        { value: "trap_rolls", label: "Syncopated Trap Double-Time" },
        { value: "offbeat_disco", label: "Offbeat Disco Up-Chops" },
        { value: "shuffle", label: "Classic Swing Shuffle" },
        { value: "muted", label: "Mute Hi-Hats" }
    ],
    voicingModes: [
        { value: "single", label: "Single Note Voice" },
        { value: "doubles", label: "Octave Doubling" },
        { value: "triples", label: "Rich Triad Voicing" }
    ],
    arrangementCuts: [
        { value: "none", label: "Continuous Loop (No Breaks)" },
        { value: "dead_stop", label: "Dead Stop (Silence on Last 2 Beats)" },
        { value: "gated_hitch", label: "Gated Pause (Mute on Beat 4)" },
        { value: "diamond_decay", label: "Diamond Decay (Ring out final chord only)" }
    ],
    arpRests: [
        { value: "none", label: "None (Full Density)" },
        { value: "sparse", label: "Sparse Random (70% Prob)" },
        { value: "euclidean", label: "Euclidean Grid (Math Rests)" },
        { value: "velocity_lfo", label: "Velocity-Triggered LFO" },
        { value: "human", label: "Off-beat Humanized" },
        { value: "call_response", label: "Call & Response Density" }
    ],
    kickPatterns: [
        { value: "four_on_floor", label: "Four-on-the-Floor" },
        { value: "downbeat", label: "Downbeat Only" },
        { value: "syncopated", label: "Syncopated Pop Kick" },
        { value: "boomboop", label: "Boom Bap Double" },
        { value: "muted", label: "Mute Kick" }
    ],
    snarePatterns: [
        { value: "backbeat", label: "Standard Backbeat" },
        { value: "double_time", label: "Double Time Snare" },
        { value: "syncopated", label: "Offbeat Syncopated" },
        { value: "muted", label: "Mute Snare" }
    ],
    arpNoteCounts: [
        { value: "2", label: "2 Notes (Slow)" },
        { value: "4", label: "4 Notes" },
        { value: "8", label: "8 Notes (Default)" },
        { value: "16", label: "16 Notes (Fast)" },
        { value: "32", label: "32 Notes (Rapid)" }
    ],
    musicalKeys: [
        { value: "auto", label: "Auto (Time-Seeded)" },
        { value: "0", label: "C" },
        { value: "1", label: "C# / Db" },
        { value: "2", label: "D" },
        { value: "3", label: "D# / Eb" },
        { value: "4", label: "E" },
        { value: "5", label: "F" },
        { value: "6", label: "F# / Gb" },
        { value: "7", label: "G" },
        { value: "8", label: "G# / Ab" },
        { value: "9", label: "A" },
        { value: "10", label: "A# / Bb" },
        { value: "11", label: "B" }
    ],
    vibeFilters: [
        { value: "auto", label: "Auto (Time-of-Day)" },
        { value: "morning", label: "Morning (Simple Mode) — 65 BPM" },
        { value: "afternoon", label: "Afternoon (Rocky/Heavy) — 126 BPM" },
        { value: "night", label: "Night (Chill Mode) — 80 BPM" }
    ]
};

export function buildLayout(targetElement) {
    targetElement.innerHTML = `
        <div id="splash-lock" role="dialog" aria-modal="true" aria-labelledby="splash-title">
            <div class="splash-box">
                <h2 id="splash-title">🎵 Tune Of Day</h2>
                <p style="color: #94a3b8;">Click below to engage vintage modeling matrices and auto-start engine.</p>
                <button class="splash-btn" id="engage-btn">Engage Engine</button>
            </div>
        </div>

        <div class="container">
            <!-- Top Half Section -->
            <div class="top-section">
                <!-- Clock Column -->
                <div class="clock-column">
                    <div class="clock-row-layout" style="display: flex; align-items: center; gap: 15px; position: relative;">
                        <svg id="clock-svg" viewBox="0 0 250 250" role="img"
                             aria-label="Clock face. Drag the hands to change the time and the tune.">
                            <circle cx="125" cy="125" r="115" fill="none" stroke="#475569" stroke-width="2"/>
                            <line x1="125" y1="10" x2="125" y2="22" stroke="#94a3b8" stroke-width="3"/>
                            <line x1="240" y1="125" x2="228" y2="125" stroke="#94a3b8" stroke-width="3"/>
                            <line x1="125" y1="240" x2="125" y2="228" stroke="#94a3b8" stroke-width="3"/>
                            <line x1="10" y1="125" x2="22" y2="125" stroke="#94a3b8" stroke-width="3"/>
                            <text x="125" y="34" class="clock-text">12</text>
                            <text x="216" y="125" class="clock-text">3</text>
                            <text x="125" y="218" class="clock-text">6</text>
                            <text x="34" y="125" class="clock-text">9</text>
                            <line id="hour-hand" x1="125" y1="125" x2="125" y2="70" class="hand" />
                            <line id="minute-hand" x1="125" y1="125" x2="125" y2="40" class="hand" />
                            <circle cx="125" cy="125" r="7" fill="#ffffff"/>
                            
                            <!-- Lock overlay layer -->
                            <g id="clock-lock-overlay" class="lock-overlay" style="display: none;" aria-hidden="true">
                                <circle cx="125" cy="125" r="115" fill="rgba(10, 10, 15, 0.75)" />
                                <g transform="translate(101, 105) scale(2)">
                                    <path d="M8 8V5a4 4 0 1 1 8 0v3" fill="none" stroke="#f59e0b" stroke-width="2.5" stroke-linecap="round"/>
                                    <rect x="5" y="8" width="14" height="11" rx="2" fill="#f59e0b" />
                                    <circle cx="12" cy="13" r="1.5" fill="#1e1b4b" />
                                    <path d="M12 14.5v2.5" stroke="#1e1b4b" stroke-width="1.5" stroke-linecap="round"/>
                                </g>
                            </g>
                        </svg>
                        <button id="clock-lock-btn" class="lock-toggle-btn" title="Toggle Lock Time"
                                aria-label="Lock the time" aria-pressed="false">
                            <svg viewBox="0 0 24 24" width="22" height="22">
                                <path d="M12 17a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm6-9h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6-5c1.66 0 3 1.34 3 3v2H9V6c0-1.66 1.34-3 3-3zm6 17H6V10h12v10z" fill="currentColor"/>
                            </svg>
                        </button>
                    </div>
                    <div class="time-row">
                        <div class="time-display" id="digital-time" role="status" aria-live="polite"
                             aria-label="Seed time">10:30</div>
                        <button class="ampm-btn" id="ampm-toggle-btn" aria-label="Toggle AM or PM">PM</button>
                    </div>
                    <input type="date" id="calendar-input" aria-label="Seed date">
                </div>
            </div>

            <!-- Lower Section: Tabs Controller -->
            <div class="lower-section">
                <div class="tabs-nav" role="tablist" aria-label="Instrument views">
                    <button class="tab-btn active" data-tab="matrix" role="tab" id="tab-btn-matrix"
                            aria-controls="tab-matrix-container" aria-selected="true">Matrix Harmonics</button>
                    <button class="tab-btn" data-tab="keyboard" role="tab" id="tab-btn-keyboard"
                            aria-controls="tab-keyboard-container" aria-selected="false">Keyboard View</button>
                    <button class="tab-btn" data-tab="settings" role="tab" id="tab-btn-settings"
                            aria-controls="tab-settings-container" aria-selected="false">Instruments</button>
                </div>
                <div class="tab-panes">
                    <div class="tab-pane" id="tab-matrix-container" role="tabpanel"
                         aria-labelledby="tab-btn-matrix"></div>
                    <div class="tab-pane" id="tab-keyboard-container" style="display: none;" role="tabpanel"
                         aria-labelledby="tab-btn-keyboard" aria-hidden="true"></div>
                    <div class="tab-pane" id="tab-settings-container" style="display: none;" role="tabpanel"
                         aria-labelledby="tab-btn-settings" aria-hidden="true"></div>
                </div>
                <div id="save-it-container" role="region" aria-label="Saved settings"
                     style="width: 100%; margin-top: 15px; display: none;" aria-hidden="true"></div>
            </div>
        </div>

        <header>
            <h1 id="footer-title" style="cursor: pointer; user-select: none;" role="button" tabindex="0"
                aria-expanded="false" aria-controls="save-it-container"
                aria-label="Tune Of Day — show or hide the saved settings panel">🎹 Tune Of Day <span class="auto-badge">B3 Organ &amp; Wurli Modeling Active</span></h1>
            <p class="subtitle">Designed by Anthony Kuzub</p>
        </header>

        <!-- Sticky South Footer -->
        <footer id="sticky-south-footer" class="sticky-south-footer">
            <div class="footer-content">
                <button id="save-settings-btn" class="save-settings-btn">SAVE SETTINGS</button>
            </div>
        </footer>
    `;
}
