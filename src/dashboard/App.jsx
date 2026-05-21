import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Download, Trash2, Video, Search, Play, FileVideo, Clock, Calendar, ExternalLink, Camera, Zap } from 'lucide-react';
import { getRecordings, getRecordingBlob, deleteRecording } from '../services/db';

export default function App() {
  const [recordings, setRecordings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [activeTab, setActiveTab] = useState('video'); // video, screenshot

  useEffect(() => {
    const init = async () => {
      const data = await loadRecordings();
      
      const urlParams = new URLSearchParams(window.location.search);
      const idParam = urlParams.get('id');
      if (idParam && data) {
        const item = data.find(r => r.id === idParam);
        if (item) {
          setActiveTab(item.type || 'video');
          handlePlay(idParam, data);
        }
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    };
    init();
  }, []);

  const loadRecordings = async () => {
    try {
      const data = await getRecordings();
      setRecordings(data);
      return data;
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Are you sure you want to delete this item?')) return;
    await deleteRecording(id);
    await loadRecordings();
    if (selectedVideo?.id === id) setSelectedVideo(null);
  };

  const handleDownload = async (id, title, type) => {
    const blob = await getRecordingBlob(id);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title}.${type === 'screenshot' ? 'png' : 'webm'}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePlay = async (id, data = recordings) => {
    const blob = await getRecordingBlob(id);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const recording = data.find(r => r.id === id);
    setSelectedVideo({ id, url, type: recording?.type || 'video' });
  };

  const formatSize = (bytes) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDate = (ts) => {
    return new Date(ts).toLocaleString(undefined, { 
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' 
    });
  };

  const filtered = recordings.filter(r => 
    (r.type || 'video') === activeTab && 
    r.title.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background text-slate-100 flex flex-col">
      {/* Navbar */}
      <nav className="border-b border-white/5 bg-surface/50 backdrop-blur-lg sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-gradient-to-tr from-violet-500 to-indigo-500 rounded-lg flex items-center justify-center shadow-lg shadow-violet-500/20">
              <Zap size={18} className="text-white" fill="currentColor" />
            </div>
            <h1 className="text-lg font-semibold tracking-wide">Vivid Dashboard</h1>
          </div>
          
          <div className="relative w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input 
              type="text" 
              placeholder="Search recordings..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-black/20 border border-white/10 rounded-full py-2 pl-10 pr-4 text-sm focus:outline-none focus:border-primary/50 transition-colors"
            />
          </div>
        </div>
      </nav>

      <main className="flex-1 max-w-7xl mx-auto px-6 py-8 w-full flex flex-col gap-8">
        
        {/* Tab Selector */}
        <div className="flex bg-surface p-1 rounded-xl self-start border border-white/5">
          <button 
            onClick={() => setActiveTab('video')}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-medium transition-all ${
              activeTab === 'video' ? 'bg-white/10 text-white shadow-sm' : 'text-slate-400 hover:text-slate-300'
            }`}
          >
            <Video size={16} /> My Recordings
          </button>
          <button 
            onClick={() => setActiveTab('screenshot')}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-lg text-sm font-medium transition-all ${
              activeTab === 'screenshot' ? 'bg-white/10 text-white shadow-sm' : 'text-slate-400 hover:text-slate-300'
            }`}
          >
            <Camera size={16} /> My Screenshots
          </button>
        </div>

        {/* Main List */}
        <div className="flex-1">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold">
              {activeTab === 'video' ? 'My Recordings' : 'My Screenshots'}
            </h2>
            <span className="text-slate-400 text-sm">
              {filtered.length} {activeTab === 'video' ? 'videos' : 'images'}
            </span>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1,2,3].map(i => (
                <div key={i} className="h-48 bg-surface rounded-2xl border border-white/5 animate-pulse" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400 border border-dashed border-white/10 rounded-2xl bg-surface/20">
              {activeTab === 'video' ? <FileVideo size={48} className="mb-4 opacity-20" /> : <Camera size={48} className="mb-4 opacity-20" />}
              <p className="text-lg font-medium text-slate-300">No {activeTab === 'video' ? 'recordings' : 'screenshots'} found</p>
              <p className="text-sm mt-1">Start capturing from the extension popup.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              <AnimatePresence>
                {filtered.map((rec) => (
                  <motion.div 
                    layout
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    key={rec.id}
                    className="group bg-surface rounded-2xl border border-white/5 hover:border-primary/30 transition-all overflow-hidden flex flex-col hover:shadow-xl hover:shadow-primary/5"
                  >
                    <div className="h-32 bg-black/40 relative flex items-center justify-center group-hover:bg-primary/5 transition-colors cursor-pointer" onClick={() => handlePlay(rec.id)}>
                      <div className="w-12 h-12 bg-white/10 rounded-full flex items-center justify-center backdrop-blur-md border border-white/10 group-hover:bg-primary group-hover:border-primary transition-all group-hover:scale-110 shadow-lg">
                        {rec.type === 'screenshot' ? <Camera size={20} className="text-white" /> : <Play size={20} className="text-white ml-1" />}
                      </div>
                      <div className="absolute top-2 right-2 px-2 py-1 bg-black/60 backdrop-blur-md rounded-md text-[10px] font-bold uppercase tracking-wider text-slate-300 border border-white/10">
                        {rec.type || 'video'}
                      </div>
                      <div className="absolute bottom-2 right-2 px-2 py-1 bg-black/60 backdrop-blur-md rounded-md text-xs font-mono text-slate-300">
                        {formatSize(rec.size)}
                      </div>
                    </div>
                    
                    <div className="p-4 flex-1 flex flex-col">
                      <h3 className="font-medium text-slate-200 truncate mb-2">{rec.title}</h3>
                      <div className="flex items-center gap-4 text-xs text-slate-400 mb-4 mt-auto">
                        <span className="flex items-center gap-1.5"><Calendar size={12} /> {formatDate(rec.date)}</span>
                      </div>
                      <div className="flex items-center justify-between pt-3 border-t border-white/5">
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleDownload(rec.id, rec.title, rec.type); }}
                          className="flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary-hover transition-colors"
                        >
                          <Download size={14} /> Download
                        </button>
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleDelete(rec.id); }}
                          className="p-1.5 text-slate-500 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>

      </main>

      {/* Video Player Modal */}
      <AnimatePresence>
        {selectedVideo && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/80 backdrop-blur-sm"
            onClick={() => setSelectedVideo(null)}
          >
            <motion.div 
              initial={{ scale: 0.95, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 20 }}
              className="bg-surface border border-white/10 rounded-2xl w-full max-w-5xl overflow-hidden shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-4 border-b border-white/5 flex items-center justify-between bg-black/20">
                <h3 className="font-medium">{selectedVideo.type === 'screenshot' ? 'Screenshot Preview' : 'Video Player'}</h3>
                <button 
                  onClick={() => setSelectedVideo(null)}
                  className="text-slate-400 hover:text-white px-3 py-1 bg-white/5 hover:bg-white/10 rounded-lg text-sm transition-colors"
                >
                  Close
                </button>
              </div>
              <div className="max-h-[80vh] bg-black flex items-center justify-center overflow-auto">
                {selectedVideo.type === 'screenshot' ? (
                  <img 
                    src={selectedVideo.url} 
                    alt="Screenshot"
                    className="max-w-full h-auto object-contain"
                  />
                ) : (
                  <video 
                    src={selectedVideo.url} 
                    controls 
                    autoPlay 
                    className="w-full max-h-full outline-none"
                  />
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
