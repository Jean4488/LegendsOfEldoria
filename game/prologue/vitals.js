function createVitals(value, onChange) {
  const max = 100;
  let current = Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : max;
  function change(delta) {
    if (Number.isFinite(delta)) {
      current = Math.min(max, Math.max(0, current + delta));
      onChange(current);
    }
    return current;
  }
  return {
    max,
    get current() {
      return current;
    },
    damage: (n) => change(-Math.max(0, n)),
    heal: (n) => change(Math.max(0, n)),
  };
}
