---
title: Export and storage
description: Render video and protect your local projects.
---

Code combines the file tree, scene navigation, Python editor and player. The status bar shows the selected scene and any translation errors. Use Ctrl+Space for completions and Ctrl+Enter to preview. Live runs again after typing pauses.

**Run only trusted Python.** Review all project files before approving a render. Python runs with your Windows user's file and network permissions. It is not sandboxed. Cancel in Code to stop the active job. Closing the desktop app stops a running render.

In Export, choose a scene, resolution and frame rate and select **Save clip**. Add saved clips to the sequence with the plus beside each clip. Reorder by dragging and play the sequence to review. Trim makes a separate clip. Set the sequence output resolution and frame rate, then select **Export sequence** and choose a destination for the H.264 MP4. Low-resolution inputs are upscaled if needed.

## Storage and backup

Open **Workspace folder** from Projects. Kinet creates `%LOCALAPPDATA%\studio.kinet.desktop` automatically. Projects holds one JSON file per project. Renders holds the source snapshots, logs, media and MP4 files. Render folders can grow large. Removing a render folder breaks references to that clip. WebView2 stores preferences, clip indexing and sequence order in its local profile.

Use **Save source ZIP** in the project menu for a portable backup of Python and embedded motion data. It excludes videos, clip metadata and sequence order. Save important MP4s separately. Back up the whole workspace with Kinet closed before resetting app data.
