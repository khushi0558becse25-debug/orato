# ORATO interface, leaderboard, and richer performance analysis

## What will change
- Refine the existing ORATO interface with tighter spacing, clearer hierarchy, improved cards, and a more polished recording/report experience while preserving the current structure.
- Add a dedicated weekly leaderboard reachable from both navigation bars. It will show the learner’s latest AI score alongside clearly presented sample competitors, ranks, streaks, and format filters.
- Expand the post-recording report into distinct sections for transcript quality, filler-word usage, stronger alternative phrasing, body language, eye contact, and voice modulation.
- Make the recording room collect evidence needed for those delivery sections when camera and microphone access is enabled. If evidence is missing, the report will clearly say it could not be measured rather than invent feedback.

## Analysis behavior
- Capture a small set of camera frames during the performance for visible posture, gestures, facial engagement, and gaze-direction observations.
- Collect microphone loudness variation for a basic modulation signal; retain transcript timing for pace.
- Send the transcript, browser measurements, and available visual evidence to the AI analyzer.
- Return evidence-based findings, exact filler counts, cited transcript excerpts, rewritten alternatives, and actionable drills.
- Clearly label confidence and measurement limitations for camera- and microphone-based observations.

## Technical details
- Extend the strict analysis response format and prompt in the existing analysis endpoint.
- Extend the current static client’s capture, report rendering, navigation, and leaderboard screen without adding accounts or persistent cloud storage.
- Keep camera frames temporary in memory and use them only for the requested analysis; do not save them in local storage.
- Verify the main dashboard, recording flow, report, and leaderboard at desktop and mobile sizes, then confirm the AI endpoint with a real request.
