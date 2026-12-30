import { tablePagination } from '../pages/components/Pagination';

type PaginationProp = {
  totalItems: number;
  firstElement: string;
  paginationVariant: 'top' | 'bottom';
  findContainer?: () => Cypress.Chainable<JQuery<HTMLElement>>;
};

export const testPagination = ({
  totalItems,
  firstElement,
  paginationVariant,
  findContainer,
}: PaginationProp): void => {
  const pagination = paginationVariant === 'top' ? tablePagination.top : tablePagination.bottom;
  const findFirstElement = () =>
    findContainer ? findContainer().findByText(firstElement) : cy.findByText(firstElement);

  // check for 10 per page
  pagination.findFirstButton().should('be.disabled');
  pagination.findLastButton().click();
  pagination.findInput().should('have.value', Math.ceil(totalItems / 10));
  pagination.findLastButton().should('be.disabled');
  pagination.findFirstButton().click();
  pagination.findInput().should('have.value', '1');
  pagination.findFirstButton().should('be.disabled');

  pagination.findNextButton().click();
  pagination.findInput().should('have.value', '2');
  pagination.findNextButton().click();
  pagination.findInput().should('have.value', '3');

  pagination.findPreviousButton().click();
  pagination.findInput().should('have.value', '2');
  pagination.findPreviousButton().click();
  pagination.findInput().should('have.value', '1');

  // 20 per page
  pagination.selectToggleOption('20 per page');
  pagination.findFirstButton().should('be.disabled');
  findFirstElement().should('exist');
  pagination.findLastButton().click();
  findFirstElement().should('not.exist');
  pagination.findInput().should('have.value', Math.ceil(totalItems / 20));
  pagination.findLastButton().should('be.disabled');
  pagination.findFirstButton().click();
  pagination.findInput().should('have.value', '1');
  pagination.findFirstButton().should('be.disabled');
  pagination.selectToggleOption('10 per page');
};
