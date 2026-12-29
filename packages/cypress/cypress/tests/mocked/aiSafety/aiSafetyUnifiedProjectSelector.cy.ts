import {
  mockGuardrailConfiguration,
  mockGuardrailServer,
  mockGuardrailServerDetail,
  mockGuardrailTemplate,
  mockGuardrailTemplateDetail,
} from '@odh-dashboard/ai-safety/__mocks__/mockGuardrails';
import { mockDashboardConfig } from '@odh-dashboard/k8s-core/__mocks__/mockDashboardConfig';
import { mockK8sResourceList } from '@odh-dashboard/k8s-core/__mocks__/mockK8sResourceList';
import { mockProjectK8sResource } from '@odh-dashboard/k8s-core/__mocks__/mockProjectK8sResource';
import { guardrailsPage } from '../../../pages/aiSafety/guardrailsPage';
import { appChrome } from '../../../pages/appChrome';
import { ProjectModel } from '../../../utils/models';
import { asProjectEditUser } from '../../../utils/mockUsers';

const GUARDRAILS_PATH = '/ai-safety/guardrails';
const GUARDRAILS_API = '/ai-safety/api/v1/guardrails';
const PREFERRED_PROJECT_STORAGE_KEY = 'mod-arch.namespace.lastUsed';
const SHARED_CONFIGURATION = 'shared-configuration';
const SHARED_SERVER = 'shared-server';
const NEW_CONFIGURATION = 'new-configuration';
const NEW_SERVER = 'new-server';

const template = mockGuardrailTemplate();
const templateDisplayName = 'default-pii';
const templateDetailPath = `${GUARDRAILS_PATH}/catalog/${template.name}`;

const projectData = (name: string, displayName: string) => {
  const configuration = `${name}-configuration`;
  const server = `${name}-server`;
  const sharedDescription = `${displayName} shared configuration`;
  return {
    name,
    displayName,
    configuration,
    server,
    sharedDescription,
    configurations: [
      mockGuardrailConfiguration({
        name: configuration,
        namespace: name,
        attachedServers: [server],
      }),
      mockGuardrailConfiguration({
        name: SHARED_CONFIGURATION,
        namespace: name,
        description: sharedDescription,
        attachedServers: [],
      }),
    ],
    servers: [
      mockGuardrailServer({ name: server, namespace: name }),
      mockGuardrailServer({ name: SHARED_SERVER, namespace: name }),
    ],
  };
};

type ProjectData = ReturnType<typeof projectData>;
type ProjectTab = 'configurations' | 'servers';

const projectA = projectData('guardrails-project-a', 'Guardrails Project A');
const projectB = projectData('guardrails-project-b', 'Guardrails Project B');

const interceptProjects = (projects: ProjectData[]) =>
  cy.interceptK8sList(
    ProjectModel,
    mockK8sResourceList(
      projects.map(({ name, displayName }) =>
        mockProjectK8sResource({ k8sName: name, displayName }),
      ),
    ),
  );

const interceptProjectData = ({ name, configurations, servers }: ProjectData) => {
  const query = { namespace: name };
  cy.intercept(
    { method: 'GET', pathname: `${GUARDRAILS_API}/configurations`, query },
    { data: configurations },
  );
  cy.intercept({ method: 'GET', pathname: `${GUARDRAILS_API}/servers`, query }, { data: servers });
  configurations.forEach((configuration) =>
    cy.intercept(
      { method: 'GET', pathname: `${GUARDRAILS_API}/configurations/${configuration.name}`, query },
      { data: { ...configuration, files: mockGuardrailTemplateDetail().files } },
    ),
  );
  [...servers, mockGuardrailServer({ name: NEW_SERVER, namespace: name })].forEach((server) =>
    cy.intercept(
      { method: 'GET', pathname: `${GUARDRAILS_API}/servers/${server.name}`, query },
      { data: mockGuardrailServerDetail(server) },
    ),
  );
};

const visitWithSavedProject = (path: string, savedProject: ProjectData) =>
  cy.visit(path, {
    onBeforeLoad: (win) => {
      win.localStorage.setItem(PREFERRED_PROJECT_STORAGE_KEY, JSON.stringify(savedProject.name));
    },
  });

const switchProjectInAnotherTab = ({ name }: ProjectData) =>
  cy.window().then((win) => {
    const newValue = JSON.stringify(name);
    win.localStorage.setItem(PREFERRED_PROJECT_STORAGE_KEY, newValue);
    win.dispatchEvent(
      new win.StorageEvent('storage', {
        key: PREFERRED_PROJECT_STORAGE_KEY,
        newValue,
        storageArea: win.localStorage,
      }),
    );
  });

const projectTabPath = (tab: ProjectTab, project: ProjectData) =>
  `${GUARDRAILS_PATH}?tab=${tab}&namespace=${project.name}`;

const expectSelectedProject = ({ displayName }: ProjectData) =>
  appChrome.findWorkingProjectSelector().should('contain.text', displayName);

const expectQueryParam = (name: string, value: string) =>
  cy.location('search').should((search) => {
    expect(new URLSearchParams(search).get(name)).to.equal(value);
  });

const expectConfigurations = (project: ProjectData, previous: ProjectData) => {
  expectSelectedProject(project);
  guardrailsPage
    .findConfigurationsTable()
    .should('contain.text', project.configuration)
    .and('contain.text', project.sharedDescription)
    .and('not.contain.text', previous.configuration)
    .and('not.contain.text', previous.sharedDescription);
};

const expectServers = (project: ProjectData, previous: ProjectData) => {
  expectSelectedProject(project);
  guardrailsPage
    .findServersTable()
    .should('contain.text', project.server)
    .and('not.contain.text', previous.server);
};

const expectProjectTab = (tab: ProjectTab, project: ProjectData, previous: ProjectData) => {
  cy.location('pathname').should('eq', GUARDRAILS_PATH);
  expectQueryParam('tab', tab);
  expectQueryParam('namespace', project.name);
  if (tab === 'configurations') {
    expectConfigurations(project, previous);
  } else {
    expectServers(project, previous);
  }
};

const expectServerDetail = (project: ProjectData) => {
  cy.location('pathname').should('eq', `${GUARDRAILS_PATH}/servers/${SHARED_SERVER}`);
  expectQueryParam('namespace', project.name);
  expectSelectedProject(project);
  guardrailsPage.findServerDetailProject().should('have.text', project.name);
};

const expectTemplateDetail = () => {
  cy.location('pathname').should('eq', templateDetailPath);
  expectQueryParam('namespace', template.namespace);
  guardrailsPage.findPageTitle().should('have.text', templateDisplayName);
  guardrailsPage.findDetailDescription().should('contain.text', template.description);
};

describe('AI Safety Guardrails unified project selector', () => {
  beforeEach(() => {
    asProjectEditUser({ projects: [projectA.name, projectB.name] });
    interceptProjects([projectA, projectB]);
    cy.interceptOdh('GET /api/config', mockDashboardConfig({ aiSafety: true }));
    cy.intercept({ pathname: '/ai-safety/api/**' }, { statusCode: 404 });
    cy.intercept('GET', `${GUARDRAILS_API}/templates`, { data: [template] });
    cy.intercept(
      {
        method: 'GET',
        pathname: `${GUARDRAILS_API}/templates/${template.name}`,
        query: { namespace: template.namespace },
      },
      { data: mockGuardrailTemplateDetail() },
    );
    [projectA, projectB].forEach(interceptProjectData);
  });

  it('should use the masthead project and replace its configurations and servers on a switch', () => {
    let releaseProjectB: () => void = () => undefined;
    const projectBReleased = new Promise<void>((resolve) => {
      releaseProjectB = resolve;
    });
    cy.intercept(
      {
        method: 'GET',
        pathname: `${GUARDRAILS_API}/configurations`,
        query: { namespace: projectB.name },
      },
      (req) => projectBReleased.then(() => req.reply({ data: projectB.configurations })),
    );

    visitWithSavedProject(`${GUARDRAILS_PATH}?tab=configurations`, projectA);
    expectConfigurations(projectA, projectB);
    guardrailsPage.findNamespaceSelect().should('not.exist');
    cy.testA11y();

    appChrome.selectWorkingProject(projectB.name);
    expectSelectedProject(projectB);
    guardrailsPage.findConfigurationsLoading().should('be.visible');
    guardrailsPage
      .findConfigurationRow(projectA.configuration)
      .should('not.exist')
      .then(() => releaseProjectB());
    expectConfigurations(projectB, projectA);

    guardrailsPage.findTab('Servers').click();
    expectServers(projectB, projectA);
    cy.testA11y();

    appChrome.selectWorkingProject(projectA.name);
    expectServers(projectA, projectB);
  });

  it('should open a direct link over the saved project and follow reload and Back/Forward', () => {
    const detailLink = `${GUARDRAILS_PATH}/servers/${SHARED_SERVER}?namespace=${projectA.name}`;
    visitWithSavedProject(projectTabPath('servers', projectA), projectB);
    expectProjectTab('servers', projectA, projectB);

    cy.visitWithLogin(detailLink);
    expectServerDetail(projectA);
    cy.reload();
    expectServerDetail(projectA);

    appChrome.selectWorkingProject(projectB.name);
    expectProjectTab('servers', projectB, projectA);
    cy.reload();
    expectProjectTab('servers', projectB, projectA);

    cy.go('back');
    expectProjectTab('servers', projectA, projectB);
    cy.go('forward');
    expectProjectTab('servers', projectB, projectA);
  });

  it('should load no data for an unavailable project link and recover to the matching tab', () => {
    const unavailableProject = 'unavailable-project';
    cy.intercept({
      method: 'GET',
      pathname: new RegExp(`^${GUARDRAILS_API}/(configurations|servers)`),
    }).as('projectRequests');
    cy.visitWithLogin(
      `${GUARDRAILS_PATH}/servers/${SHARED_SERVER}?namespace=${unavailableProject}`,
    );
    guardrailsPage.findEmptyStateTitle('Project not found').should('be.visible');
    appChrome.findMainContent().should('contain.text', unavailableProject);
    guardrailsPage.findServerDetailBreadcrumb().should('not.exist');
    cy.testA11y();
    cy.get('@projectRequests.all').should('have.length', 0);

    appChrome.selectWorkingProject(projectB.name);
    expectProjectTab('servers', projectB, projectA);
  });

  it('should leave configuration details on a switch and discard a draft on Back or a switch in another tab', () => {
    cy.intercept('POST', `${GUARDRAILS_API}/configurations`, {
      data: mockGuardrailConfiguration({ name: NEW_CONFIGURATION, namespace: projectA.name }),
    }).as('createConfiguration');
    cy.visitWithLogin(projectTabPath('configurations', projectA));
    guardrailsPage.findConfigurationRow(SHARED_CONFIGURATION).click();
    cy.location('pathname').should(
      'eq',
      `${GUARDRAILS_PATH}/configurations/${SHARED_CONFIGURATION}`,
    );
    guardrailsPage.findDetailDescription().should('contain.text', projectA.sharedDescription);
    cy.testA11y();

    appChrome.selectWorkingProject(projectB.name);
    expectProjectTab('configurations', projectB, projectA);
    guardrailsPage.findCreateConfigurationButton().click();
    guardrailsPage.findConfigurationNameInput().type('project-b-draft');

    cy.go('back');
    guardrailsPage.findConfigurationModal().should('not.exist');
    expectProjectTab('configurations', projectA, projectB);
    cy.go('forward');
    expectProjectTab('configurations', projectB, projectA);
    guardrailsPage.findConfigurationModal().should('not.exist');

    guardrailsPage.findCreateConfigurationButton().click();
    guardrailsPage.findConfigurationNameInput().type('project-b-draft');
    switchProjectInAnotherTab(projectA);
    guardrailsPage.findConfigurationModal().should('not.exist');
    expectProjectTab('configurations', projectA, projectB);

    guardrailsPage.findCreateConfigurationButton().click();
    guardrailsPage.findConfigurationNameInput().should('have.value', '').type(NEW_CONFIGURATION);
    guardrailsPage.findConfigurationSubmitButton().click();
    cy.wait('@createConfiguration').its('request.body').should('include', {
      name: NEW_CONFIGURATION,
      namespace: projectA.name,
    });
    guardrailsPage.findConfigurationModal().should('not.exist');
  });

  it('should leave server details on a switch and discard a draft on Back', () => {
    cy.intercept('PUT', `${GUARDRAILS_API}/servers/*`, {
      data: mockGuardrailServerDetail({ name: NEW_SERVER, namespace: projectA.name }),
    }).as('createServer');
    cy.visitWithLogin(projectTabPath('servers', projectA));
    guardrailsPage.findServerLink(SHARED_SERVER).click();
    expectServerDetail(projectA);
    cy.testA11y();
    guardrailsPage.findServerDetailTab('Configurations').click();
    expectQueryParam('tab', 'configuration');

    appChrome.selectWorkingProject(projectB.name);
    expectProjectTab('servers', projectB, projectA);
    guardrailsPage.findCreateServerButton().click();
    guardrailsPage.findServerNameInput().type('project-b-draft');
    guardrailsPage.findServerConfigurationSelect().click();
    guardrailsPage.findServerConfigurationOption(projectB.configuration).click();

    cy.go('back');
    guardrailsPage.findServerModal().should('not.exist');
    expectProjectTab('servers', projectA, projectB);

    guardrailsPage.findCreateServerButton().click();
    guardrailsPage.findServerNameInput().should('have.value', '').type(NEW_SERVER);
    guardrailsPage.findServerConfigurationSelect().click();
    guardrailsPage.findServerConfigurationOption(projectA.configuration).click();
    guardrailsPage.findServerConfigurationOption(projectB.configuration).should('not.exist');
    guardrailsPage.findServerConfigurationSelect().click();
    guardrailsPage.findServerSubmitButton().click();
    cy.wait('@createServer').then(({ request }) => {
      expect(new URL(request.url).pathname).to.equal(`${GUARDRAILS_API}/servers/${NEW_SERVER}`);
      expect(request.query).to.include({ namespace: projectA.name });
      expect(request.body.configurations).to.have.length(1);
      expect(request.body.configurations[0]).to.include({
        configurationName: projectA.configuration,
      });
    });
    guardrailsPage.findServerDetailProject().should('have.text', projectA.name);
  });

  it('should leave server details opened without a project in the link on a switch', () => {
    visitWithSavedProject(`${GUARDRAILS_PATH}/servers/${projectA.server}`, projectA);
    guardrailsPage.findServerDetailProject().should('have.text', projectA.name);
    expectQueryParam('namespace', projectA.name);

    appChrome.selectWorkingProject(projectB.name);
    expectProjectTab('servers', projectB, projectA);
  });

  it('should keep the switched project on Forward after the Servers breadcrumb', () => {
    cy.visitWithLogin(projectTabPath('servers', projectA));
    guardrailsPage.findServerLink(SHARED_SERVER).click();
    expectServerDetail(projectA);
    guardrailsPage.findServerDetailServersLink().click();
    expectProjectTab('servers', projectA, projectB);

    appChrome.selectWorkingProject(projectB.name);
    expectProjectTab('servers', projectB, projectA);
    cy.go('back');
    expectServerDetail(projectA);
    cy.go('forward');
    expectProjectTab('servers', projectB, projectA);
  });

  it('should stay in the current project when a server create finishes after Back', () => {
    let releaseCreate: () => void = () => undefined;
    const createReleased = new Promise<void>((resolve) => {
      releaseCreate = resolve;
    });
    cy.intercept('PUT', `${GUARDRAILS_API}/servers/*`, (req) =>
      createReleased.then(() =>
        req.reply({
          data: mockGuardrailServerDetail({ name: NEW_SERVER, namespace: projectB.name }),
        }),
      ),
    ).as('createServer');
    cy.visitWithLogin(projectTabPath('servers', projectA));
    guardrailsPage.findServerLink(SHARED_SERVER).click();
    expectServerDetail(projectA);
    guardrailsPage.findServerDetailServersLink().click();
    expectProjectTab('servers', projectA, projectB);
    appChrome.selectWorkingProject(projectB.name);
    expectProjectTab('servers', projectB, projectA);

    guardrailsPage.findCreateServerButton().click();
    guardrailsPage.findServerNameInput().type(NEW_SERVER);
    guardrailsPage.findServerConfigurationSelect().click();
    guardrailsPage.findServerConfigurationOption(projectB.configuration).click();
    guardrailsPage.findServerConfigurationSelect().click();
    guardrailsPage.findServerSubmitButton().click();
    guardrailsPage.findServerSubmitButton().should('be.disabled');

    cy.go('back');
    expectServerDetail(projectA);
    cy.then(() => releaseCreate());
    cy.wait('@createServer');
    guardrailsPage.findServerDetailTab('Configurations').click();
    expectQueryParam('tab', 'configuration');
    guardrailsPage.findServerDetailTab('Details').click();
    expectServerDetail(projectA);
  });

  it('should keep a catalog template open on a switch and create its configuration in the new project', () => {
    cy.intercept('POST', `${GUARDRAILS_API}/configurations`, {
      data: mockGuardrailConfiguration({ name: templateDisplayName, namespace: projectB.name }),
    }).as('createConfiguration');
    visitWithSavedProject(GUARDRAILS_PATH, projectA);
    guardrailsPage.findTemplateTitle(templateDisplayName).click();
    expectTemplateDetail();
    expectSelectedProject(projectA);
    cy.testA11y();

    appChrome.selectWorkingProject(projectB.name);
    expectSelectedProject(projectB);
    expectTemplateDetail();

    guardrailsPage.findDetailConfigureButton().click();
    guardrailsPage.findConfigurationNameInput().should('have.value', templateDisplayName);
    guardrailsPage.findConfigurationSubmitButton().click();
    cy.wait('@createConfiguration').its('request.body').should('include', {
      name: templateDisplayName,
      namespace: projectB.name,
      templateName: template.name,
      templateNamespace: template.namespace,
    });
    cy.location('pathname').should('eq', GUARDRAILS_PATH);
    expectConfigurations(projectB, projectA);
  });

  it('should open the template catalog and details without a project', () => {
    interceptProjects([]);
    cy.visitWithLogin(GUARDRAILS_PATH);
    guardrailsPage.findTemplateTitle(templateDisplayName).should('be.visible');
    guardrailsPage.findNamespaceSelect().should('not.exist');
    cy.testA11y();

    guardrailsPage.findTemplateTitle(templateDisplayName).click();
    expectTemplateDetail();
    appChrome.findWorkingProjectSelector().should('contain.text', 'No projects');
    guardrailsPage.findDetailConfigureButton().click();
    guardrailsPage.findConfigurationNameInput().should('have.value', templateDisplayName);
    guardrailsPage.findConfigurationSubmitButton().should('be.disabled');

    cy.visitWithLogin(`${GUARDRAILS_PATH}?tab=servers`);
    guardrailsPage.findEmptyStateTitle('No projects').should('be.visible');
    guardrailsPage.findServersTable().should('not.exist');
  });
});
