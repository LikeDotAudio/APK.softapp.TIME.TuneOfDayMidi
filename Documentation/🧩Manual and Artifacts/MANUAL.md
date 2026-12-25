# Tune Of Day manual

This manual uses ASD-STE100 Simplified Technical English.

## Purpose

Tune Of Day makes music from the date and the time. It makes chords, arpeggios, bass, pads and drums. It plays the sound in your browser. It can also send MIDI to instruments.

## Before you start

- Serve the folder over HTTP. A file opened from disk does not load the modules.
- Use a browser with Web Audio.
- For MIDI, use a browser with Web MIDI and connect a MIDI device.

## Start the app

1. Run `python3 run.py` in the folder, or open the **Tune Of Day** tile.
2. Click **Engage Engine**.

`run.py` uses port 8000. If that port is busy, it uses the next free port.

## The screen

![Tune Of Day with the clock and the Matrix Harmonics tab](../%F0%9F%93%B8Shots/tune-of-day.png)

| Area | Content |
| --- | --- |
| Clock | Hour and minute hands, AM or PM, date |
| Matrix Harmonics tab | Key, tempo, loop length buttons and the chord array |
| Keyboard View tab | Notes on a keyboard |
| Instruments tab | Mixer, chord, arpeggiator, drum and MIDI panels |
| Footer | **SAVE SETTINGS** |

## Operate the app

1. Drag a clock hand to change the time.
2. Pick a date to change the date.
3. Press **4**, **8** or **16** to start a loop.
4. Press **0** to stop the loop.
5. Press the lock button to keep the current seed.

While the clock is not locked, the hands follow your system clock.

## Use MIDI

WARNING: Set instrument levels low before you enable MIDI output. A new note can be loud.

1. Open the **Instruments** tab.
2. Open the MIDI panel.
3. Enable MIDI.
4. Allow MIDI access in the browser.
5. Select the output.
6. Set the channel, velocity and enable for each part.
7. Press **All Notes Off** if a note stays on.

## Save the settings

1. Press **SAVE SETTINGS**.
2. Keep the downloaded `.json` file.
3. Use the text box to copy the summary.

The app cannot load a saved file.

## Troubleshooting

| Problem | Cause | Action |
| --- | --- | --- |
| No sound | The engine is not engaged | Click **Engage Engine** |
| A permission card shows for MIDI | The browser refused access | Allow MIDI in the site settings |
| An unsupported card shows | The browser has no Web MIDI | Use a different browser |
| Notes stay on | A note-off was lost | Press **All Notes Off** |
| Two parts sound the same | Both parts use one channel | Set a free channel for one part |
| The Arp 1 style choice has no effect | A known defect | Change the style of Arp 2 to Arp 8 |

## Limits

- The same date and time give the same settings. Random rests and note choices differ.
- The app sends no MIDI clock.
