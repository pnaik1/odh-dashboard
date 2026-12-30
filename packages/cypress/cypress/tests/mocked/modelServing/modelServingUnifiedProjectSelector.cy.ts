import { mockGlobalScopedHardwareProfiles } from '@odh-dashboard/hardware-profiles/__mocks__/mockHardwareProfile';
import {
  mockConnectionTypeConfigMap,
  mockModelServingFields,
} from '@odh-dashboard/k8s-core/__mocks__/mockConnectionType';
import { mockDashboardConfig } from '@odh-dashboard/k8s-core/__mocks__/mockDashboardConfig';
import { mockK8sResourceList } from '@odh-dashboard/k8s-core/__mocks__/mockK8sResourceList';
import { mockProjectK8sResource } from '@odh-dashboard/k8s-core/__mocks__/mockProjectK8sResource';
import { SecretModel } from '@odh-dashboard/k8s-core/api/models';
import { mockInferenceServiceK8sResource } from '@odh-dashboard/model-serving/__mocks__/mockInferenceServiceK8sResource';
import { mockServingRuntimeK8sResource } from '@odh-dashboard/model-serving/__mocks__/mockServingRuntimeK8sResource';
import { mockStandardModelServingTemplateK8sResources } from '@odh-dashboard/model-serving/__mocks__/mockServingRuntimeTemplateK8sResource';
import { mockDscStatus } from '@odh-dashboard/plugin-core/__mocks__/mockDscStatus';
import { DataScienceStackComponent } from '@odh-dashboard/plugin-core/areas';
import { appChrome } from '../../../pages/appChrome';
import { modelServingGlobal, modelServingWizard } from '../../../pages/modelServing';
import { ModelLocationSelectOption, ModelTypeLabel } from '../../../utils/modelServingConstants';
import {
  HardwareProfileModel,
  InferenceServiceModel,
  ProjectModel,
  ServingRuntimeModel,
  TemplateModel,
} from '../../../utils/models';

const WIZARD_PATH = '/ai-hub/models/deployments/deploy';
const deploymentsPath = (project: string) => `/ai-hub/models/deployments/${project}`;

const projectA = { name: 'serving-project-a', displayName: 'Serving Project A', model: 'Model A' };
const projectB = { name: 'serving-project-b', displayName: 'Serving Project B', model: 'Model B' };
type ServingProject = typeof projectA;

const interceptDeployments = ({ name, model }: ServingProject) => {
  const runtimeName = `${name}-runtime`;
  cy.interceptK8sList(
    { model: InferenceServiceModel, ns: name },
    mockK8sResourceList([
      mockInferenceServiceK8sResource({
        name: `${name}-model`,
        displayName: model,
        namespace: name,
        runtimeName,
      }),
    ]),
  );
  cy.interceptK8sList(
    { model: ServingRuntimeModel, ns: name },
    mockK8sResourceList([mockServingRuntimeK8sResource({ name: runtimeName, namespace: name })]),
  );
  cy.interceptK8sList({ model: SecretModel, ns: name }, mockK8sResourceList([]));
  cy.interceptK8sList({ model: HardwareProfileModel, ns: name }, mockK8sResourceList([]));
};

const expectDeployments = (project: ServingProject, otherProject: ServingProject) => {
  modelServingGlobal.assertPathname(deploymentsPath(project.name));
  appChrome.findWorkingProjectSelector().should('contain.text', project.displayName);
  modelServingGlobal
    .findModelsTable()
    .should('contain.text', project.model)
    .and('not.contain.text', otherProject.model);
};

const fillModelSource = () => {
  modelServingWizard.selectModelTypeOption(ModelTypeLabel.PREDICTIVE);
  modelServingWizard.selectModelLocationOption(ModelLocationSelectOption.URI);
  modelServingWizard.findUrilocationInput().type('https://example.com/model');
  modelServingWizard.findSaveConnectionCheckbox().click();
  modelServingWizard.findNextButton().should('be.enabled').click();
};

const openWizardAtModelDeployment = () => {
  modelServingGlobal.visit(projectA.name);
  modelServingGlobal.findDeployModelButton().click();
  modelServingGlobal.assertPathname(WIZARD_PATH);
  fillModelSource();
};

describe('Model Serving unified project selector', () => {
  beforeEach(() => {
    cy.interceptOdh('GET /api/config', mockDashboardConfig({ disableKServe: false }));
    cy.interceptOdh(
      'GET /api/dsc/status',
      mockDscStatus({
        components: { [DataScienceStackComponent.K_SERVE]: { managementState: 'Managed' } },
      }),
    );
    cy.interceptOdh('GET /api/components', null, []);
    cy.interceptOdh('GET /api/connection-types', [
      mockConnectionTypeConfigMap({
        name: 'uri-v1',
        displayName: 'URI - v1',
        fields: [{ type: 'uri', name: 'URI', envVar: 'URI', required: true, properties: {} }],
      }),
      mockConnectionTypeConfigMap({
        name: 's3',
        displayName: 'S3',
        fields: mockModelServingFields,
      }),
    ]);
    cy.interceptK8sList(
      ProjectModel,
      mockK8sResourceList(
        [projectA, projectB].map(({ name, displayName }) =>
          mockProjectK8sResource({ k8sName: name, displayName, enableKServe: true }),
        ),
      ),
    );
    cy.interceptK8sList(
      { model: HardwareProfileModel, ns: 'opendatahub' },
      mockK8sResourceList(mockGlobalScopedHardwareProfiles),
    );
    cy.interceptK8sList(
      TemplateModel,
      mockK8sResourceList(mockStandardModelServingTemplateK8sResources(), {
        namespace: 'opendatahub',
      }),
    );
    [projectA, projectB].forEach(interceptDeployments);
  });

  it('should show only the active project and no project selector on the page', () => {
    modelServingGlobal.visit(projectA.name);

    expectDeployments(projectA, projectB);
    modelServingGlobal.findProjectSelector().should('not.exist');
  });

  it('should open the project from the URL and keep it when it is selected again', () => {
    modelServingGlobal.visit(projectA.name);
    expectDeployments(projectA, projectB);

    modelServingGlobal.visit(projectB.name);
    expectDeployments(projectB, projectA);

    appChrome.findWorkingProjectSelector().click();
    appChrome.findWorkingProjectOption(projectB.name).click();
    appChrome.findWorkingProjectSubmitButton().should('be.disabled');
    appChrome.findProjectSelectorDialog().findByTestId('modal-cancel-button').click();
    appChrome.findProjectSelectorDialog().should('not.exist');
    appChrome.findSwitchProjectModal().should('not.exist');
    expectDeployments(projectB, projectA);
  });

  it('should show project not found when the URL project is not accessible', () => {
    modelServingGlobal.visit('unknown-project');

    modelServingGlobal.assertPathname(deploymentsPath('unknown-project'));
    modelServingGlobal
      .findEmptyState()
      .should('be.visible')
      .and('contain.text', 'Project not found')
      .and('contain.text', 'Project unknown-project was not found.');
    modelServingGlobal.findModelsTable().should('not.exist');
  });

  it('should replace the deployments and reset the table state when switching in the masthead', () => {
    modelServingGlobal.visit(projectA.name);
    expectDeployments(projectA, projectB);
    const rowA = modelServingGlobal.getDeploymentRow(projectA.model);
    rowA.findExpandButton().click();
    rowA.findExpandButton().should('have.attr', 'aria-expanded', 'true');
    modelServingGlobal.getTableToolbar().findSearchInput().type(projectA.model);

    appChrome.selectWorkingProject(projectB.name);

    expectDeployments(projectB, projectA);
    modelServingGlobal.getTableToolbar().findSearchInput().should('have.value', '');

    appChrome.selectWorkingProject(projectA.name);

    expectDeployments(projectA, projectB);
    modelServingGlobal.getTableToolbar().findSearchInput().should('have.value', '');
    rowA.findExpandButton().should('have.attr', 'aria-expanded', 'false');
  });

  it('should keep the switched project after a reload', () => {
    modelServingGlobal.visit(projectA.name);
    expectDeployments(projectA, projectB);
    appChrome.selectWorkingProject(projectB.name);
    expectDeployments(projectB, projectA);

    cy.reload();
    expectDeployments(projectB, projectA);
  });

  it('should follow Back and Forward between projects', () => {
    modelServingGlobal.visit(projectA.name);
    expectDeployments(projectA, projectB);
    modelServingGlobal.findDeployModelButton().click();
    modelServingWizard.findModelSourceStep().should('be.enabled');
    appChrome.selectWorkingProject(projectB.name);
    appChrome.confirmProjectSwitch();
    expectDeployments(projectB, projectA);

    cy.go(-2);
    expectDeployments(projectA, projectB);

    cy.go(2);
    expectDeployments(projectB, projectA);
  });

  it('should show the active project as read-only text in the deployment wizard', () => {
    openWizardAtModelDeployment();

    modelServingWizard.shouldHaveReadOnlyProject(projectA.name);
    cy.testA11y();
  });

  it('should keep the wizard progress when the project change is cancelled', () => {
    openWizardAtModelDeployment();
    modelServingWizard.findModelDeploymentNameInput().type('draft-model');

    appChrome.selectWorkingProject(projectB.name);
    appChrome
      .findSwitchProjectModal()
      .should(
        'contain.text',
        `Switching to ${projectB.displayName} will discard your progress in the model deployment wizard.`,
      );
    appChrome.cancelProjectSwitch();

    modelServingGlobal.assertPathname(WIZARD_PATH);
    modelServingWizard.findModelDeploymentNameInput().should('have.value', 'draft-model');
    modelServingWizard.shouldHaveReadOnlyProject(projectA.name);
  });

  it('should discard the wizard progress and open the new project when the change is confirmed', () => {
    openWizardAtModelDeployment();
    modelServingWizard.findModelDeploymentNameInput().type('draft-model');

    appChrome.selectWorkingProject(projectB.name);
    appChrome.confirmProjectSwitch();

    expectDeployments(projectB, projectA);
    modelServingGlobal.findDeployModelButton().click();
    modelServingWizard.findModelLocationSelect().should('contain.text', 'Select model location');
    modelServingWizard.findUrilocationInput().should('not.exist');
    modelServingWizard.findNextButton().should('be.disabled');

    fillModelSource();
    modelServingWizard.shouldHaveReadOnlyProject(projectB.name);
    modelServingWizard.findModelDeploymentNameInput().should('have.value', '');
  });
});
