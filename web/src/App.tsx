import { useEffect, useState } from 'react';
import { Console } from './pages/Console.js';
import { Simulator } from './pages/Simulator.js';

function currentRoute(): string {
  return window.location.hash.replace(/^#\/?/, '') || 'simulator';
}

export function App() {
  const [route, setRoute] = useState(currentRoute);

  useEffect(() => {
    const onHashChange = () => setRoute(currentRoute());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return (
    <>
      <header>
        <h1>Citadel Health Intake</h1>
        <nav>
          <a href="#/simulator">Simulator</a> <a href="#/console">Console</a>
        </nav>
      </header>
      <main>{route === 'console' ? <Console /> : <Simulator />}</main>
    </>
  );
}
