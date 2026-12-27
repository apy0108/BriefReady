import type { AnalysisMode, ProjectAnalysis } from '@/types/domain';

export interface AnalysisRequestInput {
  rawRequest: string;
  mode: AnalysisMode;
}

export interface AnalysisService {
  analyze(input: AnalysisRequestInput): Promise<ProjectAnalysis>;
}
