import { PLATFORM_NAME, DAILY_STUDY_ALLOWANCE_SECONDS } from '@plp/shared';

export function App() {
  const allowanceMinutes = DAILY_STUDY_ALLOWANCE_SECONDS / 60;

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem', maxWidth: 720, margin: '0 auto' }}>
      <h1>{PLATFORM_NAME}</h1>
      <p>Working-V1 (React 19 + TypeScript + Vite) environment is ready.</p>
      <p>Configured daily study allowance: {allowanceMinutes} minutes/day.</p>
    </main>
  );
}
