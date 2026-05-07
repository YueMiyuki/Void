let timer = null;

self.onmessage = (event) => {
  const data = event.data || {};

  if (data.type === 'stop') {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    return;
  }

  if (data.type === 'start') {
    const intervalMs = Number.isFinite(data.intervalMs)
      ? data.intervalMs
      : 2000;

    if (timer) {
      clearInterval(timer);
    }

    timer = setInterval(
      () => {
        self.postMessage({ type: 'tick' });
      },
      Math.max(500, intervalMs),
    );
  }
};
