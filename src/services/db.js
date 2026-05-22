import { openDB } from 'idb';

const DB_NAME = 'SnapStreamDB';
const DB_VERSION = 1;

// Initialize IndexedDB
export const initDB = async () => {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('recordings')) {
        const store = db.createObjectStore('recordings', { keyPath: 'id' });
        store.createIndex('date', 'date');
      }
      if (!db.objectStoreNames.contains('chunks')) {
        const chunkStore = db.createObjectStore('chunks', { autoIncrement: true });
        chunkStore.createIndex('recordingId', 'recordingId');
      }
    },
  });
};

// Save a video chunk during recording
export const saveChunk = async (recordingId, blob) => {
  const db = await initDB();
  await db.add('chunks', { recordingId, blob });
};

// Finalize the recording by compiling chunks into metadata
export const finalizeRecording = async (recordingId, metadata) => {
  const db = await initDB();
  
  // Calculate total size
  const tx = db.transaction('chunks', 'readonly');
  const index = tx.store.index('recordingId');
  const chunks = await index.getAll(recordingId);
  const size = chunks.reduce((acc, chunk) => acc + chunk.blob.size, 0);

  await db.put('recordings', {
    id: recordingId,
    date: Date.now(),
    status: 'completed',
    size,
    type: 'video',
    ...metadata,
  });
};

// Save a screenshot as a recording
export const saveScreenshot = async (id, blob, metadata) => {
  const db = await initDB();
  
  // Save as a single chunk
  await db.add('chunks', { recordingId: id, blob });

  // Save metadata
  await db.put('recordings', {
    id,
    date: Date.now(),
    status: 'completed',
    size: blob.size,
    type: 'screenshot',
    ...metadata,
  });
};

// Retrieve all completed recordings for the dashboard
export const getRecordings = async () => {
  const db = await initDB();
  const tx = db.transaction('recordings', 'readonly');
  const store = tx.objectStore('recordings');
  const index = store.index('date');
  
  // Get all and sort by date descending
  const recordings = await index.getAll();
  return recordings.sort((a, b) => b.date - a.date);
};

// Retrieve the actual video/image Blob for playback or download
export const getRecordingBlob = async (recordingId) => {
  const db = await initDB();
  const tx = db.transaction(['chunks', 'recordings'], 'readonly');
  const chunksIndex = tx.objectStore('chunks').index('recordingId');
  const chunks = await chunksIndex.getAll(recordingId);
  const recording = await tx.objectStore('recordings').get(recordingId);
  
  if (!chunks || chunks.length === 0) return null;
  
  const type = recording?.type === 'screenshot' ? 'image/png' : 'video/webm';
  return new Blob(chunks.map(c => c.blob), { type });
};

// Delete a recording and its chunks
export const deleteRecording = async (recordingId) => {
  const db = await initDB();
  
  // Delete chunks
  const tx = db.transaction('chunks', 'readwrite');
  const index = tx.store.index('recordingId');
  const keys = await index.getAllKeys(recordingId);
  for (const key of keys) {
    await tx.store.delete(key);
  }
  await tx.done;

  // Delete metadata
  await db.delete('recordings', recordingId);
};