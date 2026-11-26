import { VoiceProfile } from '../types';
import { PREMADE_VOICES } from '../constants';
import {
  deleteEnrolledVoiceProfile,
  enrollVoiceProfile,
  listEnrolledVoices,
} from './nativeServices';

export class VoiceService {
  private static STORAGE_KEY = 'qm_custom_voices';

  /**
   * Retrieves all available voices (Premade + Cloned + Native Enrolled)
   */
  static getAvailableVoices(): VoiceProfile[] {
    const stored = localStorage.getItem(this.STORAGE_KEY);
    const customVoices: VoiceProfile[] = stored ? JSON.parse(stored) : [];
    const enrolled: VoiceProfile[] = listEnrolledVoices().map((v) => ({
      id: v.id,
      name: v.name || `Educator Voice (${v.educatorId})`,
      type: 'CLONED',
      accent: 'Custom Enrolled',
    }));
    const seen = new Set<string>();
    return [...PREMADE_VOICES, ...customVoices, ...enrolled].filter((v) => {
      if (seen.has(v.id)) return false;
      seen.add(v.id);
      return true;
    });
  }

  /**
   * Enrolls and stores a custom cloned voice profile
   */
  static async cloneVoice(name: string, accent: string, samples: File[]): Promise<VoiceProfile> {
    const enrolled = enrollVoiceProfile({
      educatorId: 'creator',
      name,
      sampleCount: Math.max(1, samples.length),
    });

    await new Promise((resolve) => setTimeout(resolve, 1200));

    const newVoice: VoiceProfile = {
      id: enrolled.id,
      name,
      type: 'CLONED',
      accent,
    };

    const currentCustom = this.getCustomVoices();
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify([...currentCustom, newVoice]));

    return newVoice;
  }

  private static getCustomVoices(): VoiceProfile[] {
    const stored = localStorage.getItem(this.STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  }

  static deleteCustomVoice(id: string): void {
    const current = this.getCustomVoices();
    const updated = current.filter((v) => v.id !== id);
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(updated));
    deleteEnrolledVoiceProfile(id);
  }
}

