// Part of the APK.audio project — http://APK.audio — made by Anthony Kuzub
// MIT Licence. Free, for everyone, for ever. Full text in LICENSE at the root.
import { LISTS } from './layout.js';

/* One settings panel for every arpeggiator, 1 to 8. Arp 1 and Arp 2 used to be
   two hand-copied classes (settingsArp1.js / settingsArp2.js) that differed only
   in ids and colour. Arp 1 predates the numbered scheme: its style select is
   `arp-style-select` and its state key `arpStyleIndex` (main.js, style.js and
   saveIt.js read those), so those two names are options rather than renamed. */
export class SettingsArpGeneric {
    constructor(container, arpNum, color, instrumentLabel, options = {}) {
        this.container = container;
        this.arpNum = arpNum;
        this.color = color;
        this.instrumentLabel = instrumentLabel;
        this.styleSelectId = options.styleSelectId || `arp-style-${arpNum}-select`;
        this.styleStateKey = options.styleStateKey || `arpStyle${arpNum}Index`;
        this.render();
    }

    render() {
        const num = this.arpNum;
        this.container.innerHTML = `
            <div class="settings-card">
                <h3 style="color: ${this.color};">Global Arp ${num} Style</h3>
                <div class="selector-container" style="width: 100%;">
                    <span>Voicing Mode:</span>
                    <select id="arp${num}-voicing-select"></select>
                </div>
                <div class="selector-container" style="width: 100%;">
                    <span>Arpeggiator ${num} Style (Time):</span>
                    <select id="${this.styleSelectId}"></select>
                </div>
            </div>

            <div class="settings-card">
                <h3 style="color: ${this.color};">Arpeggiator ${num} (${this.instrumentLabel}) Settings</h3>
                <div class="selector-container" style="width: 100%;">
                    <span>Playback Mode:</span>
                    <select id="arp${num}-mode-select"></select>
                </div>
                <div class="selector-container" style="width: 100%;">
                    <span>Melodic Pattern:</span>
                    <select id="arp${num}-pattern-select"></select>
                </div>
                 <div class="selector-container" style="width: 100%;">
                    <span>Rest Mode:</span>
                    <select id="arp${num}-rest-select"></select>
                </div>
                 <div class="selector-container" style="width: 100%;">
                    <span>Arpeggiator Notes (Length):</span>
                    <select id="arp${num}-note-count-select"></select>
                </div>
                <div class="selector-container" style="width: 100%;">
                    <span>Latch Mode:</span>
                    <input type="checkbox" id="arp${num}-latch-checkbox" style="width: 20px; height: 20px; cursor: pointer;">
                </div>
                <div class="selector-container" style="width: 100%;">
                    <span>Gate Length:</span>
                    <input type="range" id="arp${num}-gate-slider" min="0.1" max="1.5" step="0.05" value="0.6">
                </div>
                <div class="selector-container" style="width: 100%;">
                    <span>Swing Timing:</span>
                    <input type="range" id="arp${num}-swing-slider" min="0" max="100" step="1" value="0">
                </div>
            </div>
        `;

        this.populateSelect(document.getElementById(`arp${num}-voicing-select`), LISTS.voicingModes, 'single');
        this.populateSelect(document.getElementById(`arp${num}-mode-select`), LISTS.arpModes, 'up');
        this.populateSelect(document.getElementById(`arp${num}-pattern-select`), LISTS.arpPatternStyles, 'straight');
        this.populateSelect(document.getElementById(`arp${num}-rest-select`), LISTS.arpRests, 'none');
        this.populateSelect(document.getElementById(`arp${num}-note-count-select`), LISTS.arpNoteCounts, '8');
    }

    populateSelect(selectEl, listData, defaultValue) {
        if (!selectEl) return;
        selectEl.innerHTML = '';
        listData.forEach(item => {
            const opt = document.createElement('option');
            opt.value = item.value;
            opt.innerText = item.label;
            if (item.value === defaultValue) {
                opt.selected = true;
            }
            selectEl.appendChild(opt);
        });
    }

    populate(state) {
        const num = this.arpNum;
        const syncValue = (id, val) => {
            const el = document.getElementById(id);
            if (el) {
                if (el.type === 'checkbox') {
                    el.checked = !!val;
                } else {
                    el.value = val;
                    const readout = document.getElementById(`${id}-readout`);
                    if (readout) {
                        readout.innerText = typeof val === 'number' ? val.toFixed(1) : val;
                    }
                }
            }
        };

        syncValue(`arp${num}-voicing-select`, state[`arp${num}Voicing`]);
        syncValue(this.styleSelectId, state[this.styleStateKey]);
        syncValue(`arp${num}-mode-select`, state[`arp${num}Mode`]);
        syncValue(`arp${num}-pattern-select`, state[`arp${num}Pattern`]);
        syncValue(`arp${num}-rest-select`, state[`arp${num}Rest`]);
        syncValue(`arp${num}-note-count-select`, state[`arp${num}NoteCount`]);
        syncValue(`arp${num}-latch-checkbox`, state[`arp${num}Latch`]);
        syncValue(`arp${num}-gate-slider`, state[`arp${num}Gate`]);
        syncValue(`arp${num}-swing-slider`, state[`arp${num}Swing`]);
    }
}
