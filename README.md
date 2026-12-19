# MIR Video Editor

A Windows desktop starter project for a simple timeline editor. It includes a dark MIR-style interface, media import, preview, drag/drop onto video/audio tracks, clip selection, split-at-playhead, delete, timeline zoom, and MP4 H.264 export through FFmpeg.

## Requirements
- Windows 10 or 11
- Node.js 20 or newer
- FFmpeg build that includes ffmpeg.exe and the libx264 encoder

## Run in development
1. Install Node.js.
2. Clone this repository.
3. Run npm install.
4. Put ffmpeg.exe in a new bin folder beside package.json.
5. Run npm start.

## Build Windows installer
Run npm run dist. The installer will be created in dist/.

## Current limitations
- This is an initial functional scaffold, not a finished non-linear editor.
- Export currently concatenates video clips in timeline order and exports H.264 MP4 at 1080p. Audio-track mixing, trim handles, transitions, project save/load, proxy media, and robust render progress are planned next.
- The .vod extension is included in the import picker, but .vod is not a single standardised container. Actual decoding depends on the codec/container used by the software that created it. FFmpeg support and a sample file will be needed to verify compatibility.
- The preview uses the system Chromium media decoder, so a file may import but not preview if Chromium does not support its codec.
- Packaged FFmpeg bundling and final installer verification are still required.
