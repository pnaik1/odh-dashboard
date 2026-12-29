import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, useLocation } from 'react-router-dom';
import { useWorkingProject } from '@odh-dashboard/ui-core/context/WorkingProjectContext';
import { useWorkingProjectRouteSync } from '@odh-dashboard/plugin-core/routing';
import GuardrailsProjectLoader from '~/odh/GuardrailsProjectLoader';

jest.mock('@odh-dashboard/ui-core/context/WorkingProjectContext', () => ({
  WorkingProjectStatusValue: {
    Loading: 'loading',
    ProjectSourceError: 'project-source-error',
    ProviderAbsent: 'provider-absent',
    ListingUnavailable: 'listing-unavailable',
    EmptyList: 'empty-list',
  },
  requiresWorkingProjectSelection: jest.fn(() => false),
  useWorkingProject: jest.fn(),
}));
jest.mock('@odh-dashboard/plugin-core/routing', () => ({
  useWorkingProjectRouteSync: jest.fn(),
  updateProjectQueryParam: (search: string, key: string, value: string) => {
    const params = new URLSearchParams(search);
    params.set(key, value);
    return `?${params.toString()}`;
  },
}));

const Content: React.FC = () => <div data-testid="project">Content</div>;

const LocationProbe: React.FC = () => {
  const { pathname, search } = useLocation();
  return <div data-testid="location">{`${pathname}${search}`}</div>;
};

const renderLoader = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <GuardrailsProjectLoader>
        <Content />
      </GuardrailsProjectLoader>
      <LocationProbe />
    </MemoryRouter>,
  );

const routeOptions = () => jest.mocked(useWorkingProjectRouteSync).mock.calls.at(-1)?.[0];

describe('GuardrailsProjectLoader', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(useWorkingProject).mockReturnValue({
      activeProject: { name: 'project-a' },
      projects: [{ name: 'project-a' }, { name: 'project-b' }],
      selectProject: jest.fn(),
      registerProjectRouteSync: jest.fn(),
      status: 'listed',
    } as ReturnType<typeof useWorkingProject>);
  });

  it('should use the masthead project without a namespace query', () => {
    renderLoader('/ai-safety/guardrails?tab=servers');
    expect(screen.getByTestId('project').textContent).toBe('Content');
    expect(routeOptions()?.routeProjectName).toBe('project-a');
  });

  it.each([
    ['/ai-safety/guardrails?tab=servers', '/ai-safety/guardrails?tab=servers&namespace=project-a'],
    [
      '/ai-safety/guardrails/servers/my-server',
      '/ai-safety/guardrails/servers/my-server?namespace=project-a',
    ],
    [
      '/ai-safety/guardrails/configurations/my-config',
      '/ai-safety/guardrails/configurations/my-config?namespace=project-a',
    ],
  ])('should add the masthead project to %s', (path, expected) => {
    renderLoader(path);
    expect(screen.getByTestId('location').textContent).toBe(expected);
  });

  it.each(['/ai-safety/guardrails', '/ai-safety/guardrails/catalog/template?namespace=platform'])(
    'should leave the catalog link %s unchanged',
    (path) => {
      renderLoader(path);
      expect(screen.getByTestId('location').textContent).toBe(path);
    },
  );

  it('should synchronize a valid namespace deep link', () => {
    renderLoader('/ai-safety/guardrails?namespace=project-b');
    expect(screen.getByTestId('project').textContent).toBe('Content');
    expect(routeOptions()?.routeProjectName).toBe('project-b');
  });

  it.each(['servers', 'configurations'])(
    'should return from %s detail to its list when switching projects',
    (tab) => {
      renderLoader(`/ai-safety/guardrails/${tab}/same-name?namespace=project-a`);
      expect(routeOptions()?.getProjectLocation?.('project-b')).toEqual({
        pathname: '/ai-safety/guardrails',
        search: `?namespace=project-b&tab=${tab}`,
      });
    },
  );

  it('should not interpret a platform template namespace as a working project', () => {
    renderLoader('/ai-safety/guardrails/catalog/template?namespace=platform');
    expect(screen.getByTestId('project').textContent).toBe('Content');
    expect(routeOptions()?.routeProjectName).toBe('project-a');
    expect(routeOptions()?.getProjectLocation?.('project-b')).toEqual({
      pathname: '/ai-safety/guardrails/catalog/template',
      search: '?namespace=platform',
      hash: '',
    });
  });

  it('should block an inaccessible project rather than fall back to the active project', () => {
    renderLoader('/ai-safety/guardrails?namespace=missing');
    expect(screen.queryByTestId('project')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Project not found' })).toBeTruthy();
  });

  it.each(['loading', 'project-source-error', 'provider-absent', 'listing-unavailable'] as const)(
    'should not mount project-scoped content when the project source is %s',
    (status) => {
      jest.mocked(useWorkingProject).mockReturnValue({
        ...useWorkingProject(),
        status,
      });
      renderLoader('/ai-safety/guardrails?tab=servers&namespace=project-a');
      expect(screen.queryByTestId('project')).toBeNull();
    },
  );

  it('should keep the catalog browsable without a selected project', () => {
    jest.mocked(useWorkingProject).mockReturnValue({
      ...useWorkingProject(),
      activeProject: null,
      projects: [],
      status: 'empty-list',
    });
    renderLoader('/ai-safety/guardrails');
    expect(screen.getByTestId('project').textContent).toBe('Content');
  });

  it('should request project selection before rendering project resources', () => {
    jest.mocked(useWorkingProject).mockReturnValue({
      ...useWorkingProject(),
      activeProject: null,
      status: 'no-project-selected',
    });
    renderLoader('/ai-safety/guardrails?tab=servers');
    expect(screen.queryByTestId('project')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Select a project to begin' })).toBeTruthy();
  });

  it('should reset page-local state when the masthead project changes', () => {
    const StatefulContent: React.FC = () => {
      const [open, setOpen] = React.useState(false);
      return (
        <button data-testid="editor" onClick={() => setOpen(true)}>
          {open ? 'Editing project A' : 'Closed'}
        </button>
      );
    };
    render(
      <MemoryRouter initialEntries={['/ai-safety/guardrails?tab=servers']}>
        <GuardrailsProjectLoader>
          <StatefulContent />
        </GuardrailsProjectLoader>
        <Link to="/ai-safety/guardrails?tab=servers&namespace=project-b">Switch project</Link>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByTestId('editor'));
    expect(screen.getByTestId('editor').textContent).toBe('Editing project A');
    fireEvent.click(screen.getByText('Switch project'));
    expect(screen.getByTestId('editor').textContent).toBe('Closed');
  });
});
