import { ProjectModel } from '@odh-dashboard/internal/api/models/index';
import { MODELS_AS_A_SERVICE_READY } from '@odh-dashboard/k8s-core';
import { mockDashboardConfig } from '@odh-dashboard/k8s-core/__mocks__/mockDashboardConfig';
import { mockK8sResourceList } from '@odh-dashboard/k8s-core/__mocks__/mockK8sResourceList';
import { mockProjectK8sResource } from '@odh-dashboard/k8s-core/__mocks__/mockProjectK8sResource';
import { mockDscStatus } from '@odh-dashboard/plugin-core/__mocks__/mockDscStatus';
import { DataScienceStackComponent } from '@odh-dashboard/plugin-core/areas';
import { appChrome } from '../../../pages/appChrome';
import {
  createExternalModelPage,
  editExternalModelPage,
  externalModelsPage,
  externalProvidersPage,
} from '../../../pages/modelsAsAService';
import {
  mockExternalModel,
  mockExternalProvider,
  mockMaasNamespaces,
  mockMaasSecrets,
} from '../../../utils/maasUtils';
import { asProductAdminUser } from '../../../utils/mockUsers';

const MODELS_PATH = '/ai-hub/models/deployments/external';
const PROVIDERS_PATH = '/ai-hub/models/deployments/external-providers';

const buildProject = (id: string) => {
  const name = `maas-project-${id}`;
  return {
    name,
    displayName: `MaaS Project ${id.toUpperCase()}`,
    model: mockExternalModel({
      name: `model-${id}`,
      namespace: name,
      displayName: `External model ${id.toUpperCase()}`,
      modelName: `model-${id}`,
    }),
    provider: mockExternalProvider({
      name: `provider-${id}`,
      namespace: name,
      displayName: `External provider ${id.toUpperCase()}`,
    }),
  };
};
const projectA = buildProject('a');
const projectB = buildProject('b');

const mockProjects = (projects: (typeof projectA)[]) => {
  cy.interceptK8sList(
    ProjectModel,
    mockK8sResourceList(
      projects.map(({ name, displayName }) =>
        mockProjectK8sResource({ k8sName: name, displayName }),
      ),
    ),
  );
  cy.interceptOdh('GET /maas/api/v1/namespaces', {
    data: mockMaasNamespaces(projects.map(({ name }) => name)),
  });
};

const expectModels = (project: typeof projectA, previous: typeof projectA) => {
  cy.location('pathname').should('eq', `${MODELS_PATH}/${project.name}`);
  appChrome.findWorkingProjectSelector().should('contain.text', project.displayName);
  externalModelsPage.findRows().should('have.length', 1);
  externalModelsPage.findTable().should('contain.text', project.model.displayName);
  externalModelsPage.findTable().should('not.contain.text', previous.model.displayName);
  externalModelsPage.findProjectSelector().should('not.exist');
};

const expectProviders = (project: typeof projectA, previous: typeof projectA) => {
  cy.location('pathname').should('eq', `${PROVIDERS_PATH}/${project.name}`);
  appChrome.findWorkingProjectSelector().should('contain.text', project.displayName);
  externalProvidersPage.findRows().should('have.length', 1);
  externalProvidersPage.findTable().should('contain.text', project.provider.displayName);
  externalProvidersPage.findTable().should('not.contain.text', previous.provider.displayName);
  externalProvidersPage.findProjectSelector().should('not.exist');
};

const switchToProjectBAndReload = (resource: string, expectResources: typeof expectModels) => {
  appChrome.selectWorkingProject(projectB.name);

  cy.wait(`@${projectB.name}-${resource}`);
  expectResources(projectB, projectA);

  cy.reload();
  expectResources(projectB, projectA);
};

describe('MaaS external resources unified project selection', () => {
  beforeEach(() => {
    asProductAdminUser();
    cy.interceptOdh('GET /api/config', mockDashboardConfig({ modelAsService: true }));
    cy.interceptOdh('GET /maas/api/v1/whoami', { data: { sub: 'test-user', isAdmin: false } });
    cy.interceptOdh('GET /maas/api/v1/is-maas-admin', { data: { allowed: false } });
    cy.interceptOdh('GET /maas/api/v1/user', {
      data: { userId: 'test-user', clusterAdmin: false },
    });
    cy.interceptOdh(
      'GET /api/dsc/status',
      mockDscStatus({
        components: {
          [DataScienceStackComponent.OGX_OPERATOR]: { managementState: 'Managed' },
          [DataScienceStackComponent.K_SERVE]: { managementState: 'Managed' },
        },
        conditions: [{ type: MODELS_AS_A_SERVICE_READY, status: 'True', reason: 'Ready' }],
      }),
    );
    mockProjects([projectA, projectB]);
    [projectA, projectB].forEach(({ name, model, provider }) => {
      const query = { namespace: name };
      cy.interceptOdh('GET /maas/api/v1/externalmodel', { query }, { data: [model] }).as(
        `${name}-models`,
      );
      cy.interceptOdh('GET /maas/api/v1/externalprovider', { query }, { data: [provider] }).as(
        `${name}-providers`,
      );
      cy.interceptOdh('GET /maas/api/v1/secrets', { query }, { data: mockMaasSecrets() });
    });
  });

  it('should show external models from the project selected in the masthead', () => {
    externalModelsPage.visit(projectA.name);
    expectModels(projectA, projectB);

    switchToProjectBAndReload('models', expectModels);
  });

  it('should show external providers from the project selected in the masthead', () => {
    externalProvidersPage.visit(projectA.name);
    expectProviders(projectA, projectB);

    switchToProjectBAndReload('providers', expectProviders);
  });

  it('should follow browser history across projects', () => {
    externalModelsPage.visit(projectA.name);
    expectModels(projectA, projectB);
    externalModelsPage.findExternalProvidersButton().click();
    expectProviders(projectA, projectB);

    appChrome.selectWorkingProject(projectB.name);
    expectProviders(projectB, projectA);

    cy.go('back');
    expectModels(projectA, projectB);
    cy.go('forward');
    expectProviders(projectB, projectA);
  });

  it('should discard a new external model only when the project switch is confirmed', () => {
    createExternalModelPage.visit(projectA.name);
    createExternalModelPage.findProjectInput().should('have.value', projectA.name);
    createExternalModelPage.findDisplayNameInput().type('project-a-draft');

    appChrome.selectWorkingProject(projectB.name);
    appChrome.cancelProjectSwitch();

    cy.location('pathname').should('eq', `${MODELS_PATH}/${projectA.name}/register`);
    appChrome.findWorkingProjectSelector().should('contain.text', projectA.displayName);
    createExternalModelPage.findDisplayNameInput().should('have.value', 'project-a-draft');

    appChrome.findProjectSelectorDialog().should('be.visible');
    appChrome.findWorkingProjectOption(projectB.name).click();
    appChrome.findWorkingProjectSubmitButton().click();
    appChrome.confirmProjectSwitch();

    expectModels(projectB, projectA);
    externalModelsPage.findAddExternalModelButton().click();
    createExternalModelPage.findProjectInput().should('have.value', projectB.name);
    createExternalModelPage.findDisplayNameInput().should('have.value', '');
  });

  it('should discard external model edits only when the project switch is confirmed', () => {
    editExternalModelPage.visit(projectA.model.name, projectA.name);
    editExternalModelPage.findDisplayNameInput().should('have.value', projectA.model.displayName);
    editExternalModelPage.findDisplayNameInput().clear().type('edited-model-a');

    appChrome.selectWorkingProject(projectB.name);
    appChrome.cancelProjectSwitch();

    cy.location('pathname').should(
      'eq',
      `${MODELS_PATH}/${projectA.name}/${projectA.model.name}/edit`,
    );
    appChrome.findWorkingProjectSelector().should('contain.text', projectA.displayName);
    editExternalModelPage.findDisplayNameInput().should('have.value', 'edited-model-a');

    appChrome.findProjectSelectorDialog().should('be.visible');
    appChrome.findWorkingProjectOption(projectB.name).click();
    appChrome.findWorkingProjectSubmitButton().click();
    appChrome.confirmProjectSwitch();

    expectModels(projectB, projectA);
  });

  it('should show a project error for inaccessible external resource links', () => {
    mockProjects([projectA]);

    [
      `${MODELS_PATH}/${projectB.name}`,
      `${MODELS_PATH}/${projectB.name}/register`,
      `${MODELS_PATH}/${projectB.name}/${projectB.model.name}/edit`,
      `${PROVIDERS_PATH}/${projectB.name}`,
    ].forEach((path) => {
      cy.visitWithLogin(path);
      externalModelsPage.findInvalidProjectHeading().should('be.visible');
      cy.location('pathname').should('eq', path);
      externalModelsPage.findTable().should('not.exist');
      externalProvidersPage.findTable().should('not.exist');
      createExternalModelPage.findDisplayNameInput().should('not.exist');
    });
    cy.get(`@${projectB.name}-models.all`).should('have.length', 0);
    cy.get(`@${projectB.name}-providers.all`).should('have.length', 0);
  });
});
