# SnapStream - The Ultimate Capture & Recording Tool

SnapStream is a premium, high-performance Chrome Extension designed for professionals who need seamless screen recording and powerful webpage capturing capabilities. Built with a modern tech stack and a focus on elegant UX, SnapStream offers a stable, local-first experience for all your media capture needs.

## Features

- 🎥 **Professional Recording:** Capture your entire screen or specific windows with high-fidelity video.
- 📸 **Advanced Screenshots:**
    - **Visible Part:** Instantly capture your current view.
    - **Whole Page:** Automatically scroll and capture entire webpages into a single, seamless image.
- 🎙️ **Multi-Source Audio:** Record your microphone and system audio simultaneously.
- 🪄 **Floating Toolbar:** A sleek, draggable control panel that appears during recording, isolated via Shadow DOM to prevent conflicts with website styles.
- ⏸️ **Pause & Resume:** Full control over your recording session with seamless pause/resume functionality.
- 🛡️ **Crash Resilience:** Powered by a Manifest V3 Offscreen Document architecture that saves data chunks to IndexedDB every second. Your work is safe even if the browser restarts.
- 🎨 **Segmented Dashboard:** A beautiful, organized gallery to manage your recordings and screenshots separately.
- 💾 **Privacy First:** All data is stored locally in your browser. No accounts or cloud uploads required.

## Tech Stack

- **Framework:** React 18, Vite
- **Styling:** TailwindCSS, Lucide React
- **Animations:** Framer Motion
- **State Management:** Zustand + Chrome Storage Sync
- **Storage:** IndexedDB (`idb`)
- **Engine:** MediaRecorder API, Offscreen Documents, Canvas API (for screenshot stitching)

## Installation

1. **Clone the Repository:**
   ```bash
   git clone https://github.com/deepanshu-verma-codes/snap-stream.git
   ```
2. **Install Dependencies:**
   ```bash
   npm install
   ```
3. **Build the Project:**
   ```bash
   npm run build
   ```
   This will generate a `dist/` folder containing the compiled extension.

4. **Load into Chrome:**
   - Open Chrome and go to `chrome://extensions/`.
   - Enable **Developer mode** (toggle in the top right).
   - Click **Load unpacked**.
   - Select the `dist` folder from your project directory.

## How to Use

### Recording
1. Click the **SnapStream** icon in your extension toolbar.
2. Ensure you are on the **Screen** tab.
3. Toggle Microphone or Camera Preview as needed.
4. Click **Start Recording** and choose the screen/window you wish to capture.
5. Use the floating toolbar on the page to pause, resume, or stop.

### Screenshots
1. Open the extension popup.
2. Switch to the **Screenshot** tab.
3. Select **Visible Part** for a quick snap or **Whole Page** for a full-length capture.
4. The extension will automatically handle the capture and open your dashboard.

### Managing Captures
- Click the **Home** icon in the popup or wait for auto-redirection to open the **SnapStream Dashboard**.
- Toggle between **My Recordings** and **My Screenshots** to view your library.
- Preview, download, or delete your captures directly from the dashboard.

## Architecture

For more details on the technical design and product philosophy, refer to the files in the `docs/` directory.
