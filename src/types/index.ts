
export interface AudioChunk {
    data: Float32Array;
    timestamp: number;
  }
  
  export interface TranscriptionResult {
    text: string;
    confidence: number;
    isFinal: boolean;
    timestamp: number;
  }
  
  export interface LLMResponse {
    text: string;
    latency: number;
    model: string;
    metadata?: {
      total_duration?: number;
      load_duration?: number;
      prompt_eval_count?: number;
      prompt_eval_duration?: number;
      eval_count?: number;
      eval_duration?: number;
    };
    error?: string;
  }
  
  export interface TTSResult {
    audioBuffer: ArrayBuffer;
    duration: number;
    latency: number;
  }
  
  export interface WorkerMessage<T = any> {
    type: string;
    id: string;
    data: T;
    error?: string;
  }
  
  export interface WhisperWorkerMessage extends WorkerMessage {
    type: 'transcribe' | 'load_model' | 'add_audio_chunk' | 'process_buffer' | 'clear_buffer' | 'result' | 'error';
    data: {
      audioData?: Float32Array;
      modelPath?: string;
      transcription?: TranscriptionResult;
      audioChunk?: AudioChunk;
      success?: boolean;
    };
  }
  
  export interface TTSWorkerMessage extends WorkerMessage {
    type: 'synthesize' | 'load_model' | 'result' | 'error';
    data: {
      text?: string;
      modelPath?: string;
      audioBuffer?: ArrayBuffer;
      voice?: string;
      success?: boolean;
    };
  }
  
  export interface AppState {
    isRecording: boolean;
    isProcessing: boolean;
    currentTranscription: string;
    lastResponse: string;
    latency: PipelineLatency;
  }
  
  export interface PipelineLatency {
    stt?: number;
    llm?: number;
    tts?: number;
    total?: number;
  }
  
  export interface AppState {
    isRecording: boolean;
    isProcessing: boolean;
    currentTranscription: string;
    lastResponse: string;
    latency: PipelineLatency;
    error?: string;
  }