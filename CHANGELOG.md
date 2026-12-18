# SilenceSkip changelog

## 0.26.1-skip.16

- Add experimental tabs with independent history, playback handoff, lazy loading and local session restoration.
- Keep the tab strip scrollable on narrow windows and suspend idle pages after 15 minutes.
- Enable Skip silence for new profiles, move the switch above the graph and dim inactive controls.
- Document local and fork builds and add the build:silenceskip script.

## 0.26.1-skip.15

- Optionally mute accelerated pauses while preserving the player's volume and manual mute state.
- Show estimated time saved per playback and across sessions. Add experimental automatic threshold adjustment.
- Refresh the waveform icon and switch controls. Keep pre-analyzed jumps alongside the new mute option.
- Check all test modules with ESLint and run the full test suite before packaging.

## 0.26.1-skip.12

- Extract the Windows portable ZIP and run FreeTube SilenceSkip.exe. The Setup installer is still available.
- Verify all four packages with one signed SHA256SUMS manifest. Release notes include a checksum table.
- Sync FreeTube development through 82a9278, including SABR request, layout and translation changes. Silence detection is unchanged.

## 0.26.1-skip.11

- Move packaging to main and use a single numeric suffix for future releases.
- Verify build provenance and publish the commit, comparison, attestation link and package hashes in the run summary.
- Keep playback unchanged from the preceding candidate.

## Previous candidate (01fa0e7)

- Keep the previous playback code unchanged. Route optional update checks and release links to this fork and display release notes as text.
- Add Linux x64 AppImage and DEB, Windows x64 installer and portable build targets, checksums and a separate provenance job.
- Document audio handling and the scope of the source review.

## Playback baseline (729b729)

- Keep the v7 silence detector and player controls. Reuse audio buffers and display 60 bars over six seconds.
