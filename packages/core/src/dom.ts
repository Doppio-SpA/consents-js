export const domReady = (): Promise<void> =>
  document.readyState === 'loading'
    ? new Promise((done) =>
        document.addEventListener('DOMContentLoaded', () => done(), { once: true }),
      )
    : Promise.resolve();
