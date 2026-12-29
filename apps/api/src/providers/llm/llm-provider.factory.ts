import {
  type AppBindings,
  getDeepGeminiConfig,
  getFastGeminiConfig,
  getLLMProviderType,
  getOpenAICompatibleConfig,
} from '../../config/env.js';
import { GeminiProvider } from './gemini.provider.js';
import type { LLMProvider } from './llm-provider.interface.js';
import { OpenAICompatibleProvider } from './openai-compatible.provider.js';

export type LLMStage = 'fast' | 'deep';

/**
 * Backend provider factory selecting the configured LLM adapter from environment bindings.
 * Defaults to Google Gemini for full backward compatibility.
 * Never performs automatic cross-provider fallback.
 */
export function createLLMProvider(env: AppBindings | undefined, stage: LLMStage): LLMProvider {
  const providerType = getLLMProviderType(env);

  if (providerType === 'openai-compatible') {
    const config = getOpenAICompatibleConfig(env, stage);
    return new OpenAICompatibleProvider({
      baseUrl: config.baseUrl,
      apiKey: config.apiKey,
      model: config.model,
      jsonMode: config.jsonMode,
      timeoutMs: config.timeoutMs,
      maxOutputTokensCap: config.maxOutputTokensCap,
      includeTemperature: config.includeTemperature,
    });
  }

  const config = stage === 'fast' ? getFastGeminiConfig(env) : getDeepGeminiConfig(env);
  return new GeminiProvider({
    apiKey: config.apiKey,
    model: config.model,
    thinkingLevel: config.thinkingLevel,
    timeoutMs: config.timeoutMs,
  });
}
