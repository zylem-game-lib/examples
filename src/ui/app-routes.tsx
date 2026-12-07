import { Navigate, type RouteDefinition } from '@solidjs/router';
import { examples } from '../examples-config';
import ExampleWorkspace from './ExampleWorkspace';
import { getDemoRoutePath, HOME_ROUTE } from '../router-config';

export const appRoutes: RouteDefinition[] = [
  {
    path: HOME_ROUTE,
    component: ExampleWorkspace,
  },
  {
    path: '/demos/beacon-run',
    component: () => <Navigate href={({ location }) =>
      getDemoRoutePath('zuchons-watch') + location.search + location.hash} />,
  },
  ...examples.map((example) => ({
    path: example.routePath,
    component: ExampleWorkspace,
  })),
];
