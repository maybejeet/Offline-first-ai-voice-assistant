// src/workers/ttsWorker.ts

import { TTSWorkerMessage, TTSResult } from '@/types';

declare const self: DedicatedWorkerGlobalScope;

interface TTSModule {
  initialize: (modelPath: string) => Promise<void>;
  synthesize: (text: string, voice?: string) => Promise<ArrayBuffer>;
  getVoices: () => string[];
  free: () => void;
}

class TTSWorker {
  private ttsModule: TTSModule | null = null;
  private isInitialized = false;
  private currentVoice = 'default';

  constructor() {
    self.onmessage = this.handleMessage.bind(this);
  }

  private async handleMessage(event: MessageEvent<TTSWorkerMessage>) {
    const { type, id, data } = event.data;

    try {
      switch (type) {
        case 'load_model':
          await this.loadModel(data.modelPath!);
          this.postMessage({
            type: 'result',
            id,
            data: { success: true }
          });
          break;

        case 'synthesize':
          const result = await this.synthesize(data.text!, data.voice);
          this.postMessage({
            type: 'result',
            id,
            data: { audioBuffer: result.audioBuffer, duration: result.duration, latency: result.latency }
          });
          break;

        default:
          throw new Error(`Unknown message type: ${type}`);
      }
    } catch (error) {
      this.postMessage({
        type: 'error',
        id,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  private async loadModel(modelPath: string): Promise<void> {
    try {
      console.log('[TTS Worker] Loading model from:', modelPath);
      
      // For now, we'll use Web Speech API as fallback and simulate loading
      // In a real implementation, you would load a Coqui TTS WASM module
      
      // Simulated model loading
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      // Mock TTS module that uses Web Speech API or generates audio
      this.ttsModule = {
        initialize: async (path: string) => {
          console.log('TTS module initialized with:', path);
        },
        synthesize: async (text: string, voice?: string) => {
          return await this.generateAudioBuffer(text, voice);
        },
        getVoices: () => ['default', 'male', 'female'],
        free: () => {
          console.log('TTS module freed');
        }
      };

      this.isInitialized = true;
      console.log('[TTS Worker] Model loaded successfully');
      
    } catch (error) {
      console.error('[TTS Worker] Failed to load model:', error);
      throw error;
    }
  }

  private async synthesize(text: string, voice?: string): Promise<TTSResult> {
    if (!this.isInitialized || !this.ttsModule) {
      throw new Error('TTS module not initialized');
    }

    const startTime = performance.now();

    try {
      console.log(`[TTS Worker] Synthesizing: "${text}"`);
      
      // Clean text for better synthesis
      const cleanText = this.preprocessText(text);
      
      // Generate audio buffer
      const audioBuffer = await this.ttsModule.synthesize(cleanText, voice || this.currentVoice);
      
      const latency = performance.now() - startTime;
      
      // Estimate duration (rough calculation)
      const duration = this.estimateAudioDuration(cleanText);
      
      console.log(`[TTS Worker] Synthesis completed in ${latency.toFixed(2)}ms`);

      return {
        audioBuffer,
        duration,
        latency
      };
      
    } catch (error) {
      console.error('[TTS Worker] Synthesis failed:', error);
      throw error;
    }
  }

  private async generateAudioBuffer(text: string, voice?: string): Promise<ArrayBuffer> {
    // This is a mock implementation
    // In a real scenario, you would use a proper TTS engine like Coqui TTS
    
    // For now, we'll generate a simple sine wave or use Web Speech API
    const sampleRate = 22050;
    const duration = this.estimateAudioDuration(text);
    const samples = Math.floor(sampleRate * duration);
    
    // Generate simple audio data (sine wave with text-based frequency)
    const audioData = new Float32Array(samples);
    const frequency = 440 + (text.length % 200); // Vary frequency based on text
    
    for (let i = 0; i < samples; i++) {
      audioData[i] = Math.sin(2 * Math.PI * frequency * i / sampleRate) * 0.3;
      
      // Add some variation to make it less monotonous
      if (i % 1000 === 0) {
        frequency += (Math.random() - 0.5) * 50;
      }
    }
    
    // Convert to WAV format
    return this.createWAVBuffer(audioData, sampleRate);
  }

  private createWAVBuffer(audioData: Float32Array, sampleRate: number): ArrayBuffer {
    const length = audioData.length;
    const buffer = new ArrayBuffer(44 + length * 2);
    const view = new DataView(buffer);
    
    // WAV header
    const writeString = (offset: number, string: string) => {
      for (let i = 0; i < string.length; i++) {
        view.setUint8(offset + i, string.charCodeAt(i));
      }
    };
    
    writeString(0, 'RIFF');
    view.setUint32(4, 36 + length * 2, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, 'data');
    view.setUint32(40, length * 2, true);
    
    // Convert float samples to 16-bit PCM
    let offset = 44;
    for (let i = 0; i < length; i++) {
      const sample = Math.max(-1, Math.min(1, audioData[i]));
      view.setInt16(offset, sample * 0x7FFF, true);
      offset += 2;
    }
    
    return buffer;
  }

  private preprocessText(text: string): string {
    // Clean and prepare text for synthesis
    return text
      .replace(/[^\w\s.,!?;:-]/g, '') // Remove special characters
      .replace(/\s+/g, ' ') // Normalize spaces
      .trim();
  }

  private estimateAudioDuration(text: string): number {
    // Rough estimation: ~150 words per minute, ~5 characters per word
    const wordsPerMinute = 150;
    const charactersPerWord = 5;
    const words = text.length / charactersPerWord;
    const minutes = words / wordsPerMinute;
    return Math.max(0.5, minutes * 60); // Minimum 0.5 seconds
  }

  private postMessage(message: TTSWorkerMessage) {
    self.postMessage(message);
  }
}

// Initialize the worker
new TTSWorker();