// src/lib/llamaClient.ts
// Local LLaMA 2 client for Ollama integration

import { LLMResponse } from '@/types';

interface OllamaRequest {
  model: string;
  prompt: string;
  stream?: boolean;
  options?: {
    temperature?: number;
    top_p?: number;
    max_tokens?: number;
  };
}

interface OllamaResponse {
  model: string;
  created_at: string;
  response: string;
  done: boolean;
  context?: number[];
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  prompt_eval_duration?: number;
  eval_count?: number;
  eval_duration?: number;
}

export class LocalLlamaClient {
  private baseURL: string;
  private model: string;
  private conversationContext: number[] = [];

  constructor(
    baseURL: string = 'http://localhost:11434',
    model: string = 'llama2:7b-chat'
  ) {
    this.baseURL = baseURL;
    this.model = model;
  }

  /**
   * Check if Ollama server is running and model is available
   */
  async checkHealth(): Promise<boolean> {
    try {
      const response = await fetch(`${this.baseURL}/api/tags`);
      if (!response.ok) return false;
      
      const data = await response.json();
      return data.models?.some((m: any) => m.name.includes('llama2'));
    } catch (error) {
      console.warn('Ollama server not available:', error);
      return false;
    }
  }

  /**
   * Generate response using local LLaMA 2 model
   */
  async generateResponse(
    prompt: string,
    systemPrompt?: string
  ): Promise<LLMResponse> {
    const startTime = performance.now();

    try {
      // Construct the full prompt with system context
      const fullPrompt = systemPrompt 
        ? `System: ${systemPrompt}\n\nUser: ${prompt}\n\nAssistant:`
        : `User: ${prompt}\n\nAssistant:`;

      const request: OllamaRequest = {
        model: this.model,
        prompt: fullPrompt,
        stream: false,
        options: {
          temperature: 0.7,
          top_p: 0.9,
          max_tokens: 150, // Keep responses concise for voice interaction
        }
      };

      const response = await fetch(`${this.baseURL}/api/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(request),
      });

      if (!response.ok) {
        throw new Error(`Ollama API error: ${response.status} ${response.statusText}`);
      }

      const data: OllamaResponse = await response.json();
      const endTime = performance.now();

      // Store context for conversation continuity
      if (data.context) {
        this.conversationContext = data.context;
      }

      return {
        text: data.response.trim(),
        latency: endTime - startTime,
        model: data.model,
        metadata: {
          total_duration: data.total_duration,
          load_duration: data.load_duration,
          prompt_eval_count: data.prompt_eval_count,
          prompt_eval_duration: data.prompt_eval_duration,
          eval_count: data.eval_count,
          eval_duration: data.eval_duration,
        }
      };
    } catch (error) {
      const endTime = performance.now();
      console.error('LLaMA 2 generation error:', error);
      
      return {
        text: "I'm sorry, I'm having trouble connecting to the local AI model. Please ensure Ollama is running with LLaMA 2.",
        latency: endTime - startTime,
        model: this.model,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * List available models
   */
  async listModels(): Promise<string[]> {
    try {
      const response = await fetch(`${this.baseURL}/api/tags`);
      if (!response.ok) return [];
      
      const data = await response.json();
      return data.models?.map((m: any) => m.name) || [];
    } catch (error) {
      console.error('Failed to list models:', error);
      return [];
    }
  }

  /**
   * Switch to a different LLaMA 2 model
   */
  setModel(model: string): void {
    this.model = model;
    this.conversationContext = []; // Reset context when switching models
  }

  /**
   * Clear conversation context
   */
  clearContext(): void {
    this.conversationContext = [];
  }
}
