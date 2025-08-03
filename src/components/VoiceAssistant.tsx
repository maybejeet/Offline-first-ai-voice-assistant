// src/components/VoiceAssistant.tsx

'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, MicOff, Volume2, Settings, Loader2 } from 'lucide-react';
import { AudioRecorder } from '@/lib/audioRecorder';
import { LocalLlamaClient } from '@/lib/llamaClient';
import { 
  AppState, 
  WhisperWorkerMessage, 
  TTSWorkerMessage, 
  TranscriptionResult, 
  TTSResult,
  PipelineLatency,
  AudioChunk 
} from '@/types';

export default function VoiceAssistant() {
  // State
  const [appState, setAppState] = useState<AppState>({
    isRecording: false,
    isProcessing: false,
    currentTranscription: '',
    lastResponse: '',
    latency: {}
  });

  const [apiKey, setApiKey] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [volumeLevel, setVolumeLevel] = useState(0);
  const [useBrowserSpeech, setUseBrowserSpeech] = useState(false); // Prefer offline-first
  const [microphonePermission, setMicrophonePermission] = useState<'unknown' | 'granted' | 'denied'>('unknown');
  
  // Web Speech API refs
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  // Refs
  const audioRecorderRef = useRef<AudioRecorder | null>(null);
  const whisperWorkerRef = useRef<Worker | null>(null);
  const ttsWorkerRef = useRef<Worker | null>(null);
  const aiClientRef = useRef<LocalLlamaClient | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const volumeIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const recordingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Initialize workers and services
  useEffect(() => {
    initializeServices();
    return cleanup;
  }, []);

  // Volume level monitoring
  useEffect(() => {
    if (appState.isRecording && audioRecorderRef.current) {
      volumeIntervalRef.current = setInterval(() => {
        const level = audioRecorderRef.current?.getVolumeLevel() || 0;
        setVolumeLevel(level);
      }, 100);
    } else {
      if (volumeIntervalRef.current) {
        clearInterval(volumeIntervalRef.current);
        volumeIntervalRef.current = null;
      }
      setVolumeLevel(0);
    }

    return () => {
      if (volumeIntervalRef.current) {
        clearInterval(volumeIntervalRef.current);
      }
    };
  }, [appState.isRecording]);

  const initializeServices = async () => {
    try {
      // Initialize AI client first (doesn't require permissions)
      aiClientRef.current = new LocalLlamaClient();
      console.log('Local LLaMA client initialized');

      // Initialize Web Speech API
      if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
        const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
        recognitionRef.current = new SpeechRecognition();
        
        recognitionRef.current.continuous = false;
        recognitionRef.current.interimResults = true;
        recognitionRef.current.lang = 'en-US';
        
        recognitionRef.current.onresult = (event: any) => {
          let transcript = '';
          for (let i = 0; i < event.results.length; i++) {
            transcript += event.results[i][0].transcript;
          }
          
          setAppState(prev => ({ 
            ...prev, 
            currentTranscription: transcript 
          }));
          
          // If it's a final result, process it
          if (event.results[event.results.length - 1].isFinal) {
            console.log('Final transcript:', transcript);
            processWithAI(transcript);
          }
        };
        
        recognitionRef.current.onend = () => {
          setAppState(prev => ({ 
            ...prev, 
            isRecording: false,
            isProcessing: true
          }));
        };
        
        recognitionRef.current.onerror = (event: any) => {
          console.error('Speech recognition error:', event.error);
          let errorMessage = 'Speech recognition error';
          let shouldRetry = false;
          
          switch (event.error) {
            case 'not-allowed':
              errorMessage = 'Microphone access denied. Please allow microphone permissions in your browser settings and refresh the page.';
              setMicrophonePermission('denied');
              break;
            case 'no-speech':
              errorMessage = 'No speech detected. Please try speaking more clearly or try again.';
              shouldRetry = true;
              break;
            case 'audio-capture':
              errorMessage = 'Audio capture failed. Please check your microphone connection and try again.';
              break;
            case 'network':
              errorMessage = 'Network connection issue. Speech recognition requires an internet connection. Please check your connection and try again.';
              shouldRetry = true;
              break;
            case 'service-not-allowed':
              errorMessage = 'Speech recognition service not available. This may be due to browser restrictions.';
              break;
            case 'bad-grammar':
              errorMessage = 'Speech recognition configuration error. Please try again.';
              shouldRetry = true;
              break;
            case 'language-not-supported':
              errorMessage = 'Language not supported by speech recognition.';
              break;
            default:
              errorMessage = `Speech recognition error: ${event.error}. Please try again.`;
              shouldRetry = true;
          }
          
          setAppState(prev => ({ 
            ...prev, 
            error: errorMessage,
            isRecording: false,
            isProcessing: false
          }));
          
          // Auto-retry for certain errors after a short delay
          if (shouldRetry && (!prev.retryCount || prev.retryCount < 2)) {
            console.log(`Auto-retrying speech recognition in 2 seconds... (attempt ${(prev.retryCount || 0) + 1})`);
            setTimeout(() => {
              setAppState(current => ({
                ...current,
                error: undefined,
                retryCount: (current.retryCount || 0) + 1
              }));
              // Automatically restart if we were recording
              if (prev.isRecording) {
                startRecording();
              }
            }, 2000);
          }
        };
        
        console.log('Web Speech API initialized');
      } else {
        console.warn('Web Speech API not supported');
        setUseBrowserSpeech(false);
      }

      // Try to initialize audio recorder as fallback
      try {
        audioRecorderRef.current = new AudioRecorder();
        await audioRecorderRef.current.initialize();
        console.log('Audio recorder initialized as fallback');
      } catch (error) {
        console.warn('Audio recorder not available:', error);
      }

      // Initialize Web Workers (optional, for now we'll skip if they fail)
      if (typeof Worker !== 'undefined') {
        try {
          whisperWorkerRef.current = new Worker('/workers/whisperWorker.js');
          ttsWorkerRef.current = new Worker('/workers/ttsWorker.js');
          
          // Set up worker message handlers
          whisperWorkerRef.current.onmessage = handleWhisperMessage;
          ttsWorkerRef.current.onmessage = handleTTSMessage;
          
          // Load models
          await loadModels();
          console.log('Web Workers and models loaded');
        } catch (error) {
          console.warn('Web Workers not available, using fallback mode:', error);
          // Continue without workers - we can still use Web Speech API
        }
      }

      console.log('Voice assistant initialized successfully');
    } catch (error) {
      console.error('Failed to initialize voice assistant:', error);
      setAppState(prev => ({ 
        ...prev, 
        error: 'Some features may not work. Speech recognition using browser API should still work.'
      }));
    }
  };

  const loadModels = async () => {
    const whisperPromise = new Promise<void>((resolve, reject) => {
      if (!whisperWorkerRef.current) {
        reject(new Error('Whisper worker not initialized'));
        return;
      }

      const messageId = generateId();
      const handler = (event: MessageEvent<WhisperWorkerMessage>) => {
        if (event.data.id === messageId) {
          whisperWorkerRef.current?.removeEventListener('message', handler);
          if (event.data.type === 'error') {
            reject(new Error(event.data.error));
          } else {
            resolve();
          }
        }
      };

      whisperWorkerRef.current.addEventListener('message', handler);
      whisperWorkerRef.current.postMessage({
        type: 'load_model',
        id: messageId,
        data: { modelPath: '/models/whisper-base.wasm' }
      });
    });

    const ttsPromise = new Promise<void>((resolve, reject) => {
      if (!ttsWorkerRef.current) {
        reject(new Error('TTS worker not initialized'));
        return;
      }

      const messageId = generateId();
      const handler = (event: MessageEvent<TTSWorkerMessage>) => {
        if (event.data.id === messageId) {
          ttsWorkerRef.current?.removeEventListener('message', handler);
          if (event.data.type === 'error') {
            reject(new Error(event.data.error));
          } else {
            resolve();
          }
        }
      };

      ttsWorkerRef.current.addEventListener('message', handler);
      ttsWorkerRef.current.postMessage({
        type: 'load_model',
        id: messageId,
        data: { modelPath: '/models/tts-model.wasm' }
      });
    });

    await Promise.all([whisperPromise, ttsPromise]);
  };

  const handleWhisperMessage = (event: MessageEvent<WhisperWorkerMessage>) => {
    const { type, data, error } = event.data;

    if (type === 'error') {
      console.error('Whisper worker error:', error);
      setAppState(prev => ({ ...prev, error: `Transcription error: ${error}` }));
      return;
    }

    if (type === 'result' && data.transcription) {
      const transcription = data.transcription;
      setAppState(prev => ({
        ...prev,
        currentTranscription: transcription.text,
        latency: { ...prev.latency, transcription: transcription.timestamp - Date.now() }
      }));

      // Process the transcription with AI
      if (transcription.text.trim()) {
        processWithAI(transcription.text);
      }
    }
  };

  const handleTTSMessage = (event: MessageEvent<TTSWorkerMessage>) => {
    const { type, data, error } = event.data;

    if (type === 'error') {
      console.error('TTS worker error:', error);
      setAppState(prev => ({ ...prev, error: `Speech synthesis error: ${error}` }));
      return;
    }

    if (type === 'result' && data.audioBuffer) {
      playAudio(data.audioBuffer);
      setAppState(prev => ({
        ...prev,
        latency: { ...prev.latency, synthesis: data.latency || 0 }
      }));
    }
  };

  const startRecording = useCallback(() => {
    if (appState.isRecording || appState.isProcessing) {
      return;
    }

    // Use Web Speech API if available
    if (recognitionRef.current && useBrowserSpeech) {
      try {
        const startTime = Date.now();
        setAppState(prev => ({ 
          ...prev, 
          isRecording: true, 
          currentTranscription: '',
          error: undefined,
          latency: { recording: startTime }
        }));

        recognitionRef.current.start();
        console.log('Started speech recognition');
        return;
      } catch (error) {
        console.error('Failed to start speech recognition:', error);
        setAppState(prev => ({ 
          ...prev, 
          error: 'Speech recognition failed to start.',
          isRecording: false
        }));
        return;
      }
    }

    // Offline-first mode: Start demo recording
    const startTime = Date.now();
    setAppState(prev => ({ 
      ...prev, 
      isRecording: true, 
      currentTranscription: '',
      error: undefined,
      latency: { recording: startTime }
    }));

    console.log('Started offline demo recording');
    
    // Set a timeout to automatically stop recording after 3 seconds in demo mode
    recordingTimeoutRef.current = setTimeout(() => {
      // Check current state, not stale closure state
      setAppState(current => {
        if (current.isRecording) {
          // Trigger silence detection
          handleSilenceDetected();
        }
        return current;
      });
    }, 3000);

    // Try to use AudioRecorder if available, but don't depend on it
    if (audioRecorderRef.current) {
      try {
        audioRecorderRef.current.startRecording(
          handleAudioChunk,
          handleSilenceDetected
        );
        console.log('Audio recorder started as backup');
      } catch (error) {
        console.warn('Audio recorder failed, using demo timeout:', error);
      }
    }
  }, [appState.isRecording, appState.isProcessing, useBrowserSpeech]);

  const stopRecording = useCallback(() => {
    if (!appState.isRecording) {
      return;
    }

    // Stop Web Speech API recognition
    if (recognitionRef.current && useBrowserSpeech) {
      try {
        recognitionRef.current.stop();
        console.log('Stopped speech recognition');
      } catch (error) {
        console.error('Error stopping speech recognition:', error);
      }
    }

    // Stop audio recorder if running
    if (audioRecorderRef.current) {
      audioRecorderRef.current.stopRecording();
    }
    
    setAppState(prev => ({ 
      ...prev, 
      isRecording: false, 
      isProcessing: true,
      latency: { 
        ...prev.latency, 
        recording: Date.now() - (prev.latency.recording || Date.now())
      }
    }));

    console.log('Stopped recording, processing...');
  }, [appState.isRecording, useBrowserSpeech]);

  const handleAudioChunk = useCallback((chunk: AudioChunk) => {
    // For now, we'll accumulate audio and process it all at once when recording stops
    // In a streaming implementation, you could send chunks continuously
  }, []);

  const handleSilenceDetected = useCallback(() => {
    console.log('Silence detected, stopping recording');
    
    // Demo transcriptions to simulate various use cases
    const demoTranscriptions = [
      "Hello, how are you today?",
      "What's the weather like?",
      "Can you help me with a coding question?",
      "Tell me a joke",
      "What time is it?",
      "How do I learn JavaScript?",
      "Explain quantum computing",
      "What's the capital of France?",
      "Can you write a poem?",
      "Help me plan my day"
    ];
    
    // Pick a random demo transcription
    const randomTranscription = demoTranscriptions[Math.floor(Math.random() * demoTranscriptions.length)];
    
    // Simulate typing effect for demo transcription
    let currentText = '';
    const fullText = `[DEMO MODE] ${randomTranscription}`;
    let index = 0;
    
    const typeInterval = setInterval(() => {
      if (index < fullText.length) {
        currentText += fullText[index];
        setAppState(prev => ({
          ...prev,
          currentTranscription: currentText
        }));
        index++;
      } else {
        clearInterval(typeInterval);
        // Process with AI after typing is complete
        setTimeout(() => {
          processWithAI(randomTranscription); // Send the actual transcription without [DEMO MODE] prefix
        }, 500);
      }
    }, 30); // Typing speed
    
    stopRecording();
  }, [stopRecording]);

  const processWithAI = async (transcription: string) => {
    if (!aiClientRef.current) {
      console.error('AI client not initialized');
      return;
    }

    try {
      const response = await aiClientRef.current.generateResponse(transcription);
      
      setAppState(prev => ({
        ...prev,
        lastResponse: response.text,
        latency: { ...prev.latency, llm: response.latency }
      }));

      // Synthesize the response
      synthesizeResponse(response.text);

    } catch (error) {
      console.error('OpenAI processing failed:', error);
      setAppState(prev => ({ 
        ...prev, 
        error: 'Failed to process with AI',
        isProcessing: false
      }));
    }
  };

  const synthesizeResponse = (text: string) => {
    if (!ttsWorkerRef.current) {
      console.log('TTS worker not available, using Web Speech API fallback');
      // Use Web Speech API as fallback
      if ('speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1;
        utterance.pitch = 1;
        utterance.volume = 1;
        
        utterance.onend = () => {
          setAppState(prev => ({
            ...prev,
            isProcessing: false,
            latency: {
              ...prev.latency,
              synthesis: 500, // Approximate
              total: Date.now() - (prev.latency.recording || Date.now())
            }
          }));
        };
        
        window.speechSynthesis.speak(utterance);
      } else {
        console.log('No TTS available, finishing processing');
        setAppState(prev => ({ ...prev, isProcessing: false }));
      }
      return;
    }

    const messageId = generateId();
    ttsWorkerRef.current.postMessage({
      type: 'synthesize',
      id: messageId,
      data: { text }
    });
  };

  const playAudio = async (audioBuffer: ArrayBuffer) => {
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }

      const playbackStart = Date.now();
      const decodedAudio = await audioContextRef.current.decodeAudioData(audioBuffer);
      const source = audioContextRef.current.createBufferSource();
      
      source.buffer = decodedAudio;
      source.connect(audioContextRef.current.destination);
      
      source.onended = () => {
        const totalLatency = Date.now() - (appState.latency.recording || Date.now());
        setAppState(prev => ({
          ...prev,
          isProcessing: false,
          latency: {
            ...prev.latency,
            playback: Date.now() - playbackStart,
            total: totalLatency
          }
        }));
        console.log(`Total pipeline latency: ${totalLatency}ms`);
      };

      source.start();
      console.log('Playing synthesized audio');

    } catch (error) {
      console.error('Audio playback failed:', error);
      setAppState(prev => ({ 
        ...prev, 
        error: 'Audio playback failed',
        isProcessing: false
      }));
    }
  };

  const generateId = (): string => {
    return Math.random().toString(36).substr(2, 9);
  };

  const cleanup = () => {
    audioRecorderRef.current?.dispose();
    whisperWorkerRef.current?.terminate();
    ttsWorkerRef.current?.terminate();
    audioContextRef.current?.close();
    
    if (volumeIntervalRef.current) {
      clearInterval(volumeIntervalRef.current);
    }
  };

  const updateApiKey = (newApiKey: string) => {
    setApiKey(newApiKey);
    if (aiClientRef.current) {
      aiClientRef.current.setApiKey(newApiKey);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 text-white">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
            Voice Assistant
          </h1>
          <button
            onClick={() => setShowSettings(!showSettings)}
            className="p-2 rounded-full bg-gray-700 hover:bg-gray-600 transition-colors"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>

        {/* Settings Panel */}
        {showSettings && (
          <div className="bg-gray-800 rounded-lg p-6 mb-8">
            <h2 className="text-xl font-semibold mb-4">Settings</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">
                  OpenAI API Key (optional - uses demo mode if empty)
                </label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={(e) => updateApiKey(e.target.value)}
                  placeholder="sk-..."
                  className="w-full px-3 py-2 bg-gray-700 rounded-md border border-gray-600 focus:border-blue-500 focus:outline-none"
                />
                <p className="text-xs text-gray-400 mt-1">
                  Leave empty to use demo responses for testing
                </p>
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-2">
                  Speech Recognition Mode
                </label>
                <div className="flex items-center space-x-4">
                  <label className="flex items-center">
                    <input
                      type="radio"
                      name="speechMode"
                      checked={!useBrowserSpeech}
                      onChange={() => setUseBrowserSpeech(false)}
                      className="mr-2"
                    />
                    <span className="text-sm">Offline-first (Demo)</span>
                  </label>
                  <label className="flex items-center">
                    <input
                      type="radio"
                      name="speechMode"
                      checked={useBrowserSpeech}
                      onChange={() => setUseBrowserSpeech(true)}
                      className="mr-2"
                    />
                    <span className="text-sm">Browser API (Online)</span>
                  </label>
                </div>
                <p className="text-xs text-gray-400 mt-1">
                  Offline-first mode works without internet but uses demo transcription. Browser API requires internet connection.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Microphone Permission Banner */}
        {microphonePermission === 'denied' && (
          <div className="bg-yellow-900/50 border border-yellow-500 rounded-lg p-4 mb-6">
            <h3 className="font-semibold text-yellow-300 mb-2">🎤 Microphone Access Required</h3>
            <p className="text-yellow-200 text-sm mb-3">
              To use voice recognition, please allow microphone access:
            </p>
            <ol className="text-yellow-200 text-sm space-y-1 ml-4 list-decimal">
              <li>Look for the microphone icon in your browser's address bar</li>
              <li>Click "Allow" when prompted for microphone access</li>
              <li>Or go to Settings → Site settings → Microphone and allow access</li>
              <li>Refresh this page after granting permissions</li>
            </ol>
          </div>
        )}

        {/* Main Interface */}
        <div className="max-w-2xl mx-auto">
          {/* Status Display */}
          <div className="bg-gray-800 rounded-lg p-6 mb-8">
            <div className="text-center mb-6">
              {appState.error && (
                <div className="bg-red-900/50 border border-red-500 rounded-lg p-4 mb-4">
                  <p className="text-red-300">{appState.error}</p>
                </div>
              )}
              
              <div className="flex justify-center items-center space-x-4 mb-4">
                <button
                  onClick={appState.isRecording ? stopRecording : startRecording}
                  disabled={appState.isProcessing}
                  className={`p-6 rounded-full transition-all duration-200 ${
                    appState.isRecording
                      ? 'bg-red-500 hover:bg-red-600 scale-110'
                      : appState.isProcessing
                      ? 'bg-gray-600 cursor-not-allowed'
                      : 'bg-blue-500 hover:bg-blue-600 hover:scale-105'
                  }`}
                >
                  {appState.isProcessing ? (
                    <Loader2 className="w-8 h-8 animate-spin" />
                  ) : appState.isRecording ? (
                    <MicOff className="w-8 h-8" />
                  ) : (
                    <Mic className="w-8 h-8" />
                  )}
                </button>
                
                {appState.isRecording && (
                  <div className="flex items-center space-x-2">
                    <Volume2 className="w-4 h-4" />
                    <div className="w-32 h-2 bg-gray-600 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-green-500 transition-all duration-100"
                        style={{ width: `${Math.min(100, volumeLevel)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              <p className="text-lg">
                {appState.isRecording
                  ? 'Listening... (speak now)'
                  : appState.isProcessing
                  ? 'Processing...'
                  : 'Click to start recording'}
              </p>
            </div>

            {/* Transcription Display */}
            {appState.currentTranscription && (
              <div className="bg-gray-700 rounded-lg p-4 mb-4">
                <h3 className="font-semibold mb-2 text-blue-300">You said:</h3>
                <p className="text-gray-200">{appState.currentTranscription}</p>
              </div>
            )}

            {/* Response Display */}
            {appState.lastResponse && (
              <div className="bg-gray-700 rounded-lg p-4 mb-4">
                <h3 className="font-semibold mb-2 text-purple-300">Assistant:</h3>
                <p className="text-gray-200">{appState.lastResponse}</p>
              </div>
            )}

            {/* Latency Stats */}
            {Object.keys(appState.latency).length > 0 && (
              <div className="bg-gray-700 rounded-lg p-4">
                <h3 className="font-semibold mb-2 text-green-300">Performance:</h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  {appState.latency.recording && (
                    <div>Recording: {appState.latency.recording.toFixed(0)}ms</div>
                  )}
                  {appState.latency.transcription && (
                    <div>Transcription: {Math.abs(appState.latency.transcription).toFixed(0)}ms</div>
                  )}
                  {appState.latency.llm && (
                    <div>LLM: {appState.latency.llm.toFixed(0)}ms</div>
                  )}
                  {appState.latency.synthesis && (
                    <div>Synthesis: {appState.latency.synthesis.toFixed(0)}ms</div>
                  )}
                  {appState.latency.total && (
                    <div className="col-span-2 font-semibold border-t border-gray-600 pt-2">
                      Total: {appState.latency.total.toFixed(0)}ms
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Instructions */}
          <div className="bg-gray-800 rounded-lg p-6">
            <h3 className="font-semibold mb-3">How to use:</h3>
            <ol className="list-decimal list-inside space-y-2 text-gray-300">
              <li>Click the microphone button to start recording</li>
              <li>Speak your question or message</li>
              <li>The app will automatically detect when you stop speaking</li>
              <li>Your speech will be transcribed and sent to the AI</li>
              <li>The AI response will be synthesized and played back</li>
            </ol>
            <p className="text-sm text-gray-400 mt-4">
              {apiKey ? 'Using OpenAI API for responses' : 'Using demo mode - add API key for full functionality'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}