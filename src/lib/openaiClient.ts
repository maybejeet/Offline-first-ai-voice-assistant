// src/lib/openaiClient.ts

import { LLMResponse } from '@/types';

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface OpenAIResponse {
  choices: {
    message: {
      content: string;
    };
  }[];
  usage: {
    total_tokens: number;
  };
}

export class OpenAIClient {
  private apiKey: string | null = null;
  private baseURL: string;
  private model: string;
  private provider: 'openai' | 'huggingface' | 'groq' | 'ollama' | 'cohere';
  private conversationHistory: ChatMessage[] = [];

  constructor(apiKey?: string) {
    this.apiKey = apiKey || null;
    
    // Initialize with system prompt
    this.conversationHistory.push({
      role: 'system',
      content: 'You are a helpful voice assistant. Keep responses concise and conversational, as they will be spoken aloud. Aim for responses under 100 words unless specifically asked for detailed information.'
    });
  }

  async generateResponse(userMessage: string): Promise<LLMResponse> {
    const startTime = performance.now();

    try {
      // Add user message to conversation history
      this.conversationHistory.push({
        role: 'user',
        content: userMessage
      });

      let responseText: string;
      let tokens = 0;

      if (this.apiKey && this.apiKey.trim() !== '') {
        // Use real OpenAI API
        responseText = await this.callOpenAI();
        tokens = this.estimateTokens(responseText);
      } else {
        // Use mock response for testing
        responseText = this.generateMockResponse(userMessage);
        tokens = this.estimateTokens(responseText);
      }

      // Add assistant response to conversation history
      this.conversationHistory.push({
        role: 'assistant',
        content: responseText
      });

      // Keep conversation history manageable (last 10 messages)
      if (this.conversationHistory.length > 11) { // 1 system + 10 conversation messages
        this.conversationHistory = [
          this.conversationHistory[0], // Keep system message
          ...this.conversationHistory.slice(-10) // Keep last 10 messages
        ];
      }

      const latency = performance.now() - startTime;

      return {
        text: responseText,
        tokens,
        latency
      };

    } catch (error) {
      console.error('Error generating response:', error);
      
      // Fallback to mock response on error
      const mockResponse = this.generateMockResponse(userMessage);
      const latency = performance.now() - startTime;

      return {
        text: mockResponse,
        tokens: this.estimateTokens(mockResponse),
        latency
      };
    }
  }

  private async callOpenAI(): Promise<string> {
    if (!this.apiKey) {
      throw new Error('OpenAI API key not provided');
    }

    const response = await fetch(`${this.baseURL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        model: this.model,
        messages: this.conversationHistory,
        max_tokens: 150,
        temperature: 0.7,
        top_p: 0.9,
        frequency_penalty: 0.1,
        presence_penalty: 0.1
      })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => null);
      throw new Error(`OpenAI API error: ${response.status} ${response.statusText}${errorData ? ` - ${errorData.error?.message}` : ''}`);
    }

    const data: OpenAIResponse = await response.json();
    
    if (!data.choices || data.choices.length === 0) {
      throw new Error('No response from OpenAI API');
    }

    return data.choices[0].message.content.trim();
  }

  private generateMockResponse(userMessage: string): string {
    // Simple mock responses for testing without API key
    const lowerMessage = userMessage.toLowerCase();
    
    if (lowerMessage.includes('hello') || lowerMessage.includes('hi')) {
      return "Hello! I'm your voice assistant. How can I help you today?";
    }
    
    if (lowerMessage.includes('weather')) {
      return "I'd need to check a weather service for current conditions. What location are you interested in?";
    }
    
    if (lowerMessage.includes('time')) {
      const now = new Date();
      return `The current time is ${now.toLocaleTimeString()}.`;
    }
    
    if (lowerMessage.includes('help')) {
      return "I'm here to help! You can ask me questions, and I'll do my best to provide useful answers. What would you like to know?";
    }
    
    if (lowerMessage.includes('what') || lowerMessage.includes('how') || lowerMessage.includes('why')) {
      return "That's a great question! While I'd normally provide a detailed answer, I'm currently running in demo mode. With a proper API connection, I could give you comprehensive information about that topic.";
    }

    // Generic responses
    const genericResponses = [
      "That's interesting! Could you tell me more about what you'd like to know?",
      "I understand you're asking about that topic. In full mode, I'd provide detailed information.",
      "Thanks for sharing that with me. How else can I assist you today?",
      "I hear what you're saying. Is there something specific you'd like help with?",
      "That's a good point. What would you like to explore further?"
    ];

    return genericResponses[Math.floor(Math.random() * genericResponses.length)];
  }

  private estimateTokens(text: string): number {
    // Rough estimation: ~4 characters per token
    return Math.ceil(text.length / 4);
  }

  setApiKey(apiKey: string): void {
    this.apiKey = apiKey;
  }

  clearHistory(): void {
    this.conversationHistory = [this.conversationHistory[0]]; // Keep only system message
  }

  getConversationHistory(): ChatMessage[] {
    return [...this.conversationHistory];
  }
}