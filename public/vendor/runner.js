// Runs inside the sandboxed iframe created by src/components/CodeRunner.tsx.
async function runExercise(job) {
  // Tests read document.body, so this script's own text must not be in it.
  document.currentScript.remove();
  const message = (e) => (e instanceof Error ? e.message : String(e));
  const outcomes = [];
  let pageError = '';
  window.addEventListener('error', (e) => { pageError = pageError || e.message; });

  // Indirect eval would leak declarations between tests; a fresh function does not.
  const run = (source, scope = {}) =>
    new Function(...Object.keys(scope), '__src', 'return eval(__src)')(...Object.values(scope), source);
  const record = async (evaluate) => {
    try {
      const value = await evaluate();
      outcomes.push({ actual: JSON.stringify(value) ?? 'undefined' });
    } catch (e) {
      outcomes.push({ error: pageError || message(e) });
    }
  };

  try {
    if (job.type === 'react') {
      const { React, ReactDOM, Babel } = window;
      const scope = { ...React, React, ReactDOM, createPortal: ReactDOM.createPortal, createRoot: ReactDOM.createRoot };
      delete scope.default;
      const source = job.code
        .replace(/^\s*import\s[^;]*?from\s*['"][^'"]+['"];?/gm, '')
        .replace(/^(\s*)export\s+(default\s+)?/gm, '$1');
      const compile = (jsx) => Babel.transform(jsx, { presets: [['react', { runtime: 'classic' }]] }).code;
      const host = document.createElement('div');
      document.body.appendChild(host);
      const root = ReactDOM.createRoot(host);

      if (job.mount) {
        const element = run(compile(`${source}\n;(${job.mount});`), scope);
        root.render(element);
        await new Promise((r) => setTimeout(r, 100));
        for (const input of job.inputs) await record(() => run(input));
      } else {
        const compiled = compile(source);
        for (const input of job.inputs) {
          await record(() => new Promise((resolve, reject) => {
            function Probe() {
              try { resolve(run(`${compiled}\n;${input}`, scope)); } catch (e) { reject(e); }
              return null;
            }
            root.render(React.createElement(Probe, { key: input }));
          }));
        }
      }
    } else if (job.type === 'html') {
      const parsed = new DOMParser().parseFromString(job.code, 'text/html');
      for (const input of job.inputs) await record(() => run(input, { document: parsed }));
    } else if (job.type === 'css') {
      document.body.innerHTML = job.cssHtml;
      const style = document.createElement('style');
      style.textContent = job.code;
      document.head.appendChild(style);
      for (const input of job.inputs) await record(() => run(input));
    } else {
      for (const input of job.inputs) await record(() => run(`${job.code}\n;${input}`));
    }
  } catch (e) {
    const error = message(e);
    while (outcomes.length < job.inputs.length) outcomes.push({ error });
  }
  window.parent.postMessage({ source: 'learnfs-runner', outcomes }, '*');
}
