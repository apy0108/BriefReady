/**
 * Optional manual evaluation script for live Google Gemini API testing.
 * NEVER run automatically in CI or unit test suites.
 *
 * Usage (from repo root):
 *   $env:GEMINI_API_KEY="your_key"
 *   npx tsx tests/evaluation/project-understanding.eval.ts
 */
import { DEFAULT_GEMINI_MODEL } from '../../apps/api/src/config/env.js';
import { GeminiProvider } from '../../apps/api/src/providers/llm/gemini.provider.js';
import { ProjectUnderstandingService } from '../../apps/api/src/services/project-understanding/project-understanding.service.js';

const SAMPLE_PROMPTS = [
  'Build a platform where farmers can upload crop images and identify plant diseases using AI.',
  'I am an independent architect and need a clean minimalist portfolio website with a project gallery and contact form.',
  'Create a community seed-exchange ledger for urban rooftop mushroom growers.',
];

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error('GEMINI_API_KEY environment variable is required to run live evaluation.');
    process.exitCode = 1;
    return;
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const provider = new GeminiProvider({ apiKey, model });
  const service = new ProjectUnderstandingService(provider);

  for (const prompt of SAMPLE_PROMPTS) {
    const result = await service.understand(prompt, 'essential');
    console.info(
      JSON.stringify(
        {
          promptPreview: `${prompt.slice(0, 50)}...`,
          title: result.projectContext.projectTitle,
          type: result.projectContext.projectType,
          domain: result.projectContext.domain,
          downgrades: result.meta.unverifiedEvidenceDowngrades,
          workflows: result.projectContext.primaryWorkflows.length,
          unknowns: result.projectContext.unknowns.length,
        },
        null,
        2,
      ),
    );
  }
}

void main();
