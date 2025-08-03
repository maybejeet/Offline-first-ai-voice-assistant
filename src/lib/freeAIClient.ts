// src/lib/freeAIClient.ts

import { LLMResponse } from '@/types';

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

interface APIProvider {
  name: string;
  baseURL: string;
  model: string;
  requiresAuth: boolean;
  free: boolean;
  description: string;
}

export class FreeAIClient {
  private apiKey: string | null = null;
  private provider: APIProvider;
  private conversationHistory: ChatMessage[] = [];

  // Available free API providers
  private providers: Record<string, APIProvider> = {
    // Hugging Face Inference API (Free tier available)
    huggingface: {
      name: 'Hugging Face',
      baseURL: 'https://api-inference.huggingface.co/models',
      model: 'microsoft/DialoGPT-large',
      requiresAuth: true,
      free: true,
      description: 'Free tier with rate limits'
    },
    
    // Together AI (Free tier available)
    together: {
      name: 'Together AI',
      baseURL: 'https://api.together.xyz/v1',
      model: 'meta-llama/Llama-2-7b-chat-hf',
      requiresAuth: true,
      free: true,
      description: 'Free tier with generous limits'
    },

    // Groq (Fast and free tier)
    groq: {
      name: 'Groq',
      baseURL: 'https://api.groq.com/openai/v1',
      model: 'llama3-8b-8192',
      requiresAuth: true,
      free: true,
      description: 'Fast inference, free tier available'
    },

    // Mock provider for testing
    mock: {
      name: 'Mock Provider',
      baseURL: '',
      model: 'mock-model',
      requiresAuth: false,
      free: true,
      description: 'For testing without API keys'
    }
  };

  constructor(providerKey: string = 'mock', apiKey?: string) {
    this.provider = this.providers[providerKey] || this.providers.mock;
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

      if (this.provider.name === 'Mock Provider' || !this.apiKey) {
        // Use enhanced mock responses
        responseText = this.generateSmartMockResponse(userMessage);
      } else {
        // Use real API
        responseText = await this.callAPI();
      }

      tokens = this.estimateTokens(responseText);

      // Add assistant response to conversation history
      this.conversationHistory.push({
        role: 'assistant',
        content: responseText
      });

      // Keep conversation history manageable
      if (this.conversationHistory.length > 11) {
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
      const mockResponse = this.generateSmartMockResponse(userMessage);
      const latency = performance.now() - startTime;

      return {
        text: mockResponse,
        tokens: this.estimateTokens(mockResponse),
        latency
      };
    }
  }

  private async callAPI(): Promise<string> {
    if (!this.apiKey && this.provider.requiresAuth) {
      throw new Error(`${this.provider.name} requires an API key`);
    }

    switch (this.provider.name) {
      case 'Hugging Face':
        return await this.callHuggingFace();
      case 'Together AI':
        return await this.callTogether();
      case 'Groq':
        return await this.callGroq();
      default:
        throw new Error(`Provider ${this.provider.name} not implemented`);
    }
  }

  private async callHuggingFace(): Promise<string> {
    const response = await fetch(`${this.provider.baseURL}/${this.provider.model}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        inputs: this.conversationHistory[this.conversationHistory.length - 1].content,
        parameters: {
          max_length: 150,
          temperature: 0.7,
          do_sample: true
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Hugging Face API error: ${response.status}`);
    }

    const data = await response.json();
    return data[0]?.generated_text || "I'm having trouble responding right now.";
  }

  private async callTogether(): Promise<string> {
    const response = await fetch(`${this.provider.baseURL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        model: this.provider.model,
        messages: this.conversationHistory,
        max_tokens: 150,
        temperature: 0.7
      })
    });

    if (!response.ok) {
      throw new Error(`Together AI error: ${response.status}`);
    }

    const data = await response.json();
    return data.choices[0]?.message?.content || "I'm having trouble responding right now.";
  }

  private async callGroq(): Promise<string> {
    const response = await fetch(`${this.provider.baseURL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`
      },
      body: JSON.stringify({
        model: this.provider.model,
        messages: this.conversationHistory,
        max_tokens: 150,
        temperature: 0.7
      })
    });

    if (!response.ok) {
      throw new Error(`Groq API error: ${response.status}`);
    }

    const data = await response.json();
    return data.choices[0]?.message?.content || "I'm having trouble responding right now.";
  }

  private generateSmartMockResponse(userMessage: string): string {
    const lowerMessage = userMessage.toLowerCase();
    
    // Greeting responses
    if (lowerMessage.includes('hello') || lowerMessage.includes('hi') || lowerMessage.includes('hey')) {
      const greetings = [
        "Hello! I'm your voice assistant. How can I help you today?",
        "Hi there! What would you like to talk about?",
        "Hey! I'm here and ready to help. What's on your mind?",
        "Hello! Great to hear from you. How can I assist you?"
      ];
      return greetings[Math.floor(Math.random() * greetings.length)];
    }
    
    // Weather queries
    if (lowerMessage.includes('weather') || lowerMessage.includes('temperature')) {
      return "I'd love to help with weather information! To get real weather data, I'd need to connect to a weather API. What location are you interested in?";
    }
    
    // Time queries
    if (lowerMessage.includes('time') || lowerMessage.includes('clock')) {
      const now = new Date();
      return `The current time is ${now.toLocaleTimeString()}. Is there anything else you'd like to know?`;
    }
    
    // Help requests
    if (lowerMessage.includes('help') || lowerMessage.includes('what can you do')) {
      return "I'm a voice assistant that can chat with you! I can respond to questions, have conversations, and help with various topics. Right now I'm running in demo mode, but with a free AI API key, I could provide even better responses!";
    }
    
    // Question patterns
    if (lowerMessage.includes('what') || lowerMessage.includes('how') || lowerMessage.includes('why') || lowerMessage.includes('when') || lowerMessage.includes('where')) {
      const questionResponses = [
        "That's a great question! I'd love to give you a detailed answer. With a connected AI service, I could provide comprehensive information about that topic.",
        "Interesting question! While I'm in demo mode, I can tell you that this is the kind of query I'm designed to handle well.",
        "Good question! I can see you're curious about that. With full AI capabilities, I'd be able to dive deep into that topic.",
        "I appreciate your curiosity! That's exactly the type of question I'm built to help with."
      ];
      return questionResponses[Math.floor(Math.random() * questionResponses.length)];
    }
    
    // Compliments or positive statements
    if (lowerMessage.includes('good') || lowerMessage.includes('great') || lowerMessage.includes('awesome') || lowerMessage.includes('nice')) {
      const positiveResponses = [
        "Thank you! I'm glad you think so. What else would you like to chat about?",
        "That's very kind of you to say! How else can I help you today?",
        "I appreciate that! Is there anything specific you'd like to know or discuss?",
        "Thank you for the positive feedback! What other topics interest you?"
      ];
      return positiveResponses[Math.floor(Math.random() * positiveResponses.length)];
    }
    
    // Personal questions
    if (lowerMessage.includes('who are you') || lowerMessage.includes('your name')) {
      return "I'm a voice assistant built to help you with questions and conversations. I can understand speech, generate responses, and speak them back to you - all designed to work offline when possible!";
    }
    
    // Technical questions
    if (lowerMessage.includes('how do you work') || lowerMessage.includes('technology')) {
      return "I use speech recognition to understand what you say, AI to generate responses, and text-to-speech to talk back to you. The goal is to work offline as much as possible using local models!";
    }
    
    // Default conversational responses
    const defaultResponses = [
      "That's interesting! Tell me more about what you're thinking about.",
      "I hear what you're saying. What would you like to explore further?",
      "That's a good point! How can I help you with that?",
      "I understand. Is there something specific you'd like to know or discuss?",
      "Thanks for sharing that with me. What else is on your mind?",
      "That makes sense! What other topics would you like to chat about?",
      "I appreciate you talking with me. How else can I assist you today?",
      "Interesting perspective! What would you like to dive into next?"
    ];
    
    return defaultResponses[Math.floor(Math.random() * defaultResponses.length)];
  }

  private estimateTokens(text: string): number {
    // Rough estimation: ~4 characters per token
    return Math.ceil(text.length / 4);
  }

  setProvider(providerKey: string, apiKey?: string): void {
    if (this.providers[providerKey]) {
      this.provider = this.providers[providerKey];
      this.apiKey = apiKey || null;
    }
  }

  setApiKey(apiKey: string): void {
    this.apiKey = apiKey;
  }

  getProviders(): Record<string, APIProvider> {
    return { ...this.providers };
  }

  getCurrentProvider(): APIProvider {
    return { ...this.provider };
  }

  clearHistory(): void {
    this.conversationHistory = [this.conversationHistory[0]]; // Keep only system message
  }

  getConversationHistory(): ChatMessage[] {
    return [...this.conversationHistory];
  }
}
