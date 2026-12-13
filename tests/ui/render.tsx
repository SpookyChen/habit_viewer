import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ReactElement } from 'react';

/** 以 MemoryRouter 渲染指定路由，並提供一個顯示目前路徑的探針。 */
export function renderAt(url: string, routes: { path: string; element: ReactElement }[]) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        {routes.map((r) => <Route key={r.path} path={r.path} element={r.element} />)}
      </Routes>
    </MemoryRouter>,
  );
}
