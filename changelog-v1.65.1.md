# v1.65.1: a more human intro voice, captions below the picture

- **Voice:** Kokoro's full-quality model instead of the compressed int8 one (which sounded flatter), and a 60/40 blend of the `af_heart` and `af_bella` voices (Yash picked it from six samples).
- **Script rewritten to sound spoken, not read:** contractions, questions ("You know when you put your hand out of a car window?"), little asides ("Okay.", "Alright, here's the pro trick."), and a pause and speed set per line, so the delivery speeds up and slows down like a person. Same facts and numbers as v1.65.0.
- **Audio polish:** warmth and presence EQ, gentle compression, a light room echo, loudness levelled to -16 LUFS, and the Chaos Club anthem quietly underneath, dipping automatically whenever the voice speaks (`art/intro/polish.sh`).
- **Captions in their own strip:** the picture is shown at 84% at the top inside a lime frame, and the captions sit in the strip below it, so they never cover anything. Up to two rows; the font shrinks for long lines.
- The video is now 2 min 50 s, 5.8 MB (was 2:37, 5.3 MB). Menu card and How to Play button say "3 minutes".
- Includes v1.64.0, v1.64.1 and v1.65.0 (not pushed yet).
