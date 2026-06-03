# Trump Reference Phrase Comparison

A static portfolio demo that compares a short browser recording against selected Donald Trump reference phrase clips. The app extracts simple acoustic features in the frontend, compares them with a browser-generated reference profile, and returns explainable similarity scores for pitch/prosody, rhythm, energy, timing, pauses, and phrase/content match.

This is not a biometric system, not a transcription system, and not a production identity-verification tool.

## What The Project Does

The user selects a Trump reference phrase, listens to the local reference clip, records themselves saying the same phrase, and receives a set of transparent comparison scores. The app is designed to show how a lightweight browser-based audio comparison experience can be built without a backend, database, machine learning model, or speech-to-text service.

## Why I Built It

I built this as a portfolio project to explore explainable audio analysis and product design around AI/NLP-adjacent workflows. Instead of presenting a black-box "voice match" result, the demo breaks the comparison into understandable parts so a user can see whether they matched the reference timing, rhythm, pitch movement, energy, and pauses.

## Main Features

- Runs entirely in the browser as a static site.
- Works locally or on GitHub Pages.
- Includes small local Trump reference audio snippets under `assets/trump-references/`.
- Lets the user play the selected reference clip before recording.
- Records audio with the browser microphone through `MediaRecorder`.
- Extracts MVP acoustic features with the Web Audio API.
- Shows separate scores for acoustic similarity, confidence, pitch/prosody, rhythm, energy, timing, pauses, and phrase/content match.
- Includes plain-English explanations for each score.
- Includes a reference self-check button that runs the selected Trump clip through the same scoring path as a test recording.
- Clearly documents limitations and high-stakes misuse boundaries.

## Tech Stack

- HTML
- CSS
- JavaScript
- Web Audio API
- MediaRecorder API
- Static file serving for local development
- GitHub Pages compatible deployment

## Project Structure

```txt
.
├── assets/
│   └── trump-references/
│       ├── blue_wave_v1.wav
│       ├── counted_votes_v1.wav
│       ├── legal_votes_v1.wav
│       └── republican_woman_v1.wav
├── src/
│   ├── css/
│   │   └── styles.css
│   └── js/
│       ├── app.js
│       └── scoring.js
├── index.html
├── package.json
├── .gitignore
└── README.md
```

## How The Scoring Works

1. The selected reference clip is loaded from `assets/trump-references/`.
2. The browser decodes the audio with the Web Audio API.
3. `src/js/app.js` extracts approximate acoustic features:
   - average pitch, pitch variation, and pitch contour
   - loudness mean, loudness variation, and energy contour
   - speaking-rate proxy from energy peaks
   - total duration and speech duration
   - pause amount and pause distribution
4. The extracted reference features are converted into a comparison profile.
5. The user's recording is decoded and processed with the same frontend feature extractor.
6. `src/js/scoring.js` compares the user features against the selected reference profile.
7. The final Reference Match Score combines acoustic similarity and confidence.
8. A timing-based phrase/content gate checks whether duration, speaking rate, pauses, and timing roughly match the selected phrase. It does not transcribe speech or verify exact words.

The scoring API exposed by `src/js/scoring.js` is:

```js
window.VoiceScoring.scoreAgainstProfile(features, profile)
```

## Running Locally

This project has no required runtime dependencies. It is a static site.

### Option 1: Run With npm

```bash
npm install
npm start
```

Then open:

```txt
http://localhost:8080
```

### Option 2: Run With Python Directly

```bash
python3 -m http.server 8080
```

Then open:

```txt
http://localhost:8080
```

### Option 3: Open The HTML File

You can open `index.html` directly in a modern browser, but microphone permissions and local audio loading can be more reliable when served through `localhost`.

## Development Checks

Run a JavaScript syntax check:

```bash
npm run check
```

## Demo Screenshots

Add screenshots here after deploying or capturing the local demo.

```md
![Demo landing screen](docs/screenshots/demo-landing.png)
![Scoring results screen](docs/screenshots/scoring-results.png)
```

Suggested screenshots:

- The main demo view with a selected reference phrase.
- A completed scoring result.
- The reference self-check showing the known-good high score.

## Known Limitations

- It does not transcribe speech.
- It does not verify the exact words spoken.
- It does not use Whisper, Faster-Whisper, or any speech-to-text model.
- It does not use a backend, database, user account system, or server-side model.
- A different phrase with similar timing may still score reasonably well.
- Browser feature extraction is an MVP approximation, not a calibrated speech science toolkit.
- The reference clips are local static assets, not enrolled biometric voiceprints.
- The score should be interpreted as an explainable acoustic similarity demo, not a production-grade speaker verification result.
- It should not be used for identity verification, hiring decisions, medical purposes, legal purposes, or any high-stakes use.

## Future Improvements

- Add optional speech-to-text for phrase verification while preserving the acoustic score breakdown.
- Add more reference phrases and richer metadata.
- Add waveform overlays for reference vs. user recording.
- Add better pitch tracking and voiced/unvoiced detection.
- Add a calibration step for microphone volume and background noise.
- Add automated browser tests for the reference self-check flow.
- Add a polished screenshots folder for portfolio presentation.

## Portfolio Notes

This project demonstrates product thinking around an AI/NLP-adjacent experience without relying on a black-box model. A non-technical reviewer can understand the problem: compare a user's spoken attempt against a known reference phrase and explain what matched.

It highlights:

- **Audio analysis:** browser-side feature extraction for pitch, rhythm, energy, timing, and pauses.
- **Frontend demo design:** a static, interactive experience that can run on GitHub Pages.
- **Scoring logic:** explainable similarity scores instead of a single opaque output.
- **User feedback:** separate score cards and plain-English explanations help users understand the result.
- **AI/NLP product thinking:** the app is designed around voice and phrase comparison while being honest about what it does not do.
- **Limitations and tradeoffs:** the README and UI clearly state that this is not transcription, biometric identity verification, or a high-stakes decision tool.

## Deployment Notes

This project can be deployed as a static GitHub Pages site.

1. Push the repository to GitHub.
2. Open the repository settings.
3. Go to **Pages**.
4. Select the `main` branch and repository root.
5. Save and open the generated GitHub Pages URL.

## License

MIT
