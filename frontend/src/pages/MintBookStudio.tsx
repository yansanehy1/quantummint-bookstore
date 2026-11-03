import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { UserCircle, Wallet, Plus, Upload, CheckCircle, Mic, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export default function MintBookStudio() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
      // Simulate upload progress
      let progress = 0;
      const interval = setInterval(() => {
        progress += 10;
        setUploadProgress(progress);
        if (progress >= 100) {
          clearInterval(interval);
          setStep(2); // Move to voice selection
        }
      }, 200);
    }
  };

  const handleGenerate = async () => {
    setIsGenerating(true);
    // Call Node.js backend -> Serverless GPU
    setTimeout(() => {
      setIsGenerating(false);
      setStep(3); // Move to success
    }, 3000);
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
            <span className="text-sm font-medium">SLE 450.00</span>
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
            <p className="text-gray-400">Transform your manuscript into a high-quality AI audiobook in minutes.</p>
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
                  Drag and drop your PDF or TXT file here. We'll automatically chunk the text for AI processing.
                </p>
                <input type="file" accept=".pdf,.txt" onChange={handleFileUpload} className="hidden" id="file-upload" />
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
              <div className="bg-gray-900 p-8 rounded-2xl border border-gray-800">
                <div className="flex items-center gap-3 mb-6">
                  <Mic className="text-teal-400" size={24} />
                  <h3 className="text-xl font-bold">Select Voice Model</h3>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="border-2 border-teal-500 bg-teal-500/10 p-6 rounded-xl cursor-pointer relative group">
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <span className="font-bold text-lg block">My Cloned Voice</span>
                        <span className="text-sm text-teal-400">High Fidelity • 100% Match</span>
                      </div>
                      <span className="bg-teal-500 text-white text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded">Active</span>
                    </div>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map(i => (
                        <div key={i} className="w-1 h-4 bg-teal-500/40 rounded-full animate-pulse" style={{ animationDelay: `${i * 100}ms` }} />
                      ))}
                    </div>
                  </div>

                  <div className="border-2 border-gray-800 bg-gray-900/50 p-6 rounded-xl cursor-pointer hover:border-gray-600 transition-all group">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-gray-800 rounded-full flex items-center justify-center group-hover:bg-teal-600 transition-colors">
                        <Plus size={24} />
                      </div>
                      <div>
                        <span className="font-bold text-lg block group-hover:text-teal-400 transition-colors">+ Clone New Voice</span>
                        <p className="text-sm text-gray-400">Record a 10-second sample</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-gray-900/50 border border-gray-800 p-6 rounded-2xl flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-teal-600/20 rounded-xl flex items-center justify-center text-teal-400">
                    <FileText size={24} />
                  </div>
                  <div>
                    <span className="font-bold block">{file?.name || 'manuscript.pdf'}</span>
                    <span className="text-sm text-gray-400">Ready for processing</span>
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
                    Minting Audio (AI Processing)...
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
                <CheckCircle size={48} className="animate-bounce" />
              </div>
              <h3 className="text-3xl font-bold mb-4">Audiobook Minted!</h3>
              <p className="text-gray-400 mb-10 max-w-md mx-auto leading-relaxed">
                Your book has been successfully processed, compressed to <span className="text-white font-medium">Opus</span>, and secured with <span className="text-white font-medium">DRM encryption</span>.
              </p>
              
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <button className="bg-teal-600 hover:bg-teal-500 text-white px-10 py-4 rounded-xl font-bold transition-all active:scale-95">
                  Publish to Store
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

// Simple icons to replace missing ones if necessary
const Sparkles = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
    <path d="M5 3v4" /><path d="M3 5h4" /><path d="M21 17v4" /><path d="M19 19h4" />
  </svg>
);

