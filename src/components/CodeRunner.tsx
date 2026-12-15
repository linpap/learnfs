'use client';

import { PracticeExercise, TestCase, TestResult } from '@/types/exercise';
import { CSS_FIXTURES, REACT_FIXTURES } from '@/data/exercises/fixtures';

const TIMEOUT_MS = 10000;

type Outcome = { actual?: string; error?: string };

function runInSandbox(exercise: PracticeExercise, code: string, testCases: TestCase[]): Promise<Outcome[]> {
  const isReact = exercise.exerciseType === 'react';
  const job = {
    type: isReact ? 'react' : exercise.language,
    code,
    inputs: testCases.map((t) => t.input),
    cssHtml: CSS_FIXTURES[exercise.id] || '',
    mount: REACT_FIXTURES[exercise.id],
  };
  const scripts = [...(isReact ? ['react', 'react-dom', 'babel'] : []), 'runner']
    .map((f) => `<script src="${window.location.origin}/vendor/${f}.js"></script>`)
    .join('');
  const payload = JSON.stringify(job).replace(/</g, '\\u003c');

  return new Promise((resolve) => {
    const iframe = document.createElement('iframe');
    // No allow-same-origin: learner code cannot reach this page or its session.
    iframe.setAttribute('sandbox', 'allow-scripts');
    // Off-screen rather than display:none, so computed styles are real.
    iframe.style.cssText = 'position:fixed;left:-10000px;top:0;width:1024px;height:768px;border:0';

    const finish = (outcomes: Outcome[]) => {
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      iframe.remove();
      resolve(outcomes);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframe.contentWindow || event.data?.source !== 'learnfs-runner') return;
      finish(event.data.outcomes);
    };
    const timer = setTimeout(
      () => finish(testCases.map(() => ({ error: `Execution timed out (${TIMEOUT_MS / 1000} seconds)` }))),
      TIMEOUT_MS
    );

    window.addEventListener('message', onMessage);
    iframe.srcdoc = `<!DOCTYPE html><html><head>${scripts}</head><body><script>runExercise(${payload})</script></body></html>`;
    document.body.appendChild(iframe);
  });
}

const normalize = (value: string) => value.replace(/\s/g, '');

export async function runTests(
  exercise: PracticeExercise,
  code: string,
  testCases: TestCase[]
): Promise<TestResult[]> {
  const outcomes = await runInSandbox(exercise, code, testCases);
  return testCases.map((test, i) => {
    const { actual = '', error } = outcomes[i] ?? { error: 'Test did not run' };
    return {
      testId: test.id,
      passed: !error && normalize(actual) === normalize(test.expectedOutput),
      input: test.input,
      expected: test.expectedOutput,
      actual,
      error,
    };
  });
}
