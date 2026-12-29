class GuardrailsPage {
  findPageTitle() {
    return cy.findByTestId('app-page-title');
  }

  findNamespaceSelect() {
    return cy.findByTestId('guardrails-namespace-select');
  }

  findTabs() {
    return cy.findByTestId('guardrails-tabs');
  }

  findTab(name: 'Catalog' | 'Configurations' | 'Servers') {
    return this.findTabs().findByRole('tab', { name });
  }

  findEmptyStateTitle(title: string) {
    return cy.findByRole('heading', { name: title });
  }

  findConfigurationsTable() {
    return cy.findByTestId('guardrails-configurations-table');
  }

  findConfigurationsLoading() {
    return cy.findByTestId('guardrails-configurations-loading');
  }

  findConfigurationRow(name: string) {
    return cy.findByTestId(`guardrails-configuration-row-${name}`);
  }

  findCreateConfigurationButton() {
    return cy.findByTestId('guardrails-configurations-upload-button');
  }

  findServersTable() {
    return cy.findByTestId('guardrails-servers-table');
  }

  findServerLink(name: string) {
    return cy.findByTestId(`guardrails-server-name-${name}`);
  }

  findCreateServerButton() {
    return cy.findByTestId('guardrails-servers-create-button');
  }

  findTemplateTitle(name: string) {
    return cy.findByTestId(`guardrails-template-title-${name}`);
  }

  findDetailDescription() {
    return cy.findByTestId('guardrail-detail-description-card');
  }

  findDetailConfigureButton() {
    return cy.findByTestId('guardrail-detail-configure-button');
  }

  findServerDetailProject() {
    return cy.findByTestId('guardrails-server-detail-project');
  }

  findServerDetailTab(name: 'Details' | 'Configurations') {
    return cy.findByTestId('guardrails-server-detail-tabs').findByRole('tab', { name });
  }

  findServerDetailBreadcrumb() {
    return cy.findByTestId('guardrails-server-detail-breadcrumb');
  }

  findServerDetailServersLink() {
    return this.findServerDetailBreadcrumb().findByRole('link', { name: 'Servers' });
  }

  findConfigurationModal() {
    return cy.findByTestId('manage-template-modal');
  }

  findConfigurationNameInput() {
    return this.findConfigurationModal().findByTestId('guardrail-template-name-input');
  }

  findConfigurationSubmitButton() {
    return this.findConfigurationModal().findByTestId('guardrail-template-submit-button');
  }

  findServerModal() {
    return cy.findByTestId('attach-configuration-modal');
  }

  findServerNameInput() {
    return this.findServerModal().findByTestId('attach-configuration-server-name-input');
  }

  findServerConfigurationSelect() {
    return this.findServerModal().findByTestId('attach-configuration-config-select');
  }

  findServerConfigurationOption(name: string) {
    return cy.findByTestId(`attach-configuration-option-${name}`);
  }

  findServerSubmitButton() {
    return this.findServerModal().findByTestId('attach-configuration-submit-button');
  }
}

export const guardrailsPage = new GuardrailsPage();
