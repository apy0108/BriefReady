export type AnalysisMode = 'essential' | 'deep';

export type RequirementStatus = 'CONFIRMED' | 'UNCLEAR' | 'MISSING';

export type RequirementOrigin =
  'client_explicit' | 'client_unclear' | 'ai_gap_prompt' | 'ai_recommendation';

export type PriorityLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export type ArtifactLabel = 'confirmed' | 'suggested' | 'to_be_confirmed';

export type WorkspaceSection =
  'analyze' | 'analysis' | 'brief' | 'deliverables' | 'questions' | 'dod';

export interface Evidence {
  sourceQuote: string;
  startIndex: number;
  endIndex: number;
}

export interface Requirement {
  id: string;
  title: string;
  description: string;
  category: string;
  status: RequirementStatus;
  origin: RequirementOrigin;
  evidence: Evidence[];
  explanation: string;
  priority: PriorityLevel;
  dependencies: string[];
}

export interface ProjectContext {
  title: string;
  projectType: string;
  businessDomain: string;
  objective: string;
}

export interface InsightItem {
  id: string;
  kind: 'explicit' | 'ambiguous' | 'missing' | 'priority';
  summary: string;
}

export type BriefSectionKey =
  | 'overview'
  | 'objectives'
  | 'confirmedRequirements'
  | 'features'
  | 'deliverables'
  | 'timeline'
  | 'budget'
  | 'clientResponsibilities'
  | 'developerResponsibilities'
  | 'unresolvedDecisions'
  | 'technicalConsiderations';

export interface BriefSection {
  key: BriefSectionKey;
  heading: string;
  content: string;
  epistemicLabel: ArtifactLabel;
  isEdited?: boolean;
}

export interface ProjectBrief {
  overview: BriefSection;
  objectives: BriefSection;
  confirmedRequirements: BriefSection;
  features: BriefSection;
  deliverables: BriefSection;
  timeline: BriefSection;
  budget: BriefSection;
  clientResponsibilities: BriefSection;
  developerResponsibilities: BriefSection;
  unresolvedDecisions: BriefSection;
  technicalConsiderations: BriefSection;
}

export interface Deliverable {
  id: string;
  title: string;
  description: string;
  relatedRequirementId: string | null;
  status: 'pending' | 'complete';
  priority: PriorityLevel;
  sourceLabel: ArtifactLabel;
  isManual?: boolean;
}

export interface ClientQuestion {
  id: string;
  question: string;
  reason: string;
  priority: PriorityLevel;
  relatedRequirementId: string | null;
  isManual?: boolean;
}

export interface DefinitionOfDoneItem {
  id: string;
  description: string;
  relatedRequirementId: string | null;
  verificationMethod: string;
  status: 'pending' | 'complete';
  label: ArtifactLabel;
  isManual?: boolean;
}

export interface ProjectAnalysis {
  projectId: string;
  originalRequest: string;
  analysisMode: AnalysisMode;
  projectContext: ProjectContext;
  requirements: Requirement[];
  insights: InsightItem[];
  brief: ProjectBrief;
  deliverables: Deliverable[];
  clientQuestions: ClientQuestion[];
  definitionOfDone: DefinitionOfDoneItem[];
  isMock: true;
  generatedAt: string;
}

export interface SampleProjectPrompt {
  id: string;
  label: string;
  category: string;
  requestText: string;
}
