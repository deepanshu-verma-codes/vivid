# Engineering Reasoning

## Architecture & Stability

The primary challenge of building a Chrome Extension screen recorder in Manifest V3 is stability. In V3, background Service Workers are ephemeral and can be terminated by the browser at any time, destroying any active `MediaRecorder` instances and resulting in corrupted or lost recordings.

### 1. The Offscreen Document Engine
To solve the ephemeral Service Worker problem, SnapStream utilizes the **Offscreen Document API**. 
- The background script orchestrates the session by calling `chrome.desktopCapture.chooseDesktopMedia` to securely obtain a stream ID.
- It then opens an invisible `offscreen.html` document and forwards the stream ID.
- The offscreen document runs the `MediaRecorder` API. Because it is a DOM environment tied to active media recording, Chrome will **not** terminate it while recording is active. This guarantees the recording survives tab switching, popup closures, and background service worker idling.

### 2. Progressive IndexedDB Storage
Storing massive video Blobs in RAM is a critical mistake in extension development. A 2-hour recording will crash the extension due to memory limits.
- SnapStream configures the `MediaRecorder` to emit chunks every 1000ms (`mediaRecorder.start(1000)`).
- As each chunk arrives, it is immediately flushed to **IndexedDB** using the `idb` wrapper.
- This results in a virtually infinite recording limit, bounded only by the user's hard drive space. It also provides crash resilience; if the browser dies, the chunks are already saved and can be recovered.

### 3. Shadow DOM UI Encapsulation
Injecting React into arbitrary web pages (like the floating toolbar) often results in CSS conflicts. The host page's styles might accidentally target the extension's UI, breaking the layout.
- We utilize the native Web Components **Shadow DOM** (`host.attachShadow({ mode: 'open' })`).
- The entire React tree for the toolbar is rendered *inside* the shadow root.
- TailwindCSS styles are imported as raw text (`?inline`) via Vite and injected directly into a `<style>` tag within the shadow root. This guarantees 100% style isolation.

### 4. Cross-Script State Sync without React Context
Traditional state management (Zustand, Redux) only lives within the bounds of a single Javascript environment. In an extension, the Popup, Content Script, and Background script are completely isolated.
- Instead of complex message-passing wrappers, we combined **Zustand with Chrome Storage Sync**.
- `useStore.js` initializes by reading from `chrome.storage.local`.
- It registers an `onChanged` listener. When the background script updates `isRecording`, the Chrome Storage event automatically fires across all active contexts (Popup and Content Scripts), instantly updating the Zustand state and causing React to re-render.
- This creates a magical "single source of truth" across the entire extension with minimal code.
