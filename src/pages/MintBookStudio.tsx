import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useStore } from '../contexts/StoreContext';
import { UserCircle, Wallet, Plus, Upload, CheckCircle, Mic, ArrowLeft, FileText, Sparkles } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import api from '../utils/api';
import ttsService from '../services/ttsService';
import { VoiceService } from '../services/voiceService';
import { SegmentType, type Book, type VoiceProfile } from '../types';
import { toast } from 'sonner';

export default function MintBookStudio() {
  const { user } = useAuth();
  const { refreshBooks } = useStore();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [bookTitle, setBookTitle] = useState('');
  const [chunks, setChunks] = useState<string[]>([]);
  const [voices, setVoices] = useState<VoiceProfile[]>(() => VoiceService.getAvailableVoices());
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('elena-stem');
  const [isCloning, setIsCloning] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [mintedBook, setMintedBook] = useState<{ title: string; segments: Book['content']; durationMs: number } | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setFile(picked);
    if (!bookTitle) {
      setBookTitle(picked.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
    }
    setUploadProgress(25);
    try {
      const res = await api.studio.processManuscript(picked, undefined, picked.name);
      setUploadProgress(100);
      setChunks(res.preview && res.preview.length > 0 ? res.preview : ['Chapter 1: Foundations and Worked Examples']);
      setStep(2);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to process manuscript');
      setUploadProgress(0);
    }
  };

  const handleQuickClone = async () => {
    setIsCloning(true);
    try {
      const cloned = await VoiceService.cloneVoice(`${user?.name || 'Creator'} Voice`, 'Custom', []);
      setVoices(VoiceService.getAvailableVoices());
      setSelectedVoiceId(cloned.id);
      toast.success(`Enrolled "${cloned.name}"!`);
    } catch {
      toast.error('Failed to enroll voice profile');
    } finally {
      setIsCloning(false);
    }
  };

  const handleGenerate = async () => {
    setIsGenerating(true);
    try {
      const sourceChunks = chunks.length > 0 ? chunks : ['Introduction to Physics and Kinematics: $$v = u + at$$.'];
      let totalDurationMs = 0;
      const segments: Book['content'] = [];

      for (let i = 0; i < sourceChunks.length; i++) {
        const text = sourceChunks[i];
        const synth = await ttsService.synthesizeChapter(text, {
          voice: selectedVoiceId,
          language: 'en',
        });
        totalDurationMs += synth.durationMs;
        segments.push({
          id: `mint-seg-${i + 1}`,
          text,
          type: text.includes('$') ? SegmentType.FORMULA : SegmentType.TEXT,
          visualContent: text.includes('$') ? text.replace(/\$\$/g, '') : undefined,
          visualDescription: `Segment ${i + 1}`,
          audioUrl: synth.audioUrl,
        });
      }

      setMintedBook({
        title: bookTitle.trim() || 'Minted STEM Audiobook',
        segments,
        durationMs: totalDurationMs,
      });
      setStep(3);
      toast.success('Audiobook audio synthesized via native formant engine!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Audio synthesis failed');
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePublishToStore = async () => {
    if (!mintedBook) return;
    setIsPublishing(true);
    try {
      const created = await api.books.create({
        title: mintedBook.title,
        author: user?.name || 'QuantumMint Author',
        creatorId: user?.id || 'seller-1',
        description: `Minted STEM interactive audiobook generated from ${file?.name || 'manuscript'}.`,
        price: 15,
        priceUSD: 15,
        priceSLL: 350000,
        status: 'published',
        category: 'Science',
        genre: 'STEM',
        coverUrl: 'icon:sparkles',
        totalDuration: Math.max(60, Math.round(mintedBook.durationMs / 1000)),
        content: mintedBook.segments,
        chapters: [
          {
            id: 'ch-1',
            title: 'Chapter 1: Full Minted Narration',
            duration: Math.max(60, Math.round(mintedBook.durationMs / 1000)),
            durationMs: mintedBook.durationMs,
            audioUrl: mintedBook.segments[0]?.audioUrl || '',
            content: mintedBook.segments.map((s) => s.text).join('\n\n'),
            text: mintedBook.segments.map((s) => s.text).join('\n\n'),
          },
        ],
        voiceProfileId: selectedVoiceId,
      });
      await refreshBooks();
      toast.success('Published to QuantumMint Store!');
      navigate(`/book/${created.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to publish book');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white flex flex-col">
      {/* Top Bar */}
      <header className="bg-gray-900/50 border-b border-gray-800 px-8 py-4 flex justify-between items-center backdrop-blur-md sticky top-0 z-10">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/studio')}
            className="p-2 hover:bg-gray-800 rounded-full transition-colors text-gray-400"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-xl font-bold bg-gradient-to-r from-teal-400 to-emerald-400 bg-clip-text text-transparent">
            Creator Studio
          </h1>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-800 rounded-full border border-gray-700">
            <Wallet size={16} className="text-teal-400" />
            <span className="text-sm font-medium">
              SLL {(user?.walletBalance?.sll ?? 450).toLocaleString()}
            </span>
          </div>
          <div className="flex items-center gap-3 pl-6 border-l border-gray-800">
            <div className="text-right">
              <p className="text-sm font-semibold">{user?.name || 'Creator'}</p>
              <p className="text-xs text-gray-400 uppercase tracking-wider">{user?.role || 'Author'}</p>
            </div>
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-teal-500 to-emerald-600 flex items-center justify-center text-white shadow-lg shadow-teal-500/20">
              <UserCircle size={24} />
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 p-8 overflow-y-auto">
        <div className="max-w-4xl mx-auto">
          <div className="mb-12">
            <h2 className="text-3xl font-bold text-white mb-2">Mint New Audiobook</h2>
            <p className="text-gray-400">Transform your manuscript into a synchronized STEM audiobook in minutes.</p>
          </div>

          {/* Stepper */}
          <div className="flex items-center mb-12 relative">
            {[1, 2, 3].map((s) => (
              <React.Fragment key={s}>
                <div className="flex flex-col items-center z-10">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all duration-300 ${
                    step >= s ? 'bg-teal-600 border-teal-600 text-white' : 'bg-gray-900 border-gray-700 text-gray-500'
                  }`}>
                    {step > s ? <CheckCircle size={20} /> : s}
                  </div>
                  <span className={`text-xs mt-2 font-medium ${step >= s ? 'text-teal-400' : 'text-gray-500'}`}>
                    {s === 1 ? 'Upload' : s === 2 ? 'Voice' : 'Success'}
                  </span>
                </div>
                {s < 3 && (
                  <div className={`flex-1 h-0.5 mx-4 transition-all duration-500 ${
                    step > s ? 'bg-teal-600' : 'bg-gray-800'
                  }`} />
                )}
              </React.Fragment>
            ))}
          </div>

          {/* Step 1: Upload */}
          {step === 1 && (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="border-2 border-dashed border-gray-700 rounded-2xl p-16 text-center hover:border-teal-500/50 hover:bg-teal-500/5 transition-all group">
                <div className="w-20 h-20 bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform duration-300">
                  <Upload className="w-10 h-10 text-gray-400 group-hover:text-teal-400" />
                </div>
                <h3 className="text-2xl font-semibold mb-2">Upload Manuscript</h3>
                <p className="text-gray-400 mb-8 max-w-sm mx-auto">
                  Select your PDF or TXT manuscript. We will automatically chunk formulas and text for narration.
                </p>
                <input type="file" accept=".pdf,.txt,.md" onChange={handleFileUpload} className="hidden" id="file-upload" />
                <label
                  htmlFor="file-upload"
                  className="inline-flex items-center gap-2 bg-teal-600 hover:bg-teal-500 text-white px-8 py-4 rounded-xl cursor-pointer font-bold transition-all shadow-lg shadow-teal-600/20 active:scale-95"
                >
                  <Plus size={20} />
                  Browse Files
                </label>
              </div>

              {uploadProgress > 0 && uploadProgress < 100 && (
                <div className="bg-gray-900 p-6 rounded-xl border border-gray-800">
                  <div className="flex justify-between mb-2 text-sm font-medium">
                    <span>Uploading & Chunking...</span>
                    <span className="text-teal-400">{uploadProgress}%</span>
                  </div>
                  <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-teal-500 transition-all duration-300 ease-out"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Step 2: Voice Selection & Generation */}
          {step === 2 && (
            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="bg-gray-900 p-6 rounded-2xl border border-gray-800">
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-400 mb-2">
                  Audiobook Title
                </label>
                <input
                  type="text"
                  value={bookTitle}
                  onChange={(e) => setBookTitle(e.target.value)}
                  placeholder="Enter book title"
                  className="w-full bg-gray-950 border border-gray-700 rounded-xl px-4 py-2.5 text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="bg-gray-900 p-8 rounded-2xl border border-gray-800">
                <div className="flex items-center gap-3 mb-6">
                  <Mic className="text-teal-400" size={24} />
                  <h3 className="text-xl font-bold">Select Voice Model</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {voices.slice(0, 3).map((voice) => {
                    const active = selectedVoiceId === voice.id;
                    return (
                      <div
                        key={voice.id}
                        onClick={() => setSelectedVoiceId(voice.id)}
                        className={`border-2 p-6 rounded-xl cursor-pointer relative transition-all ${
                          active
                            ? 'border-teal-500 bg-teal-500/10'
                            : 'border-gray-800 bg-gray-900/50 hover:border-gray-600'
                        }`}
                      >
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <span className="font-bold text-lg block">{voice.name}</span>
                            <span className="text-sm text-teal-400">{voice.accent || 'Academic STEM'}</span>
                          </div>
                          {active && (
                            <span className="bg-teal-500 text-white text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded">
                              Active
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={handleQuickClone}
                    disabled={isCloning}
                    className="border-2 border-gray-800 bg-gray-900/50 p-6 rounded-xl cursor-pointer hover:border-gray-600 transition-all group text-left"
                  >
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-gray-800 rounded-full flex items-center justify-center group-hover:bg-teal-600 transition-colors">
                        <Plus size={24} />
                      </div>
                      <div>
                        <span className="font-bold text-lg block group-hover:text-teal-400 transition-colors">
                          {isCloning ? 'Enrolling Voice...' : '+ Clone New Voice'}
                        </span>
                        <p className="text-sm text-gray-400">Enroll a custom educator voice profile</p>
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              <div className="bg-gray-900/50 border border-gray-800 p-6 rounded-2xl flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-teal-600/20 rounded-xl flex items-center justify-center text-teal-400">
                    <FileText size={24} />
                  </div>
                  <div>
                    <span className="font-bold block">{file?.name || 'manuscript.txt'}</span>
                    <span className="text-sm text-gray-400">{chunks.length} chunks ready for synthesis</span>
                  </div>
                </div>
                <button
                  onClick={() => setStep(1)}
                  className="text-sm font-medium text-gray-400 hover:text-white transition-colors"
                >
                  Change File
                </button>
              </div>

              <button
                onClick={handleGenerate}
                disabled={isGenerating}
                className="w-full bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-500 hover:to-emerald-500 disabled:from-gray-700 disabled:to-gray-800 text-white py-5 rounded-2xl font-bold text-xl transition-all shadow-xl shadow-teal-900/20 active:scale-[0.98] disabled:active:scale-100 flex items-center justify-center gap-3"
              >
                {isGenerating ? (
                  <>
                    <div className="w-6 h-6 border-4 border-white/20 border-t-white rounded-full animate-spin" />
                    Minting Audio...
                  </>
                ) : (
                  <>
                    <Sparkles size={24} />
                    Generate Audiobook
                  </>
                )}
              </button>
            </div>
          )}

          {/* Step 3: Success */}
          {step === 3 && (
            <div className="bg-gray-900 p-12 rounded-3xl border border-gray-800 text-center animate-in zoom-in duration-500">
              <div className="w-24 h-24 bg-teal-500/20 text-teal-500 rounded-full flex items-center justify-center mx-auto mb-8 shadow-inner">
                <CheckCircle size={48} />
              </div>
              <h3 className="text-3xl font-bold mb-4">Audiobook Minted!</h3>
              <p className="text-gray-400 mb-10 max-w-md mx-auto leading-relaxed">
                <span className="text-white font-medium">{mintedBook?.title}</span> ({mintedBook?.segments.length || 0} synced segments) has been synthesized and prepared for publishing.
              </p>

              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <button
                  onClick={handlePublishToStore}
                  disabled={isPublishing}
                  className="bg-teal-600 hover:bg-teal-500 disabled:bg-gray-700 text-white px-10 py-4 rounded-xl font-bold transition-all active:scale-95"
                >
                  {isPublishing ? 'Publishing...' : 'Publish to Store'}
                </button>
                <button
                  onClick={() => navigate('/studio')}
                  className="bg-gray-800 hover:bg-gray-700 text-white px-10 py-4 rounded-xl font-bold transition-all active:scale-95"
                >
                  View in Dashboard
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
