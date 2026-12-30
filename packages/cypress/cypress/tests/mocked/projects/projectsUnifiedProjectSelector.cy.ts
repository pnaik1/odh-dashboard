import { mockClusterSettings } from '@odh-dashboard/internal/__mocks__/mockClusterSettings';
import { mockDashboardConfig } from '@odh-dashboard/k8s-core/__mocks__/mockDashboardConfig';
import { mockK8sResourceList } from '@odh-dashboard/k8s-core/__mocks__/mockK8sResourceList';
import { mockProjectK8sResource } from '@odh-dashboard/k8s-core/__mocks__/mockProjectK8sResource';
import { mockDsc } from '@odh-dashboard/internal/__mocks__/mockDsc';
import { mockDscStatus } from '@odh-dashboard/plugin-core/__mocks__/mockDscStatus';
import { DataScienceStackComponent } from '@odh-dashboard/plugin-core/areas';
import { appChrome } from '../../../pages/appChrome';
import { clusterSettings, globalProjectSettings } from '../../../pages/clusterSettings';
import { pipelinesGlobal } from '../../../pages/pipelines';
import { projectListPage } from '../../../pages/projects';
import { asClusterAdminUser } from '../../../utils/mockUsers';
import { DataScienceClusterModel, ProjectModel } from '../../../utils/models';
import { verifyRelativeURL } from '../../../utils/url';
import { dspaIntercepts } from '../pipelines/intercepts';

const otherProject = { k8sName: 'project-a', displayName: 'Project A' };
const workingProject = { k8sName: 'project-b', displayName: 'Project B' };
const projects = [otherProject, workingProject];

const initIntercepts = () => {
  asClusterAdminUser();
  cy.interceptOdh('GET /api/config', mockDashboardConfig({ globalProjectPrompts: true }));
  cy.interceptOdh(
    'GET /api/dsc/status',
    mockDscStatus({
      components: {
        [DataScienceStackComponent.DS_PIPELINES]: { managementState: 'Managed' },
      },
    }),
  );
  cy.interceptK8sList(DataScienceClusterModel, mockK8sResourceList([mockDsc({})]));
  cy.interceptK8sList(
    ProjectModel,
    mockK8sResourceList(projects.map((project) => mockProjectK8sResource(project))),
  );
  projects.forEach(({ k8sName }) => dspaIntercepts(k8sName));
};

const expectProjectDetails = ({ k8sName, displayName }: typeof workingProject) => {
  verifyRelativeURL(`/projects/${k8sName}`);
  projectListPage.findPageTitle().should('contain.text', displayName);
  appChrome.shouldHaveWorkingProject(displayName);
};

const expectProjectsList = () => {
  verifyRelativeURL('/projects');
  projectListPage.shouldHaveProjects();
};

const visitProjectsWithWorkingProject = () => {
  projectListPage.visit();
  appChrome.selectWorkingProject(workingProject.k8sName);
  appChrome.shouldHaveWorkingProject(workingProject.displayName);
};

describe('Projects unified project selection', () => {
  beforeEach(initIntercepts);

  it('switches the working project before opening a different project', () => {
    projectListPage.visit();
    appChrome.shouldHaveWorkingProject(otherProject.displayName);

    projectListPage.findProjectLink(workingProject.displayName).click();
    appChrome
      .findSwitchProjectModal()
      .should('contain.text', 'Switch working project?')
      .and('contain.text', workingProject.displayName)
      .and('contain.text', otherProject.displayName);
    cy.testA11y();
    verifyRelativeURL('/projects');
    appChrome.shouldHaveWorkingProject(otherProject.displayName);

    appChrome.confirmProjectSwitch();
    appChrome.shouldNotHaveSwitchProjectModal();
    expectProjectDetails(workingProject);

    cy.reload();
    expectProjectDetails(workingProject);
  });

  it('keeps the working project and the projects list when the switch is cancelled', () => {
    visitProjectsWithWorkingProject();

    projectListPage.findProjectLink(otherProject.displayName).click();
    appChrome.cancelProjectSwitch();

    appChrome.findProjectSelectorDialog().should('not.exist');
    expectProjectsList();
    appChrome.shouldHaveWorkingProject(workingProject.displayName);
  });

  it('opens the working project without asking to switch', () => {
    visitProjectsWithWorkingProject();

    projectListPage.findProjectLink(workingProject.displayName).click();

    expectProjectDetails(workingProject);
    appChrome.shouldNotHaveSwitchProjectModal();
  });

  it('keeps the working project and shows the projects list when a different project is opened from its URL', () => {
    visitProjectsWithWorkingProject();

    cy.visitWithLogin(`/projects/${otherProject.k8sName}`);

    expectProjectsList();
    appChrome.shouldNotHaveSwitchProjectModal();
    appChrome.shouldHaveWorkingProject(workingProject.displayName);
  });

  it('restores the working project on a project-scoped page after opening a different project URL', () => {
    visitProjectsWithWorkingProject();
    cy.visitWithLogin(`/projects/${otherProject.k8sName}`);
    projectListPage.shouldHaveProjects();

    pipelinesGlobal.navigate();

    verifyRelativeURL(`/develop-train/pipelines/definitions/${workingProject.k8sName}`);
    appChrome.shouldHaveWorkingProject(workingProject.displayName);
  });

  it('follows the masthead project from project details', () => {
    visitProjectsWithWorkingProject();
    projectListPage.findProjectLink(workingProject.displayName).click();
    expectProjectDetails(workingProject);

    appChrome.selectWorkingProject(otherProject.k8sName);

    expectProjectDetails(otherProject);
  });

  it('keeps the global project setting independent of the working project', () => {
    cy.interceptOdh(
      'GET /api/cluster-settings',
      mockClusterSettings({ globalMLflowNamespaces: [workingProject.k8sName] }),
    );
    visitProjectsWithWorkingProject();
    clusterSettings.visit();
    globalProjectSettings.findSelectorToggle().should('contain.text', workingProject.displayName);
    appChrome.shouldHaveWorkingProject(workingProject.displayName);

    appChrome.selectWorkingProject(otherProject.k8sName);
    appChrome.shouldHaveWorkingProject(otherProject.displayName);
    globalProjectSettings.findSelectorToggle().should('contain.text', workingProject.displayName);
    clusterSettings.findSubmitButton().should('be.disabled');

    appChrome.selectWorkingProject(workingProject.k8sName);
    globalProjectSettings.selectProject(otherProject.displayName);
    globalProjectSettings.findWarningConfirmButton().click();
    globalProjectSettings.findSelectorToggle().should('contain.text', otherProject.displayName);
    clusterSettings.findSubmitButton().should('be.enabled');
    appChrome.shouldHaveWorkingProject(workingProject.displayName);
  });
});
