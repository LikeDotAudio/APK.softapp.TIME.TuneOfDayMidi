// Part of the APK.audio project — http://APK.audio — made by Anthony Kuzub
// MIT Licence. Free, for everyone, for ever. Full text in LICENSE at the root.
import { MIDI_PARTS, MidiOutController } from './midiOut.js';

/**
 * MIDI Output settings panel.
 * Owns its own DOM and talks straight to the MidiOutController, since none of
 * this routing belongs in the musical state that gets seeded from the clock.
 */
export class SettingsMidi {
    constructor(container, midiOut) {
        this.container = container;
        this.midiOut = midiOut;
        this.render();
        this.bindEvents();
        this.syncFromController(this.midiOut.getStatus());
    }

    render() {
        const partRows = MIDI_PARTS.map(p => `
            <div class="midi-part-row" style="border-left: 3px solid ${p.color}; grid-template-columns: 100px 1fr 1fr 1fr;">
                <label class="midi-part-name">
                    <input type="checkbox" id="midi-part-${p.key}-enabled"${p.defaultEnabled ? ' checked' : ''}>
                    <span>${p.label}</span>
                </label>
                <div class="midi-part-field">
                    <span>Out</span>
                    <select id="midi-part-${p.key}-output">
                        <option value="default">Global default</option>
                        <option value="all">All outputs</option>
                    </select>
                </div>
                <div class="midi-part-field">
                    <span>Ch</span>
                    <select id="midi-part-${p.key}-channel">
                        ${Array.from({ length: 16 }, (_, i) => i + 1)
                            .map(ch => `<option value="${ch}"${ch === p.defaultChannel ? ' selected' : ''}>${ch}</option>`)
                            .join('')}
                    </select>
                </div>
                <div class="midi-part-field">
                    <span>Vel</span>
                    <input type="range" id="midi-part-${p.key}-velocity" min="1" max="127" step="1" value="100">
                    <span class="mixer-readout" id="midi-part-${p.key}-velocity-readout">100</span>
                </div>
            </div>
        `).join('');

        this.container.innerHTML = `
            <div class="settings-card">
                <h3 style="color: #22d3ee;">🎹 MIDI Output</h3>
                <div class="selector-container" style="width: 100%;">
                    <button id="midi-enable-btn" class="midi-enable-btn">Enable MIDI</button>
                    <button id="midi-panic-btn" class="midi-panic-btn">All Notes Off</button>
                </div>
                <div class="midi-status" id="midi-status">MIDI off</div>
                <div class="selector-container" style="width: 100%;">
                    <span>Global Output Device:</span>
                    <select id="midi-output-select" disabled>
                        <option value="">— not enabled —</option>
                    </select>
                </div>
                <div class="selector-container" style="width: 100%;">
                    <label class="midi-part-name">
                        <input type="checkbox" id="midi-program-changes" checked>
                        <span>Send General MIDI program changes</span>
                    </label>
                </div>
            </div>

            <div class="settings-card">
                <h3 style="color: #22d3ee;">🔀 Channel & Device Routing</h3>
                <div class="midi-part-list">
                    ${partRows}
                </div>
                <p class="midi-hint">
                    Each instrument can be routed to a specific MIDI output device or broadcast to all.
                    Each layer has its own channel (Chords 1, Lead 2, Arp 3, Bass 4, Bass Arp 5, Pad 6)
                    and only its first part is on by default; drums default to channel 10 (GM percussion).
                </p>
            </div>
        `;
    }

    /* enable() said no: the status line has the reason; this adds what to do. */
    sayWhyNoMidi() {
        const S = typeof window !== 'undefined' ? window.APKSoftapp : null;
        if (!S) return;
        const why = String(this.midiOut.statusText || '');
        const denied = /denied/i.test(why);
        const insecure = /https or localhost/i.test(why);
        S.showProblem(denied ? 'permission_denied' : 'unsupported_browser', {
            subject: 'MIDI output',
            detail: why,
            fix: denied
                ? ['Allow MIDI for this site (the lock / site-settings icon by the address bar), then press Enable MIDI again.']
                : insecure
                    ? ['Open the page over https (tuneofday.like.audio) or from localhost (python3 run.py) — Web MIDI is off on plain http.']
                    : ['Web MIDI needs Chrome, Edge or Opera (Firefox only with a site permission add-on). The built-in sound still plays.'],
            onRetry: () => this.container.querySelector('#midi-enable-btn').click()
        });
    }

    bindEvents() {
        const enableBtn = this.container.querySelector('#midi-enable-btn');
        enableBtn.addEventListener('click', async () => {
            if (this.midiOut.enabled) {
                this.midiOut.disable();
            } else {
                enableBtn.disabled = true;
                const on = await this.midiOut.enable();
                enableBtn.disabled = false;
                if (!on) this.sayWhyNoMidi();
            }
        });

        this.container.querySelector('#midi-panic-btn')
            .addEventListener('click', () => this.midiOut.panic());

        this.container.querySelector('#midi-output-select')
            .addEventListener('change', (e) => this.midiOut.setOutput(e.target.value));

        this.container.querySelector('#midi-program-changes')
            .addEventListener('change', (e) => this.midiOut.setSendProgramChanges(e.target.checked));

        MIDI_PARTS.forEach(p => {
            this.container.querySelector(`#midi-part-${p.key}-enabled`)
                .addEventListener('change', (e) => this.midiOut.setPartEnabled(p.key, e.target.checked));

            this.container.querySelector(`#midi-part-${p.key}-output`)
                .addEventListener('change', (e) => this.midiOut.setPartOutput(p.key, e.target.value));

            this.container.querySelector(`#midi-part-${p.key}-channel`)
                .addEventListener('change', (e) => this.midiOut.setPartChannel(p.key, e.target.value));

            const vel = this.container.querySelector(`#midi-part-${p.key}-velocity`);
            const velReadout = this.container.querySelector(`#midi-part-${p.key}-velocity-readout`);
            vel.addEventListener('input', (e) => {
                this.midiOut.setPartVelocity(p.key, e.target.value);
                velReadout.innerText = e.target.value;
            });
        });

        if (!MidiOutController.isSupported()) {
            enableBtn.disabled = true;
            enableBtn.innerText = 'Web MIDI unavailable';
        }
    }

    /**
     * Reflect controller state back into the UI. Called on every status change,
     * including device hot-plug.
     */
    syncFromController(status) {
        const statusEl = this.container.querySelector('#midi-status');
        if (statusEl) {
            statusEl.innerText = status.statusText;
            statusEl.classList.toggle('midi-status-live', status.enabled && status.outputs.length > 0);
        }

        const enableBtn = this.container.querySelector('#midi-enable-btn');
        if (enableBtn && status.supported) {
            enableBtn.innerText = status.enabled ? 'Disable MIDI' : 'Enable MIDI';
            enableBtn.classList.toggle('active', status.enabled);
        }

        const select = this.container.querySelector('#midi-output-select');
        if (select) {
            select.disabled = !status.enabled || status.outputs.length === 0;
            if (status.outputs.length === 0) {
                select.innerHTML = `<option value="">${status.enabled ? '— no devices —' : '— not enabled —'}</option>`;
            } else {
                const options = [
                    `<option value="all"${status.outputId === 'all' ? ' selected' : ''}>All connected outputs (${status.outputs.length})</option>`
                ];
                status.outputs.forEach(o => {
                    options.push(`<option value="${o.id}"${o.id === status.outputId ? ' selected' : ''}>${o.name}</option>`);
                });
                select.innerHTML = options.join('');
            }
        }

        MIDI_PARTS.forEach(p => {
            const partSelect = this.container.querySelector(`#midi-part-${p.key}-output`);
            if (partSelect) {
                partSelect.disabled = !status.enabled || status.outputs.length === 0;
                const currentVal = (status.parts[p.key] && status.parts[p.key].outputId) || 'default';
                const options = [
                    `<option value="default"${currentVal === 'default' ? ' selected' : ''}>Global default</option>`,
                    `<option value="all"${currentVal === 'all' ? ' selected' : ''}>All outputs</option>`
                ];
                status.outputs.forEach(o => {
                    options.push(`<option value="${o.id}"${o.id === currentVal ? ' selected' : ''}>${o.name}</option>`);
                });
                partSelect.innerHTML = options.join('');
            }
        });
    }

    // Kept for symmetry with the other settings panels; MIDI routing is
    // intentionally not part of the seeded musical state.
    populate() {}
}

