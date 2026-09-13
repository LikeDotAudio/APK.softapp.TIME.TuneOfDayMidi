// Part of the APK.audio project — http://APK.audio — made by Anthony Kuzub
// MIT Licence. Free, for everyone, for ever. Full text in LICENSE at the root.
import { SettingsChords } from './settingsChords.js';
import { SettingsArp1 } from './settingsArp1.js';
import { SettingsArp2 } from './settingsArp2.js';
import { SettingsArpGeneric } from './settingsArpGeneric.js';
import { SettingsDrums } from './settingsDrums.js';
import { SettingsMidi } from './settingsMidi.js';

export const ARP_CONFIGS = [
    { num: 1, color: '#6366f1', label: '🎹 Wurli 12' },
    { num: 2, color: '#f97316', label: '🎛 Analog Lead' },
    { num: 3, color: '#a855f7', label: '🪕 Synth Pluck' },
    { num: 4, color: '#ec4899', label: '🔔 Glass Bell' },
    { num: 5, color: '#06b6d4', label: '🎻 Digital Harp' },
    { num: 6, color: '#84cc16', label: '🎸 Acid Bass' },
    { num: 7, color: '#e11d48', label: '🎶 Vibraphone' },
    { num: 8, color: '#3b82f6', label: '🥁 Marimba Synth' }
];

export class TabSettings {
    constructor(container, midiOut) {
        this.container = container;
        this.midiOut = midiOut;
        this.render();
    }

    render() {
        const arpMixerChannels = ARP_CONFIGS.map(c => `
            <div class="mixer-channel" style="border-top: 3px solid ${c.color};">
                <span>Arp ${c.num}</span>
                <input type="range" id="volume-arp${c.num}-boost" min="0.0" max="2.0" step="0.05" value="0.5">
                <div class="mixer-readout" id="volume-arp${c.num}-boost-readout">0.5</div>
            </div>
        `).join('');

        const arpPanes = ARP_CONFIGS.map(c => `
            <div class="settings-subtab-pane" id="subtab-arp${c.num}-pane" style="display: none;"></div>
        `).join('');

        this.container.innerHTML = `
            <!-- Mixer section before sub tabs -->
            <div class="mixer-section" style="display: flex; flex-wrap: wrap; gap: 8px;">
                <div class="mixer-channel" style="border-top: 3px solid #10b981;">
                    <span>Chords</span>
                    <input type="range" id="volume-chord-boost" min="0.0" max="2.0" step="0.05" value="2.0">
                    <div class="mixer-readout" id="volume-chord-boost-readout">2.0</div>
                </div>
                ${arpMixerChannels}
                <div class="mixer-channel" style="border-top: 3px solid #f43f5e;">
                    <span>Drums</span>
                    <input type="range" id="volume-drum-boost" min="0.0" max="2.0" step="0.05" value="1.75">
                    <div class="mixer-readout" id="volume-drum-boost-readout">1.75</div>
                </div>
                <div class="mixer-channel mixer-channel-midi" id="mixer-channel-midi" style="border-top: 3px solid #22d3ee;">
                    <span>MIDI</span>
                    <div class="midi-led" id="midi-led"></div>
                    <div class="mixer-readout" id="midi-mixer-readout">off</div>
                </div>
            </div>

            <!-- Sub Tab Content Panes -->
            <div class="settings-subtabs-content" style="width: 100%;">
                <!-- CHORDS PANE -->
                <div class="settings-subtab-pane" id="subtab-chords-pane"></div>

                ${arpPanes}

                <!-- DRUMS PANE -->
                <div class="settings-subtab-pane" id="subtab-drums-pane" style="display: none;"></div>

                <!-- MIDI PANE -->
                <div class="settings-subtab-pane" id="subtab-midi-pane" style="display: none;"></div>
            </div>
        `;

        // Instantiate sub-settings panels
        this.chordsPanel = new SettingsChords(document.getElementById('subtab-chords-pane'));
        
        this.arpPanels = {};
        this.arpPanels[1] = new SettingsArp1(document.getElementById('subtab-arp1-pane'));
        this.arpPanels[2] = new SettingsArp2(document.getElementById('subtab-arp2-pane'));
        for (let i = 3; i <= 8; i++) {
            const conf = ARP_CONFIGS.find(c => c.num === i);
            this.arpPanels[i] = new SettingsArpGeneric(
                document.getElementById(`subtab-arp${i}-pane`),
                i,
                conf.color,
                conf.label
            );
        }

        this.drumsPanel = new SettingsDrums(document.getElementById('subtab-drums-pane'));
        if (this.midiOut) {
            this.midiPanel = new SettingsMidi(document.getElementById('subtab-midi-pane'), this.midiOut);
        }

        // Bind mixer faders and channels to activate corresponding settings tabs
        const bindFaderToTab = (faderId, tabName) => {
            const fader = this.container.querySelector(`#${faderId}`);
            if (fader) {
                const triggerTabSwitch = () => {
                    this.activateTab(tabName);
                };
                fader.addEventListener('mousedown', triggerTabSwitch);
                fader.addEventListener('touchstart', triggerTabSwitch);
                fader.addEventListener('input', triggerTabSwitch);
            }
            
            const channelDiv = fader?.closest('.mixer-channel');
            if (channelDiv) {
                channelDiv.addEventListener('click', () => {
                    this.activateTab(tabName);
                });
            }
        };

        bindFaderToTab('volume-chord-boost', 'chords');
        ARP_CONFIGS.forEach(c => {
            bindFaderToTab(`volume-arp${c.num}-boost`, `arp${c.num}`);
        });
        bindFaderToTab('volume-drum-boost', 'drums');

        // The MIDI strip has no fader, so bind the whole channel to its pane.
        const midiChannel = this.container.querySelector('#mixer-channel-midi');
        if (midiChannel) {
            midiChannel.addEventListener('click', () => this.activateTab('midi'));
        }
    }

    /**
     * Mirror MIDI status onto the mixer strip so the state is visible without
     * opening the pane.
     */
    updateMidiStatus(status) {
        const led = this.container.querySelector('#midi-led');
        const readout = this.container.querySelector('#midi-mixer-readout');
        const live = status.enabled && !!status.outputId;
        if (led) led.classList.toggle('midi-led-live', live);
        if (readout) readout.innerText = live ? 'on' : (status.enabled ? 'no dev' : 'off');
        if (this.midiPanel) this.midiPanel.syncFromController(status);
    }

    activateTab(tabName) {
        this.container.querySelectorAll('.settings-subtab-pane').forEach(pane => {
            pane.style.display = 'none';
        });
        
        const activePane = this.container.querySelector(`#subtab-${tabName}-pane`);
        if (activePane) {
            activePane.style.display = 'block';
        }
    }

    populate(state) {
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

        // Sync mixer levels
        syncValue('volume-chord-boost', state.volumeChordBoost);
        ARP_CONFIGS.forEach(c => {
            syncValue(`volume-arp${c.num}-boost`, state[`volumeArp${c.num}Boost`]);
        });
        syncValue('volume-drum-boost', state.volumeDrumBoost);

        // Delegate state sync to sub-panels
        if (this.chordsPanel) this.chordsPanel.populate(state);
        for (let i = 1; i <= 8; i++) {
            if (this.arpPanels[i]) this.arpPanels[i].populate(state);
        }
        if (this.drumsPanel) this.drumsPanel.populate(state);
    }
}


