import { AppLayout } from '@/components/layout/AppLayout';
import { useBackendHealth } from '@/hooks/useBackendHealth';
import { useWorkspace } from '@/hooks/useWorkspace';
import { AnalysisPage } from '@/pages/AnalysisPage';
import { AnalyzePage } from '@/pages/AnalyzePage';
import { BriefPage } from '@/pages/BriefPage';
import { DefinitionOfDonePage } from '@/pages/DefinitionOfDonePage';
import { DeliverablesPage } from '@/pages/DeliverablesPage';
import { QuestionsPage } from '@/pages/QuestionsPage';
import type { AnalysisService } from '@/services/analysis-service';
import type { EvidenceVerificationClientService } from '@/services/evidence-verification-service';
import type { PipelineClientService } from '@/services/pipeline-service';
import type { ProjectBriefClientService } from '@/services/project-brief-service';
import type { ProjectDeliveryClientService } from '@/services/project-delivery-service';
import type { ProjectUnderstandingService } from '@/services/project-understanding-service';
import type { RequirementDiscoveryService } from '@/services/requirement-discovery-service';
import type { RequirementPrioritisationClientService } from '@/services/requirement-prioritisation-service';
import type { RequirementRefinementClientService } from '@/services/requirement-refinement-service';

export interface AppProps {
  understandingService?: ProjectUnderstandingService;
  discoveryService?: RequirementDiscoveryService;
  verificationService?: EvidenceVerificationClientService;
  refinementService?: RequirementRefinementClientService;
  prioritisationService?: RequirementPrioritisationClientService;
  briefService?: ProjectBriefClientService;
  deliveryService?: ProjectDeliveryClientService;
  pipelineService?: PipelineClientService;
  pipelinePollIntervalMs?: number;
  analysisService?: AnalysisService;
}

export function App({
  understandingService,
  discoveryService,
  verificationService,
  refinementService,
  prioritisationService,
  briefService,
  deliveryService,
  pipelineService,
  pipelinePollIntervalMs,
  analysisService,
}: AppProps) {
  const { health, recheck } = useBackendHealth();
  const workspace = useWorkspace({
    understandingService,
    discoveryService,
    verificationService,
    refinementService,
    prioritisationService,
    briefService,
    deliveryService,
    pipelineService,
    pipelinePollIntervalMs,
    mockService: analysisService,
  });

  const hasAnalysis =
    workspace.pipelineJob !== null ||
    workspace.liveContext !== null ||
    workspace.sourceAnalysis !== null;
  const modeBadge = workspace.sourceAnalysis !== null ? 'demo' : 'live';

  return (
    <AppLayout
      activeSection={workspace.activeSection}
      hasAnalysis={hasAnalysis}
      modeBadge={modeBadge}
      onSelectSection={workspace.setActiveSection}
      health={health}
      onRetryHealth={recheck}
    >
      {workspace.activeSection === 'analyze' ? (
        <AnalyzePage
          rawRequest={workspace.rawRequest}
          onChangeRequest={workspace.setRawRequest}
          analysisMode={workspace.analysisMode}
          onChangeMode={workspace.setAnalysisMode}
          isAnalyzing={workspace.isAnalyzing}
          analysisError={workspace.analysisError}
          onClearError={() => workspace.setAnalysisError(null)}
          onSubmit={() =>
            void (understandingService && !pipelineService
              ? workspace.runAnalysis()
              : workspace.runFullPipeline())
          }
          recoveredJobId={workspace.isRecoveredJob ? workspace.pipelineJob?.jobId ?? null : null}
          onClearActiveAnalysis={workspace.clearActiveAnalysis}
          onPreviewDemo={() => void workspace.runDemoPreview()}
        />
      ) : null}

      {workspace.activeSection === 'analysis' ? (
        <AnalysisPage
          stageStatus={workspace.stageStatus}
          liveContext={workspace.liveContext}
          liveDiscovery={workspace.liveDiscovery}
          isDiscovering={workspace.isDiscovering}
          discoveryError={workspace.discoveryError}
          onRunDiscovery={() => void workspace.runRequirementDiscovery()}
          verificationReport={workspace.verificationReport}
          isVerifying={workspace.isVerifying}
          verificationError={workspace.verificationError}
          reviewDecisions={workspace.reviewDecisions}
          onRunVerification={() => void workspace.runEvidenceVerification()}
          onSetReviewDecision={workspace.setIssueReviewDecision}
          refinementReport={workspace.refinementReport}
          isRefining={workspace.isRefining}
          refinementError={workspace.refinementError}
          refinementApprovals={workspace.refinementApprovals}
          refinementEdits={workspace.refinementEdits}
          duplicateDecisions={workspace.duplicateDecisions}
          onRunRefinement={() => void workspace.runRequirementRefinement()}
          onSetRefinementApproval={workspace.setRefinementApproval}
          onSetRefinementEdit={workspace.setRefinementEdit}
          onSetDuplicateDecision={workspace.setDuplicateDecision}
          prioritisationReport={workspace.prioritisationReport}
          isPrioritising={workspace.isPrioritising}
          prioritisationError={workspace.prioritisationError}
          priorityApprovals={workspace.priorityApprovals}
          dependencyApprovals={workspace.dependencyApprovals}
          sequenceAccepted={workspace.sequenceAccepted}
          onRunPrioritisation={() => void workspace.runRequirementPrioritisation()}
          onSetPriorityApproval={workspace.setPriorityApproval}
          onSetDependencyApproval={workspace.setDependencyApproval}
          onSetSequenceAccepted={workspace.setSequenceAccepted}
          briefReport={workspace.briefReport}
          deliveryReport={workspace.deliveryReport}
          deliveryOrigin={workspace.deliveryOrigin}
          isGeneratingDelivery={workspace.isGeneratingDelivery}
          deliveryError={workspace.deliveryError}
          deliverableReviews={workspace.deliverableReviews}
          questionReviews={workspace.questionReviews}
          dodReviews={workspace.dodReviews}
          onRunDelivery={() => void workspace.runGenerateProjectDelivery()}
          onUpdateDeliverableReview={workspace.updateDeliverableReview}
          onUpdateQuestionReview={workspace.updateQuestionReview}
          onUpdateDoDReview={workspace.updateDoDReview}
          pipelineJob={workspace.pipelineJob}
          isRecoveredJob={workspace.isRecoveredJob}
          isPipelinePolling={workspace.isPipelinePolling}
          pipelineError={workspace.pipelineError}
          onResumePipeline={(fromPhase) => void workspace.resumePipeline(fromPhase)}
          onClearActiveAnalysis={workspace.clearActiveAnalysis}
          analysis={workspace.sourceAnalysis}
          onNavigate={workspace.setActiveSection}
        />
      ) : null}

      {workspace.activeSection === 'brief' ? (
        <BriefPage
          liveContext={workspace.liveContext}
          liveDiscovery={workspace.liveDiscovery}
          verificationReport={workspace.verificationReport}
          refinementReport={workspace.refinementReport}
          prioritisationReport={workspace.prioritisationReport}
          briefReport={workspace.briefReport}
          briefOrigin={workspace.briefOrigin}
          hasActivePipelineJob={workspace.pipelineJob !== null}
          isGeneratingBrief={workspace.isGeneratingBrief}
          briefError={workspace.briefError}
          briefEdits={workspace.briefEdits}
          removedBriefSections={workspace.removedBriefSections}
          briefApprovalStatus={workspace.briefApprovalStatus}
          onGenerateBrief={() => void workspace.runGenerateProjectBrief()}
          onUpdateBriefSectionEdit={workspace.updateBriefSectionEdit}
          onRestoreBriefSection={workspace.restoreBriefSection}
          onToggleRemoveBriefSection={workspace.toggleRemoveBriefSection}
          onSetBriefApprovalStatus={workspace.setBriefApprovalStatus}
          analysis={workspace.sourceAnalysis}
          brief={workspace.brief}
          onUpdateSection={workspace.updateBriefSection}
          onResetBrief={workspace.resetBrief}
          onNavigate={workspace.setActiveSection}
        />
      ) : null}

      {workspace.activeSection === 'deliverables' ? (
        <DeliverablesPage
          liveContext={workspace.liveContext}
          briefReport={workspace.briefReport}
          deliveryReport={workspace.deliveryReport}
          deliveryOrigin={workspace.deliveryOrigin}
          hasActivePipelineJob={workspace.pipelineJob !== null}
          isGeneratingDelivery={workspace.isGeneratingDelivery}
          deliveryError={workspace.deliveryError}
          deliverableReviews={workspace.deliverableReviews}
          questionReviews={workspace.questionReviews}
          dodReviews={workspace.dodReviews}
          onRunDelivery={() => void workspace.runGenerateProjectDelivery()}
          onUpdateDeliverableReview={workspace.updateDeliverableReview}
          onUpdateQuestionReview={workspace.updateQuestionReview}
          onUpdateDoDReview={workspace.updateDoDReview}
          analysis={workspace.sourceAnalysis}
          deliverables={workspace.deliverables}
          onToggle={workspace.toggleDeliverable}
          onUpdate={workspace.updateDeliverable}
          onAdd={workspace.addDeliverable}
          onRemove={workspace.removeDeliverable}
          onNavigate={workspace.setActiveSection}
        />
      ) : null}

      {workspace.activeSection === 'questions' ? (
        <QuestionsPage
          liveContext={workspace.liveContext}
          briefReport={workspace.briefReport}
          deliveryReport={workspace.deliveryReport}
          deliveryOrigin={workspace.deliveryOrigin}
          hasActivePipelineJob={workspace.pipelineJob !== null}
          isGeneratingDelivery={workspace.isGeneratingDelivery}
          deliveryError={workspace.deliveryError}
          deliverableReviews={workspace.deliverableReviews}
          questionReviews={workspace.questionReviews}
          dodReviews={workspace.dodReviews}
          onRunDelivery={() => void workspace.runGenerateProjectDelivery()}
          onUpdateDeliverableReview={workspace.updateDeliverableReview}
          onUpdateQuestionReview={workspace.updateQuestionReview}
          onUpdateDoDReview={workspace.updateDoDReview}
          analysis={workspace.sourceAnalysis}
          questions={workspace.questions}
          onUpdate={workspace.updateQuestion}
          onAdd={workspace.addQuestion}
          onRemove={workspace.removeQuestion}
          onNavigate={workspace.setActiveSection}
        />
      ) : null}

      {workspace.activeSection === 'dod' ? (
        <DefinitionOfDonePage
          liveContext={workspace.liveContext}
          briefReport={workspace.briefReport}
          deliveryReport={workspace.deliveryReport}
          deliveryOrigin={workspace.deliveryOrigin}
          hasActivePipelineJob={workspace.pipelineJob !== null}
          isGeneratingDelivery={workspace.isGeneratingDelivery}
          deliveryError={workspace.deliveryError}
          deliverableReviews={workspace.deliverableReviews}
          questionReviews={workspace.questionReviews}
          dodReviews={workspace.dodReviews}
          onRunDelivery={() => void workspace.runGenerateProjectDelivery()}
          onUpdateDeliverableReview={workspace.updateDeliverableReview}
          onUpdateQuestionReview={workspace.updateQuestionReview}
          onUpdateDoDReview={workspace.updateDoDReview}
          analysis={workspace.sourceAnalysis}
          items={workspace.definitionOfDone}
          onToggle={workspace.toggleDodItem}
          onUpdate={workspace.updateDodItem}
          onAdd={workspace.addDodItem}
          onRemove={workspace.removeDodItem}
          onNavigate={workspace.setActiveSection}
        />
      ) : null}
    </AppLayout>
  );
}

export default App;
