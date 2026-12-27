import type { APIResponse } from './api.js';

export type AnalysisMode = 'essential' | 'deep';

export type ContextBasis = 'explicit' | 'inferred' | 'unknown';

export interface ProjectUnderstandingRequest {
  projectRequest: string;
  analysisMode: AnalysisMode;
}

export interface ProjectContextItem {
  name: string;
  description?: string;
  basis: ContextBasis;
  evidence: string | null;
}

export interface ProjectObjective {
  description: string;
  problemAddressed: string | null;
  intendedOutcome: string | null;
  basis: ContextBasis;
  evidence: string | null;
}

export interface ProjectWorkflow {
  name: string;
  description: string;
  actors: string[];
  input: string | null;
  output: string | null;
  basis: ContextBasis;
  evidence: string | null;
}

export interface ContextualConsideration {
  area: string;
  reason: string;
  basis: ContextBasis;
  evidence: string | null;
}

export interface ProjectUnknown {
  topic: string;
  description: string;
}

export interface ProjectContext {
  projectTitle: string;
  projectType: string;
  domain: string;
  subdomain: string | null;
  primaryObjective: ProjectObjective;
  targetUsers: ProjectContextItem[];
  secondaryUsers: ProjectContextItem[];
  stakeholders: ProjectContextItem[];
  primaryWorkflows: ProjectWorkflow[];
  coreConcepts: ProjectContextItem[];
  projectCharacteristics: ProjectContextItem[];
  contextualConsiderations: ContextualConsideration[];
  unknowns: ProjectUnknown[];
}

export interface ProjectUnderstandingMeta {
  analysisMode: AnalysisMode;
  provider: string;
  model: string;
  promptVersion: string;
  unverifiedEvidenceDowngrades: number;
}

export interface ProjectUnderstandingData {
  projectContext: ProjectContext;
  meta: ProjectUnderstandingMeta;
}

export type ProjectUnderstandingResponse = APIResponse<ProjectUnderstandingData>;
