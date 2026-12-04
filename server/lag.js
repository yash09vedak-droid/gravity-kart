// Lag simulator: hands each item to deliver() after lagMs plus up to jitterMs.
// Order is kept, because a WebSocket never reorders messages.
export function delayLine(deliver, lagMs = 0, jitterMs = 0) {
  if (!lagMs && !jitterMs) return Object.assign((x) => deliver(x), { stop() {} });
  const queue = []; let timer = null, lastDue = 0;
  const arm = () => { if (!timer && queue.length) timer = setTimeout(pump, queue[0].due - performance.now()); };
  function pump() {
    timer = null;
    while (queue.length && queue[0].due <= performance.now()) deliver(queue.shift().x);
    arm();
  }
  const push = (x) => {
    lastDue = Math.max(lastDue, performance.now() + lagMs + Math.random() * jitterMs);
    queue.push({ x, due: lastDue }); arm();
  };
  push.stop = () => { clearTimeout(timer); timer = null; queue.length = 0; };
  return push;
}
