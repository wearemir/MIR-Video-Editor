# MIR Video Editor

MIR Video Editor is a Windows desktop starter editor built with Electron and FFmpeg.

## Current features
- Dark MIR-branded editing interface.
- Import common video/audio formats; `.vod` is offered in the picker, but decoding depends on the file's actual container/codec.
- Media library and preview monitor.
- Video and audio timeline tracks.
- Drag media from the library onto the appropriate track.
- Move timeline clips by dragging.
- Trim clip start/end with the clip edge handles.
- Split selected clips at the playhead.
- Delete clips and zoom the timeline.
- Preview seeks to the clip under the playhead and follows playback.
- MP4/H.264 1080p export at 30 or 60 FPS.
- Audio clips are mixed into the MP4 export.

## Build a Windows installer
The GitHub Actions workflow `.github/workflows/build-windows.yml` downloads an FFmpeg essentials build, packages it with the application, and creates a Windows NSIS installer on pushes to `main` or when manually dispatched.

After a successful workflow run:
1. Open the repository's **Actions** tab.
2. Open the **Build Windows installer** run.
3. Download the `MIR-Video-Editor-Windows` artifact.

## Run locally
Requirements: Windows 10/11 and Node.js 20+.

```powershell
npm install
# Place ffmpeg.exe in .\\bin\\ffmpeg.exe
npm start
```

To package locally after placing FFmpeg in `bin`:

```powershell
npm run dist
```

## Current limitations
This is an early version, not yet a production-grade nonlinear editor. Export currently concatenates video clips in timeline order, so timeline gaps are not preserved as black/silent gaps. Audio clips are delayed against the timeline start, but advanced mixing, fades, gain controls, transitions, project save/load, undo/redo, frame-accurate thumbnails, and robust render-time percentage estimates remain future work.

The `.vod` extension is not a single universal video container. Listing it in the import dialog does not guarantee that every VOD file can be decoded. A representative sample and FFmpeg probe are required to verify a particular VOD source. The preview uses Chromium's media decoder, which may support fewer codecs than FFmpeg.
