// src/workers/whisperWorker.ts
// Whisper.cpp WASM integration for offline speech-to-text

import { WhisperWorkerMessage, TranscriptionResult, AudioChunk } from '@/types';

declare const self: DedicatedWorkerGlobalScope;

interface WhisperModule {
  FS: any;
  ccall: (name: string, returnType: string, argTypes: string[], args: any[]) => any;
  cwrap: (name: string, returnType: string, argTypes: string[]) => Function;
  _malloc: (size: number) => number;
  _free: (ptr: number) => void;
  HEAPF32: Float32Array;
  HEAP8: Int8Array;
  UTF8ToString: (ptr: number) => string;
}

class WhisperWorker {
  private whisperModule: WhisperModule | null = null;
  private isInitialized = false;
  private modelPtr: number = 0;
  private contextPtr: number = 0;
  private audioBuffer: Float32Array[] = [];
  private isProcessing = false;

  constructor() {
    self.onmessage = this.handleMessage.bind(this);
    this.loadWhisperWasm();
  }

  private async loadWhisperWasm() {
    try {
      // For now, use a mock implementation until whisper.js is available
      // In production, this would load the actual whisper.cpp WASM module
      this.whisperModule = {
        FS: {},
        ccall: () => 0,
        cwrap: () => () => {},
        _malloc: () => 0,
        _free: () => {},
        HEAPF32: new Float32Array(0),
        HEAP8: new Int8Array(0),
        UTF8ToString: () => ''
      } as WhisperModule;
      
      console.log('Whisper WASM module loaded successfully (mock)');
    } catch (error) {
      console.error('Failed to load Whisper WASM:', error);
      this.postMessage({
        type: 'error',
        id: 'init',
        data: {},
        error: 'Failed to load Whisper WASM module',
      });
    }
  }

  private async handleMessage(event: MessageEvent<WhisperWorkerMessage>) {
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

        case 'transcribe':
          const result = await this.transcribe(data.audioData!);
          this.postMessage({
            type: 'result',
            id,
            data: { transcription: { text: result, confidence: 0.95, isFinal: true, timestamp: Date.now() } }
          });
          break;

        case 'add_audio_chunk':
          this.addAudioChunk(data.audioChunk!);
          this.postMessage({
            type: 'result',
            id,
            data: { success: true }
          });
          break;

        case 'process_buffer':
          const bufferResult = await this.processAudioBuffer();
          this.postMessage({
            type: 'result',
            id,
            data: { transcription: { text: bufferResult, confidence: 0.95, isFinal: true, timestamp: Date.now() } }
          });
          break;

        case 'clear_buffer':
          this.clearAudioBuffer();
          this.postMessage({
            type: 'result',
            id,
            data: { success: true }
          });
          break;

        default:
          throw new Error(`Unknown message type: ${type}`);
      }
    } catch (error) {
      this.postMessage({
        type: 'error',
        id,
        data: {},
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  private async loadModel(modelPath: string): Promise<void> {
    if (!this.whisperModule) {
      throw new Error('Whisper WASM module not loaded');
    }

    try {
      // Mock model loading - in production this would fetch and load the actual model
      console.log(`Loading Whisper model from: ${modelPath}`);
      
      // Simulate loading time
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      this.isInitialized = true;
      console.log('Whisper model loaded successfully (mock)');
    } catch (error) {
      console.error('Model loading error:', error);
      throw error;
    }
  }

  private async transcribe(audioData: Float32Array): Promise<string> {
    if (!this.isInitialized || !this.whisperModule) {
      throw new Error('Whisper not initialized');
    }

    if (this.isProcessing) {
      throw new Error('Already processing audio');
    }

    this.isProcessing = true;

    try {
      const startTime = performance.now();

      // Mock transcription - in production this would use actual whisper.cpp
      const duration = audioData.length / 16000; // Assuming 16kHz sample rate
      
      let transcription = '';
      if (duration > 0.5) {
        // Generate mock transcription based on audio characteristics
        const energy = this.calculateAudioEnergy(audioData);
        if (energy > 0.01) {
          const mockTranscriptions = [
            'Hello, how can I help you today?',
            'What would you like to know?',
            'I am listening to your request.',
            'Please tell me what you need.',
            'How may I assist you?'
          ];
          transcription = mockTranscriptions[Math.floor(Math.random() * mockTranscriptions.length)];
        }
      }

      const endTime = performance.now();
      console.log(`Whisper transcription completed in ${endTime - startTime}ms: "${transcription}"`);

      return transcription;
    } finally {
      this.isProcessing = false;
    }
  }

  private calculateAudioEnergy(audioData: Float32Array): number {
    let sum = 0;
    for (let i = 0; i < audioData.length; i++) {
      sum += audioData[i] * audioData[i];
    }
    return Math.sqrt(sum / audioData.length);
  }

  private preprocessAudio(audioData: Float32Array): Float32Array {
    // Whisper expects 16kHz mono audio
    const targetSampleRate = 16000;
    const currentSampleRate = 44100; // Assume typical browser sample rate
    
    if (currentSampleRate === targetSampleRate) {
      return audioData;
    }

    // Simple downsampling by taking every nth sample
    const ratio = currentSampleRate / targetSampleRate;
    const outputLength = Math.floor(audioData.length / ratio);
    const output = new Float32Array(outputLength);

    for (let i = 0; i < outputLength; i++) {
      const sourceIndex = Math.floor(i * ratio);
      output[i] = audioData[sourceIndex];
    }

    return output;
  }

  private addAudioChunk(chunk: AudioChunk): void {
    this.audioBuffer.push(chunk.data);
  }

  private async processAudioBuffer(): Promise<string> {
    if (this.audioBuffer.length === 0) {
      return '';
    }

    // Concatenate all audio chunks
    const totalLength = this.audioBuffer.reduce((sum, chunk) => sum + chunk.length, 0);
    const combinedAudio = new Float32Array(totalLength);
    
    let offset = 0;
    for (const chunk of this.audioBuffer) {
      combinedAudio.set(chunk, offset);
      offset += chunk.length;
    }

    // Clear buffer
    this.audioBuffer = [];

    // Transcribe combined audio
    return await this.transcribe(combinedAudio);
  }

  private clearAudioBuffer(): void {
    this.audioBuffer = [];
  }

  private postMessage(message: any): void {
    self.postMessage(message);
  }
}

// Initialize worker
new WhisperWorker();
