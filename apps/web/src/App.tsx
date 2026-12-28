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
import type { ProjectUnderstandingService } from '@/services/project-understanding-service';
import type { RequirementDiscoveryService } from '@/services/requirement-discovery-service';

export interface AppProps {
  understandingService?: ProjectUnderstandingService;
  discoveryService?: RequirementDiscoveryService;
  analysisService?: AnalysisService;
}

export function App({ understandingService, discoveryService, analysisService }: AppProps) {
  const { health, recheck } = useBackendHealth();
  const workspace = useWorkspace({
    understandingService,
    discoveryService,
    mockService: analysisService,
  });

  const hasAnalysis = workspace.liveContext !== null || workspace.sourceAnalysis !== null;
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
          onSubmit={() => void workspace.runAnalysis()}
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
          userEdits={workspace.userEdits}
          deepEditNotices={workspace.deepEditNotices}
          onUpdateUserEdit={workspace.updateUserEdit}
          onDismissDeepNotices={workspace.dismissDeepEditNotices}
          onRunDiscovery={() => void workspace.runRequirementDiscovery()}
          analysis={workspace.sourceAnalysis}
          onNavigate={workspace.setActiveSection}
        />
      ) : null}

      {workspace.activeSection === 'brief' ? (
        <BriefPage
          analysis={workspace.sourceAnalysis}
          brief={workspace.brief}
          onUpdateSection={workspace.updateBriefSection}
          onResetBrief={workspace.resetBrief}
          onNavigate={workspace.setActiveSection}
        />
      ) : null}

      {workspace.activeSection === 'deliverables' ? (
        <DeliverablesPage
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
