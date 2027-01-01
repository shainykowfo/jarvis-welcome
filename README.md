![Two claps later: the reactor has become a sphere, the greeting is spoken, the panels are open](docs/scene.webp)

# Jarvis Welcome

Come home, clap twice, say "Wake up, daddy's home". The screens light up, a reactor assembles itself, music starts, and a dry British butler reports that everything is running.

**[Download](https://github.com/shainykowfo/jarvis-welcome/releases/latest)** · Windows 10/11 and macOS 13+ · free, MIT · English, German and Russian

## What it does

![Weather, time, memory and headlines around the sphere](docs/panels.webp)

- **It waits for two claps and a sentence.** Either one alone does nothing, so applause on TV stays harmless. English, German and Russian all work: "Wach auf, Daddy ist zuhause" or "Просыпайся, папочка вернулся" opens the same show.
- **It wakes the screens.** If they went dark while you were out, they come back on first.
- **It is one continuous scene.** Metal parts fly in and lock into a reactor. It bursts, the sparks spell the greeting, and a sphere is born from them. All of it runs live on your graphics card, on every monitor you have.
- **It talks.** Openers, status lines and closers change every time and follow the hour. Subtitles light up word by word.
- **It shows what you want to know when you come in.** Weather for your city, the time and date, how the computer is doing, and fresh headlines.
- **It plays music.** A built-in theme, or your own song by YouTube link in the official player.

## The window

![The window: a live reactor on the left, settings on the right](docs/window.webp)

Click the tray icon (the menu bar icon on a Mac) to open it. The reactor moves with your microphone, so you can see whether you are heard, and **Play the scene** shows everything without a single clap. The language switch changes the window, the tray, the scene, the voice and the news together.

| Setting | What it changes |
|---|---|
| Wake phrase | English, German, Russian or any of them |
| City | Weather, and the place the globe turns to |
| Your own song | A YouTube link instead of the built-in theme |
| Stay quiet during calls | No scene while another app uses the microphone |
| Always ready | Keeps the scene and the speech model loaded. Faster, about 1.5 GB of memory |
| Start with Windows / Start at login | Listens from the moment you sign in |

`Esc` or a click ends the scene.

## Install

**Windows.** Run `Jarvis-Welcome-Setup-….exe` from [Releases](https://github.com/shainykowfo/jarvis-welcome/releases/latest). It installs for your user only and needs no administrator rights. The installer is not code-signed, so SmartScreen may warn you: **More info → Run anyway**.

**Mac.** Take `…-macos-arm64.dmg` for an M-series Mac or `…-macos-x64.dmg` for an Intel one (built and started on a test machine, but the scene itself has not been seen on Intel yet), and drag the app to Applications. It is not signed with a paid Apple certificate, so the first start is blocked: open **System Settings → Privacy & Security**, scroll down and press **Open Anyway**. Then allow the microphone. A Mac with a closed lid sleeps and cannot hear you.

On the first start, press **Download** in the window. The speech model is 490 MB, comes from the official sherpa-onnx release and is checked before use.

**Check for updates** in the window finds a new version, downloads it and installs it. On a Mac it opens the download page instead. Your settings stay.

The Russian scene has subtitles but no recorded voice yet.

## Privacy

- The microphone is processed on this computer. A few seconds of sound stay in memory and are never saved or sent.
- Speech recognition starts only after two claps.
- What goes out: your city's coordinates to Open-Meteo, plain requests to public news feeds, a version check on GitHub, and YouTube if you add a song.
- **Listen** in the tray or menu bar menu switches the microphone off completely.

## How well it hears

Measured on synthetic voices with simulated distance, echo and noise, claps included:

| | Fired |
|---|---|
| English phrase, 24 recordings in 6 conditions | 139 of 144 |
| German phrase, 8 recordings in 6 conditions | 47 of 48 |
| Russian phrase, 7 recordings in 6 conditions | 42 of 42 |
| Other sentences after two claps | 0 of 104 |

Real rooms differ. If it misses you, watch the reactor and clap a little sharper.

## How it works

A small Python program listens. It finds claps by arithmetic, Silero VAD notices speech, and NVIDIA Parakeet v3 reads the sentence through sherpa-onnx. The scene and the window are one Electron app with three.js. The scene is prepared in a hidden window right after the claps, so it is there when you finish the sentence.

## Build it yourself

Node 22+, Python 3.12:

```powershell
npm ci
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
npm run bundle
.venv\Scripts\python listen.pyw --window
```

`npm test` checks the phrase rules and that no Russian slips into the English version. `npm run dist` builds the installer. On a Mac use `.venv/bin/` instead of `.venv\Scripts\` and `npm run dist:mac`.

This is the first version. If something does not work, please [open an issue](https://github.com/shainykowfo/jarvis-welcome/issues).

## Licence

Code: [MIT](LICENSE). The voice recordings were made with ElevenLabs and are for non-commercial use. Everything else is in [THIRD_PARTY.md](THIRD_PARTY.md).

Fan-made. Not affiliated with or endorsed by Marvel or Disney.
