import { VoiceClone, VoiceUploadResponse } from '../types';
import {
    deleteEnrolledVoiceProfile,
    enrollVoiceProfile,
    getEnrolledVoiceProfile,
    listEnrolledVoices,
    synthesizeWithNativeEngine,
} from './nativeServices';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '';

function toVoiceClone(v: ReturnType<typeof listEnrolledVoices>[number]): VoiceClone {
    return {
        id: v.id,
        name: v.name || 'Custom Educator Voice',
        description: 'Enrolled educator voice profile',
        status: v.status === 'training' ? 'processing' : v.status,
        createdAt: v.createdAt,
        creatorId: v.educatorId,
        isDefault: false,
    };
}

export const voiceCloningService = {
    // Upload audio for voice cloning
    async uploadVoiceClone(
        audioFile: File,
        name: string,
        description?: string,
        creatorId: string = 'current_user'
    ): Promise<VoiceUploadResponse> {
        const localFallback = () => {
            const profile = enrollVoiceProfile({
                educatorId: creatorId,
                name,
                sampleCount: 1,
            });
            return {
                success: true,
                voiceId: profile.id,
                status: 'processing',
                message: 'Voice enrolled locally and training started',
            } as unknown as VoiceUploadResponse;
        };

        if (!API_BASE_URL) return localFallback();

        const formData = new FormData();
        formData.append('audio', audioFile);
        formData.append('name', name);
        if (description) {
            formData.append('description', description);
        }
        formData.append('creatorId', creatorId);

        try {
            const response = await fetch(`${API_BASE_URL}/voice-clone/upload`, {
                method: 'POST',
                body: formData,
            });

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }

            return await response.json();
        } catch {
            return localFallback();
        }
    },

    // Get all voice clones for a creator
    async getVoiceClones(creatorId: string = 'current_user'): Promise<VoiceClone[]> {
        if (!API_BASE_URL) {
            return listEnrolledVoices().map(toVoiceClone);
        }
        try {
            const response = await fetch(`${API_BASE_URL}/voice-clone/${creatorId}`);
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            return await response.json();
        } catch {
            return listEnrolledVoices().map(toVoiceClone);
        }
    },

    // Get specific voice clone details
    async getVoiceClone(voiceId: string): Promise<VoiceClone> {
        if (!API_BASE_URL) {
            const found = getEnrolledVoiceProfile(voiceId);
            if (!found) throw new Error('Voice clone not found');
            return toVoiceClone(found);
        }
        try {
            const response = await fetch(`${API_BASE_URL}/voice-clone/details/${voiceId}`);
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            return await response.json();
        } catch {
            const found = getEnrolledVoiceProfile(voiceId);
            if (!found) throw new Error('Voice clone not found');
            return toVoiceClone(found);
        }
    },

    // Delete a voice clone
    async deleteVoiceClone(voiceId: string): Promise<void> {
        if (!API_BASE_URL) {
            deleteEnrolledVoiceProfile(voiceId);
            return;
        }
        try {
            const response = await fetch(`${API_BASE_URL}/voice-clone/${voiceId}`, {
                method: 'DELETE',
            });
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        } catch {
            deleteEnrolledVoiceProfile(voiceId);
        }
    },

    // Set default voice clone
    async setDefaultVoiceClone(voiceId: string, creatorId: string = 'current_user'): Promise<void> {
        if (!API_BASE_URL) {
            localStorage.setItem(`qm_default_voice_${creatorId}`, voiceId);
            return;
        }
        try {
            const response = await fetch(`${API_BASE_URL}/voice-clone/set-default`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ voiceId, creatorId }),
            });
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        } catch {
            localStorage.setItem(`qm_default_voice_${creatorId}`, voiceId);
        }
    },

    // Check processing status of voice clone
    async getVoiceCloneStatus(voiceId: string): Promise<{ status: string; progress?: number }> {
        const localStatus = () => {
            const found = getEnrolledVoiceProfile(voiceId);
            return {
                status: found?.status || 'ready',
                progress: found?.status === 'training' ? 50 : 100,
            };
        };
        if (!API_BASE_URL) return localStatus();
        try {
            const response = await fetch(`${API_BASE_URL}/voice-clone/status/${voiceId}`);
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            return await response.json();
        } catch {
            return localStatus();
        }
    },

    // Generate test audio with voice clone
    async generateTestAudio(
        voiceId: string,
        text: string = "This is a test of your cloned voice. How does it sound?"
    ): Promise<{ audioUrl: string }> {
        if (!API_BASE_URL) {
            return { audioUrl: synthesizeWithNativeEngine({ text, voiceId }).audioUrl };
        }
        try {
            const response = await fetch(`${API_BASE_URL}/voice-clone/generate-test`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ voiceId, text }),
            });
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            return await response.json();
        } catch {
            return { audioUrl: synthesizeWithNativeEngine({ text, voiceId }).audioUrl };
        }
    },
};

// Mock implementation for development
export const mockVoiceCloningService = {
    async uploadVoiceClone(
        audioFile: File,
        name: string,
        description?: string,
        creatorId: string = 'current_user'
    ): Promise<VoiceUploadResponse> {
        // Simulate API delay
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        // Simulate random success/failure
        if (Math.random() > 0.1) {
            return {
                voiceId: `voice_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                status: 'processing',
                message: 'Voice clone is being processed. This usually takes 5-10 minutes.'
            };
        } else {
            throw new Error('Upload failed. Please try again.');
        }
    },

    async getVoiceClones(creatorId: string = 'current_user'): Promise<VoiceClone[]> {
        await new Promise(resolve => setTimeout(resolve, 500));
        
        return [
            {
                id: 'voice_1',
                name: 'Professional Voice',
                description: 'Clear and professional tone for business content',
                status: 'completed',
                audioUrl: 'https://example.com/audio1.mp3',
                sampleAudioUrl: 'https://example.com/sample1.mp3',
                createdAt: '2024-01-15T10:30:00Z',
                creatorId,
                isDefault: true,
                trainingProgress: 100
            },
            {
                id: 'voice_2',
                name: 'Casual Voice',
                description: 'Relaxed and conversational tone',
                status: 'processing',
                createdAt: '2024-01-16T14:20:00Z',
                creatorId,
                isDefault: false,
                trainingProgress: 65
            }
        ];
    },

    async getVoiceClone(voiceId: string): Promise<VoiceClone> {
        await new Promise(resolve => setTimeout(resolve, 300));
        
        return {
            id: voiceId,
            name: 'Professional Voice',
            description: 'Clear and professional tone for business content',
            status: 'completed',
            audioUrl: 'https://example.com/audio1.mp3',
            sampleAudioUrl: 'https://example.com/sample1.mp3',
            createdAt: '2024-01-15T10:30:00Z',
            creatorId: 'current_user',
            isDefault: true,
            trainingProgress: 100
        };
    },

    async deleteVoiceClone(voiceId: string): Promise<void> {
        await new Promise(resolve => setTimeout(resolve, 500));
    },

    async setDefaultVoiceClone(voiceId: string, creatorId: string = 'current_user'): Promise<void> {
        await new Promise(resolve => setTimeout(resolve, 500));
    },

    async getVoiceCloneStatus(voiceId: string): Promise<{ status: string; progress?: number }> {
        await new Promise(resolve => setTimeout(resolve, 200));
        
        return {
            status: 'processing',
            progress: Math.floor(Math.random() * 100)
        };
    },

    async generateTestAudio(
        voiceId: string,
        text: string = "This is a test of your cloned voice. How does it sound?"
    ): Promise<{ audioUrl: string }> {
        await new Promise(resolve => setTimeout(resolve, 3000));
        
        return {
            audioUrl: 'https://example.com/generated-test.mp3'
        };
    },
};

// Export the appropriate service based on environment
export const useVoiceCloningService = () => {
    const isDevelopment = import.meta.env.DEV;
    return isDevelopment ? mockVoiceCloningService : voiceCloningService;
};
