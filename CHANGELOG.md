# SilenceSkip changelog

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
