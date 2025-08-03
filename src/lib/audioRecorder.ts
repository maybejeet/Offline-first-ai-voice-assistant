import { AudioChunk } from '@/types';

export class AudioRecorder {
  private mediaRecorder: MediaRecorder | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: Uint8Array | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private processor: ScriptProcessorNode | null = null;
  private isRecording = false;
  private onAudioData: ((chunk: AudioChunk) => void) | null = null;
  private onSilenceDetected: (() => void) | null = null;
  
  private silenceThreshold = 30; // Adjust based on testing
  private silenceTimeout = 2000; // 2 seconds of silence
  private silenceTimer: NodeJS.Timeout | null = null;

  async initialize(): Promise<void> {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      this.audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 16000
      });

      this.source = this.audioContext.createMediaStreamSource(stream);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.8;
      
      this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);

      // Create processor for audio data extraction
      this.processor = this.audioContext.createScriptProcessor(4096, 1, 1);
      this.processor.onaudioprocess = (event) => {
        if (!this.isRecording) return;

        const inputBuffer = event.inputBuffer;
        const inputData = inputBuffer.getChannelData(0);
        
        // Convert to Float32Array for Whisper
        const audioChunk: AudioChunk = {
          data: new Float32Array(inputData),
          timestamp: Date.now()
        };

        this.onAudioData?.(audioChunk);
        this.detectSilence();
      };

      this.source.connect(this.analyser);
      this.source.connect(this.processor);
      this.processor.connect(this.audioContext.destination);

    } catch (error) {
      console.error('Failed to initialize audio recorder:', error);
      throw error;
    }
  }

  startRecording(onAudioData: (chunk: AudioChunk) => void, onSilenceDetected?: () => void): void {
    if (!this.audioContext || !this.processor) {
      console.error('Audio recorder not initialized');
      throw new Error('Audio recorder not initialized. Call initialize() first.');
    }

    this.onAudioData = onAudioData;
    this.onSilenceDetected = onSilenceDetected;
    this.isRecording = true;
    
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume();
    }

    console.log('Started recording');
  }

  stopRecording(): void {
    this.isRecording = false;
    this.onAudioData = null;
    
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }

    console.log('Stopped recording');
  }

  private detectSilence(): void {
    if (!this.analyser || !this.dataArray) return;

    this.analyser.getByteFrequencyData(this.dataArray);
    
    // Calculate average volume
    const average = this.dataArray.reduce((sum, value) => sum + value, 0) / this.dataArray.length;
    
    if (average < this.silenceThreshold) {
      // Start silence timer if not already started
      if (!this.silenceTimer) {
        this.silenceTimer = setTimeout(() => {
          console.log('Silence detected, stopping recording');
          this.onSilenceDetected?.();
          this.silenceTimer = null;
        }, this.silenceTimeout);
      }
    } else {
      // Cancel silence timer if there's sound
      if (this.silenceTimer) {
        clearTimeout(this.silenceTimer);
        this.silenceTimer = null;
      }
    }
  }

  getVolumeLevel(): number {
    if (!this.analyser || !this.dataArray) return 0;
    
    this.analyser.getByteFrequencyData(this.dataArray);
    const average = this.dataArray.reduce((sum, value) => sum + value, 0) / this.dataArray.length;
    return Math.min(100, (average / 128) * 100);
  }

  dispose(): void {
    this.stopRecording();
    
    if (this.processor) {
      this.processor.disconnect();
      this.processor = null;
    }
    
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }

    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
  }
}